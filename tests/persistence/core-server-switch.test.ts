import "fake-indexeddb/auto";
import { indexedDB } from "fake-indexeddb";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * W-004 / Codex joint check WCG-02: "change the address while a backup, publication or
 * revoke is pending, and during an active flush". Expected by Codex: nothing is written or
 * grant-reconciled to the other instance, and the queue is preserved.
 *
 * What this file does: it drives the REAL queues (CoreSharingOutbox, CoreSyncOutbox), the REAL
 * runtime wiring (coreBookSink, flushCoreSharing, flushCoreSnapshots) and the REAL transport
 * (coreDesktopTransport / saveCorePrivateBook / getCoreUrl). Only the Tauri `invoke` bridge is
 * replaced by a recorder that notes which Core address each call was sent to.
 *
 * Decision 2026-12-09 (docs/etapp-pausa-vid-ny-codex.md): a change that cannot be proven to go to the Core it was
 * approved for is PAUSED and kept in the book; the author keeps writing. Nothing is removed unless the author cancels it.
 *
 * Two kinds of tests:
 *  - "today" tests pin down what Write does now (observed behavior, characterization).
 *  - `it.fails` tests state the WCG-02 expectation. They are EXPECTED to fail until a queued
 *    change records which Core it belongs to; when that is built they will start passing, which
 *    vitest reports as a failure of the `it.fails` and forces this file to be updated.
 */

type Call = { cmd: string; coreUrl: string; projectId?: string };
const calls: Call[] = [];
let gate: { release: () => void; waiting: Promise<void> } | null = null;

vi.mock("@tauri-apps/api/core", () => ({
  isTauri: () => true,
  invoke: async (cmd: string, args: Record<string, unknown>) => {
    const call: Call = { cmd, coreUrl: String(args.coreUrl ?? "") };
    if (cmd === "core_publish_shared") call.projectId = (args.publication as { projectId: string }).projectId;
    else if (cmd === "core_revoke_shared") call.projectId = String(args.projectId);
    else if (cmd === "core_save_private") call.projectId = (args.book as { id: string }).id;
    calls.push(call);
    if (gate) {
      const current = gate;
      gate = null; // only the first call waits
      await current.waiting;
    }
    return undefined;
  }
}));

import { createBook, updateChapter, type Book } from "@core/BookSchema";
import { BookRepository } from "@persistence/Repository";
import { coreBookSink, coreSharingOutbox, coreSnapshotOutbox, flushCoreSharing, flushCoreSnapshots } from "@persistence/CoreSharingRuntime";
import { setCoreUrl } from "@persistence/CoreDesktopTransport";

const ADDRESS_A = "http://core-a.example:43127";
const ADDRESS_B = "http://core-b.example:43127";

const store = new Map<string, string>();

beforeEach(() => {
  calls.length = 0;
  gate = null;
  store.clear();
  (globalThis as unknown as { localStorage: Storage }).localStorage = {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => { store.set(key, value); },
    removeItem: (key: string) => { store.delete(key); },
    clear: () => store.clear(),
    key: () => null,
    length: 0
  } as Storage;
});

afterEach(() => {
  indexedDB.deleteDatabase("storybook-ai");
  indexedDB.deleteDatabase("storybook-core-sharing");
  indexedDB.deleteDatabase("storybook-core-outbox");
});

const repo = () => new BookRepository(indexedDB, coreBookSink);

async function sharedBookWithPendingEdit(title: string): Promise<Book> {
  const book = createBook(title);
  await repo().save(book);
  await coreSharingOutbox.setReaders(book.id, ["comic"]);
  await flushCoreSharing(); // delivered once, nothing pending
  calls.length = 0;
  const edited = updateChapter(book, book.chapters[0]!.id, { prose: "An edit made while Core is unreachable." });
  await repo().save(edited); // marks the share pending again
  return edited;
}

describe("WCG-02: change Core address with a pending publication", () => {
  it("today: the queued publication carries no destination and goes to whichever address is set at send time", async () => {
    setCoreUrl(ADDRESS_A);
    const book = await sharedBookWithPendingEdit("Pending publication");
    expect((await coreSharingOutbox.pending()).map((row) => row.bookId)).toEqual([book.id]);
    // The stored choice has no field that says which Core it was approved for.
    expect(Object.keys((await coreSharingOutbox.pending())[0]!).sort()).toEqual(["bookId", "pending", "readers", "token"]);

    setCoreUrl(ADDRESS_B);
    await flushCoreSharing();
    expect(calls).toEqual([{ cmd: "core_publish_shared", coreUrl: ADDRESS_B, projectId: book.id }]);
    expect(await coreSharingOutbox.pending()).toEqual([]);
  });

  it.fails("WCG-02 expectation: nothing is published to the other instance and the queue is kept", async () => {
    setCoreUrl(ADDRESS_A);
    const book = await sharedBookWithPendingEdit("Pending publication");
    setCoreUrl(ADDRESS_B);
    await flushCoreSharing();
    expect(calls.filter((call) => call.coreUrl === ADDRESS_B)).toEqual([]);
    expect((await coreSharingOutbox.pending()).map((row) => row.bookId)).toEqual([book.id]);
  });
});

