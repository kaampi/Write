import "fake-indexeddb/auto";
import { indexedDB } from "fake-indexeddb";
import { expect, it } from "vitest";
import { createBook } from "@core/BookSchema";
import { BookRepository } from "@persistence/Repository";
import { CoreSharingOutbox } from "@persistence/CoreSharingOutbox";
import { CoreSyncOutbox } from "@persistence/CoreSyncOutbox";
import { SeriesRepository } from "@persistence/SeriesRepository";

// PROBE: a future Write puts identity binding + pause fields on queue rows. Does THIS (released) version
// still send such a row, and does it keep or drop the extra fields?
async function putRow(db: string, store: string, row: unknown, version: number, keyPath: string, extraStores: string[] = []): Promise<void> {
  const conn: IDBDatabase = await new Promise((res, rej) => {
    const r = indexedDB.open(db, version);
    r.onupgradeneeded = () => { for (const s of [store, ...extraStores]) if (!r.result.objectStoreNames.contains(s)) r.result.createObjectStore(s, { keyPath }); };
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
  await new Promise<void>((res, rej) => { const tx = conn.transaction(store, "readwrite"); tx.objectStore(store).put(row); tx.oncomplete = () => res(); tx.onerror = () => rej(tx.error); });
  conn.close();
}

it("PROBE sharing queue: old Write sends a bound+paused row", async () => {
  const books = new BookRepository(indexedDB);
  const book = createBook("Bound"); await books.save(book);
  await putRow("storybook-core-sharing", "choices",
    { bookId: book.id, readers: ["comic"], pending: true, token: "t1", binding: { codexFingerprint: "sha256/AAAA", writeInstallationId: "w1" }, paused: { reason: "identity-changed" } }, 1, "bookId");
  const sent: string[] = [];
  const outbox = new CoreSharingOutbox(indexedDB);
  await outbox.flush(books, new SeriesRepository(indexedDB), { publish: async (v) => { sent.push(`publish:${v.projectId}`); }, revoke: async (id) => { sent.push(`revoke:${id}`); } });
  console.log("SHARING sent by old Write:", JSON.stringify(sent));
  // and the effect of an old-version setReaders on the extra fields
  await putRow("storybook-core-sharing", "choices", { bookId: "b2", readers: ["comic"], pending: false, token: "t2", binding: { codexFingerprint: "sha256/AAAA", writeInstallationId: "w1" } }, 1, "bookId");
  await outbox.setReaders("b2", ["sandbox"]);
  const db: IDBDatabase = await new Promise((res, rej) => { const r = indexedDB.open("storybook-core-sharing", 1); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
  const row: any = await new Promise((res) => { const q = db.transaction("choices").objectStore("choices").get("b2"); q.onsuccess = () => res(q.result); });
  console.log("SHARING row after old setReaders keeps binding:", "binding" in row);
  expect(true).toBe(true);
});

it("PROBE snapshot queue: old Write sends a bound private snapshot", async () => {
  const book = createBook("Bound snapshot");
  await putRow("storybook-core-outbox", "pending",
    { id: book.id, token: "t1", scope: "private-snapshot", kind: "save", book, binding: { codexFingerprint: "sha256/AAAA", writeInstallationId: "w1" } }, 2, "id", ["auto-settings"]);
  const sent: string[] = [];
  await new CoreSyncOutbox(indexedDB).flush(async (c) => { sent.push(`${c.kind}:${c.id}`); });
  console.log("SNAPSHOT sent by old Write:", JSON.stringify(sent));
  expect(true).toBe(true);
});
