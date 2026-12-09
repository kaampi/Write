import "fake-indexeddb/auto";
import { indexedDB } from "fake-indexeddb";
import { expect, it } from "vitest";
import { createBook } from "@core/BookSchema";
import { BookRepository } from "@persistence/Repository";

it("PROBE: does the released reader refuse a database opened at a higher IDB version?", async () => {
  const repo = new BookRepository(indexedDB);
  const book = createBook("Version probe");
  await repo.save(book);
  // A future Write bumps the database version (adds a store) — simulate.
  const cur: IDBDatabase = await new Promise((res) => { const r = indexedDB.open("storybook-ai"); r.onsuccess = () => res(r.result); });
  const next = cur.version + 1; cur.close();
  await new Promise<void>((res, rej) => { const r = indexedDB.open("storybook-ai", next); r.onupgradeneeded = () => r.result.createObjectStore("pages", { keyPath: "id" }); r.onsuccess = () => { r.result.close(); res(); }; r.onerror = () => rej(r.error); });
  let outcome = "opened";
  try { await new BookRepository(indexedDB).get(book.id); } catch (e) { outcome = `refused: ${(e as Error).name}`; }
  console.log("OLD READER AFTER BUMP:", outcome);
  try { await new BookRepository(indexedDB).save(book); console.log("OLD SAVE: succeeded"); } catch (e) { console.log("OLD SAVE: refused", (e as Error).name); }
  expect(true).toBe(true);
});