describe("WCG-02: change Core address with a pending revoke", () => {
  it("today: an approved revoke is sent to the newly selected instance", async () => {
    setCoreUrl(ADDRESS_A);
    const book = createBook("Pending revoke");
    await repo().save(book);
    await coreSharingOutbox.setReaders(book.id, ["comic"]);
    await flushCoreSharing();
    calls.length = 0;
    await coreSharingOutbox.setReaders(book.id, []); // stop sharing, not yet delivered
    setCoreUrl(ADDRESS_B);
    await flushCoreSharing();
    expect(calls).toEqual([{ cmd: "core_revoke_shared", coreUrl: ADDRESS_B, projectId: book.id }]);
  });

  it.fails("WCG-02 expectation: the revoke is not sent to the other instance and stays queued", async () => {
    setCoreUrl(ADDRESS_A);
    const book = createBook("Pending revoke");
    await repo().save(book);
    await coreSharingOutbox.setReaders(book.id, ["comic"]);
    await flushCoreSharing();
    calls.length = 0;
    await coreSharingOutbox.setReaders(book.id, []);
    setCoreUrl(ADDRESS_B);
    await flushCoreSharing();
    expect(calls.filter((call) => call.coreUrl === ADDRESS_B)).toEqual([]);
    expect((await coreSharingOutbox.pending()).map((row) => row.bookId)).toEqual([book.id]);
  });
});

describe("WCG-02: change Core address with a pending private backup", () => {
  async function pendingSnapshot(title: string): Promise<Book> {
    const book = createBook(title);
    await repo().save(book);
    await coreSnapshotOutbox.setAutoEnabled(book.id, true);
    const edited = updateChapter(book, book.chapters[0]!.id, { prose: "Private text that must stay with its own Core." });
    await repo().save(edited);
    return edited;
  }

  it("today: the full private copy is written to the newly selected instance", async () => {
    setCoreUrl(ADDRESS_A);
    const book = await pendingSnapshot("Pending backup");
    expect((await coreSnapshotOutbox.pending()).map((row) => row.id)).toEqual([book.id]);
    expect(Object.keys((await coreSnapshotOutbox.pending())[0]!).sort()).toEqual(["book", "id", "kind", "scope", "token"]);
    setCoreUrl(ADDRESS_B);
    await flushCoreSnapshots();
    expect(calls).toEqual([{ cmd: "core_save_private", coreUrl: ADDRESS_B, projectId: book.id }]);
  });

  it.fails("WCG-02 expectation: no private copy is written to the other instance and the queue is kept", async () => {
    setCoreUrl(ADDRESS_A);
    const book = await pendingSnapshot("Pending backup");
    setCoreUrl(ADDRESS_B);
    await flushCoreSnapshots();
    expect(calls.filter((call) => call.coreUrl === ADDRESS_B)).toEqual([]);
    expect((await coreSnapshotOutbox.pending()).map((row) => row.id)).toEqual([book.id]);
  });
});

/** Two shared manuscripts, both delivered, then both edited, so one flush has two pending sends. */
async function twoPendingShares(): Promise<[Book, Book]> {
  const a = createBook("Flush one");
  const b = createBook("Flush two");
  for (const book of [a, b]) {
    await repo().save(book);
    await coreSharingOutbox.setReaders(book.id, ["comic"]);
  }
  await flushCoreSharing();
  calls.length = 0;
  const edit = async (book: Book) => {
    const edited = updateChapter(book, book.chapters[0]!.id, { prose: `Edit for ${book.title}` });
    await repo().save(edited);
    return edited;
  };
  return [await edit(a), await edit(b)];
}

describe("WCG-02: change Core address during an active flush", () => {
  it("today: changes after the switch in the same flush go to the new instance, earlier ones went to the old", async () => {
    setCoreUrl(ADDRESS_A);
    const [first, second] = await twoPendingShares();
    let release!: () => void;
    gate = { release: () => release(), waiting: new Promise<void>((resolve) => { release = resolve; }) };

    const running = flushCoreSharing();
    await vi.waitFor(() => expect(calls).toHaveLength(1)); // first send is in flight to A
    setCoreUrl(ADDRESS_B); // the author switches Core now
    release();
    await running;

    expect(calls.map((call) => call.coreUrl)).toEqual([ADDRESS_A, ADDRESS_B]);
    expect(new Set(calls.map((call) => call.projectId))).toEqual(new Set([first.id, second.id]));
  });

  it.fails("WCG-02 expectation: one flush never splits across two instances", async () => {
    setCoreUrl(ADDRESS_A);
    await twoPendingShares();
    let release!: () => void;
    gate = { release: () => release(), waiting: new Promise<void>((resolve) => { release = resolve; }) };
    const running = flushCoreSharing();
    await vi.waitFor(() => expect(calls).toHaveLength(1));
    setCoreUrl(ADDRESS_B);
    release();
    await running;
    expect(new Set(calls.map((call) => call.coreUrl)).size).toBe(1);
  });
});

describe("WCG-02: grant reconciliation after an address change", () => {
  it("today: grants read from any instance are adopted when nothing is pending; the choice records no instance", async () => {
    setCoreUrl(ADDRESS_A);
    const book = createBook("Reconcile");
    await repo().save(book);
    await coreSharingOutbox.setReaders(book.id, ["comic"]);
    await flushCoreSharing();
    setCoreUrl(ADDRESS_B);
    // Instance B says this manuscript is shared with Sandbox only; Write has no way to tell B from A.
    await coreSharingOutbox.reconcile(book.id, ["sandbox"]);
    expect(await coreSharingOutbox.choice(book.id)).toEqual({ readers: ["sandbox"], pending: false });
  });

  it.fails("WCG-02 expectation: grants from another instance are not adopted as this manuscript's choice", async () => {
    setCoreUrl(ADDRESS_A);
    const book = createBook("Reconcile");
    await repo().save(book);
    await coreSharingOutbox.setReaders(book.id, ["comic"]);
    await flushCoreSharing();
    setCoreUrl(ADDRESS_B);
    await coreSharingOutbox.reconcile(book.id, ["sandbox"]);
    expect((await coreSharingOutbox.choice(book.id)).readers).toEqual(["comic"]);
  });
});
