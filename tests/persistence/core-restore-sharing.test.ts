import "fake-indexeddb/auto";
import { indexedDB } from "fake-indexeddb";
import { afterEach, describe, expect, it } from "vitest";
import { createBook, updateChapter, type Book } from "@core/BookSchema";
import { packManuscriptBackup, parseManuscriptBackup } from "@core/manuscriptBackup";
import { BookRepository } from "@persistence/Repository";
import { SeriesRepository } from "@persistence/SeriesRepository";
import { CoreSharingOutbox, type CoreSharingTransport } from "@persistence/CoreSharingOutbox";
import type { CoreManuscriptPublication } from "@persistence/CoreManuscriptPublication";

/**
 * W-004 acceptance, from the Codex side's joint check: an approved, pending
 * transfer can resume after a restart, while a restored backup can show a link
 * Core already confirmed without sending an old request.
 *
 * "Restart" here is a brand-new CoreSharingOutbox over the same IndexedDB — all
 * in-memory state (the draining promise) is gone, only what was persisted is
 * left, which is exactly what a real restart keeps.
 */

const refusing: CoreSharingTransport = {
  publish: async () => { throw new Error("Unexpected publish"); },
  revoke: async () => { throw new Error("Unexpected revoke"); }
};

function recorder(): { transport: CoreSharingTransport; published: CoreManuscriptPublication[] } {
  const published: CoreManuscriptPublication[] = [];
  return {
    published,
    transport: { publish: async (value) => { published.push(value); }, revoke: async () => { throw new Error("Unexpected revoke"); } }
  };
}

function withProse(book: Book, prose: string): Book {
  return updateChapter(book, book.chapters[0]!.id, { prose });
}

const textOf = (value: CoreManuscriptPublication) => JSON.stringify(value);

afterEach(() => {
  indexedDB.deleteDatabase("storybook-ai");
  indexedDB.deleteDatabase("storybook-core-sharing");
});

describe("an approved, pending transfer after a restart", () => {
  it("is still pending and is sent once, with the latest manuscript", async () => {
    const before = new CoreSharingOutbox(indexedDB);
    const books = new BookRepository(indexedDB, before);
    const series = new SeriesRepository(indexedDB);
    let book = createBook("Night Keys");
    await books.save(book);
    await before.setReaders(book.id, ["comic"]);
    book = withProse(book, "Written before the restart.");
    await books.save(book);
    expect(await before.choice(book.id)).toEqual({ readers: ["comic"], pending: true });

    // The app is closed here; nothing was sent. A new outbox starts from what was stored.
    const after = new CoreSharingOutbox(indexedDB);
    expect(await after.choice(book.id)).toEqual({ readers: ["comic"], pending: true });
    expect((await after.pending()).map((row) => row.bookId)).toEqual([book.id]);

    const { transport, published } = recorder();
    await after.flush(books, series, transport);
    expect(published).toHaveLength(1);
    expect(textOf(published[0]!)).toContain("Written before the restart.");
    expect(await after.choice(book.id)).toEqual({ readers: ["comic"], pending: false });

    // Running it again sends nothing more.
    await after.flush(books, series, refusing);
  });

  it("survives a failed attempt and a restart in between, and still sends exactly once", async () => {
    const first = new CoreSharingOutbox(indexedDB);
    const books = new BookRepository(indexedDB, first);
    const series = new SeriesRepository(indexedDB);
    const book = withProse(createBook("Night Keys"), "Still the same words.");
    await books.save(book);
    await first.setReaders(book.id, ["sandbox"]);
    await expect(first.flush(books, series, { publish: async () => { throw new Error("Core offline"); }, revoke: refusing.revoke })).rejects.toThrow(
      "Core offline"
    );

    const second = new CoreSharingOutbox(indexedDB);
    const { transport, published } = recorder();
    await second.flush(books, series, transport);
    await second.flush(books, series, transport);
    expect(published).toHaveLength(1);
    expect(await second.choice(book.id)).toEqual({ readers: ["sandbox"], pending: false });
  });

  it("sends the manuscript as it is when the app comes back, not as it was when the transfer was approved", async () => {
    const first = new CoreSharingOutbox(indexedDB);
    const books = new BookRepository(indexedDB, first);
    const series = new SeriesRepository(indexedDB);
    let book = withProse(createBook("Night Keys"), "Version at approval.");
    await books.save(book);
    await first.setReaders(book.id, ["comic"]);
    book = withProse(book, "Version after more writing.");
    await books.save(book);

    const { transport, published } = recorder();
    await new CoreSharingOutbox(indexedDB).flush(books, series, transport);
    expect(textOf(published[0]!)).toContain("Version after more writing.");
    expect(textOf(published[0]!)).not.toContain("Version at approval.");
  });
});

