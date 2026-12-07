import "fake-indexeddb/auto";
import { indexedDB } from "fake-indexeddb";
import { afterEach, describe, expect, it } from "vitest";
import { createBook } from "@core/BookSchema";
import { BookRepository, SchemaValidationError, openStorybookDb, writeRecord } from "@persistence/Repository";

/**
 * W-004: what the existing system already does with a stored manuscript it
 * cannot read (written by a newer version, or damaged). Verified before any new
 * recovery solution is designed. These document CURRENT behavior.
 */
const unreadable = { id: "from-a-newer-version", title: "Written by something else", chapters: "not a list" };

async function storeRaw(row: unknown): Promise<void> {
  const db = await openStorybookDb(indexedDB);
  try { await writeRecord(db, "books", row); } finally { db.close(); }
}

async function rawRow(id: string): Promise<unknown> {
  const db = await openStorybookDb(indexedDB);
  try {
    return await new Promise((resolve, reject) => {
      const request = db.transaction("books", "readonly").objectStore("books").get(id);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  } finally { db.close(); }
}

afterEach(() => { indexedDB.deleteDatabase("storybook-ai"); });

describe("a stored manuscript the app cannot read", () => {
  it("is left out of the shelf list without any sign that it exists, while readable manuscripts are listed", async () => {
    const repo = new BookRepository(indexedDB);
    const good = createBook("Readable");
    await repo.save(good);
    await storeRaw(unreadable);
    const listed = await repo.list();
    expect(listed.map((book) => book.id)).toEqual([good.id]);
  });

  it("is reported with its id when opened directly, not silently repaired", async () => {
    const repo = new BookRepository(indexedDB);
    await storeRaw(unreadable);
    await expect(repo.get(unreadable.id)).rejects.toBeInstanceOf(SchemaValidationError);
    await expect(repo.get(unreadable.id)).rejects.toThrow("from-a-newer-version");
  });

  it("is never deleted or rewritten: the stored data is untouched after listing, opening and saving other manuscripts", async () => {
    const repo = new BookRepository(indexedDB);
    await storeRaw(unreadable);
    await repo.list();
    await repo.get(unreadable.id).catch(() => undefined);
    await repo.save(createBook("Another"));
    expect(await rawRow(unreadable.id)).toEqual(unreadable);
  });
});