describe("a restored backup and Core's already confirmed link", () => {
  it("on another installation sends nothing, and adopts the link Core already confirmed", async () => {
    // The backup carries the Book only — never the sharing choices.
    const original = withProse(createBook("Night Keys"), "The shared chapter.");
    const backup = parseManuscriptBackup(JSON.parse(JSON.stringify(packManuscriptBackup(original))));

    // A fresh installation: empty databases.
    const outbox = new CoreSharingOutbox(indexedDB);
    const books = new BookRepository(indexedDB, outbox);
    const series = new SeriesRepository(indexedDB);
    await books.save(backup.book);
    expect(await outbox.choice(backup.book.id)).toEqual({ readers: [], pending: false });
    expect(await outbox.pending()).toEqual([]);
    await outbox.flush(books, series, refusing);

    // Opening the Core dialog reads Core's actual grants and shows them, without queuing anything.
    const version = await outbox.choiceVersion(backup.book.id);
    await outbox.reconcile(backup.book.id, ["comic"], version);
    expect(await outbox.choice(backup.book.id)).toEqual({ readers: ["comic"], pending: false });
    expect(await outbox.pending()).toEqual([]);
    await outbox.flush(books, series, refusing);
  });

  it("does not let Core's answer overwrite a local change that is still waiting to be sent", async () => {
    const outbox = new CoreSharingOutbox(indexedDB);
    const books = new BookRepository(indexedDB, outbox);
    const book = createBook("Night Keys");
    await books.save(book);
    await outbox.setReaders(book.id, ["sandbox"]); // chosen locally, not delivered yet
    await outbox.reconcile(book.id, ["comic"]); // Core still reports the old grant
    expect(await outbox.choice(book.id)).toEqual({ readers: ["sandbox"], pending: true });
  });

  it("ignores a Core answer that was read before the choice changed", async () => {
    const outbox = new CoreSharingOutbox(indexedDB);
    const books = new BookRepository(indexedDB, outbox);
    const book = createBook("Night Keys");
    await books.save(book);
    await outbox.setReaders(book.id, ["sandbox"]);
    const staleVersion = await outbox.choiceVersion(book.id);
    await outbox.setReaders(book.id, ["comic"]); // changed after the dialog read Core
    await outbox.reconcile(book.id, [], staleVersion);
    expect(await outbox.choice(book.id)).toEqual({ readers: ["comic"], pending: true });
  });

  it("pauses sharing, keeping the choice pending and sending nothing, when the restored book's series is missing here", async () => {
    // A backup holds the Book only: its series_id may point at a series this installation never had.
    const outbox = new CoreSharingOutbox(indexedDB);
    const books = new BookRepository(indexedDB, outbox);
    const series = new SeriesRepository(indexedDB);
    const restored = { ...createBook("Night Keys"), series_id: "series-from-another-installation" };
    await books.save(restored);
    await outbox.reconcile(restored.id, ["comic"]); // Core says it is shared
    await outbox.setReaders(restored.id, ["comic"]);
    await books.save(withProse(restored, "Edited after the restore."));
    await expect(outbox.flush(books, series, refusing)).rejects.toThrow("Resolve the missing series before sharing this manuscript");
    expect(await outbox.choice(restored.id)).toEqual({ readers: ["comic"], pending: true });
  });

  it("rejects an unknown reader instead of storing it", async () => {
    const outbox = new CoreSharingOutbox(indexedDB);
    await expect(outbox.reconcile("book", ["everyone" as never])).rejects.toThrow("Invalid Core readers");
  });
});

describe("restoring an older backup over a manuscript that is already shared", () => {
  /**
   * DATA LAYER, by design. Restoring goes through BookRepository.save like any
   * other save, and sharing mirrors every save — so the restored (older) text is
   * what reaches the readers. It is not a stale request: the send reloads the
   * manuscript at send time. The decision (2026-12-07) was to ASK FIRST, and that
   * lives in the UI: replacing a shared manuscript names who also sees the
   * restored version before anything is written (BookStore.tsx,
   * replaceConfirmMessage; e2e/restore-shared.spec.ts). This test only pins the
   * layer underneath.
   */
  it("queues the restored, older text for the readers, because sharing mirrors every save", async () => {
    const outbox = new CoreSharingOutbox(indexedDB);
    const books = new BookRepository(indexedDB, outbox);
    const series = new SeriesRepository(indexedDB);
    const older = withProse(createBook("Night Keys"), "The older version.");
    const backup = parseManuscriptBackup(JSON.parse(JSON.stringify(packManuscriptBackup(older))));

    await books.save(older);
    await outbox.setReaders(older.id, ["comic"]);
    await outbox.flush(books, series, recorder().transport); // readers now have "older"
    await books.save(withProse(older, "The newer version, shared with readers."));
    await outbox.flush(books, series, recorder().transport); // readers now have "newer"
    expect(await outbox.pending()).toEqual([]);

    await books.save(backup.book); // the restore
    expect(await outbox.choice(older.id)).toEqual({ readers: ["comic"], pending: true });
    const { transport, published } = recorder();
    await outbox.flush(books, series, transport);
    expect(textOf(published[0]!)).toContain("The older version.");
    expect(textOf(published[0]!)).not.toContain("The newer version");
  });
});
