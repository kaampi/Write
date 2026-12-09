import "fake-indexeddb/auto";
import { indexedDB } from "fake-indexeddb";
import { afterEach, expect, it } from "vitest";
import { createBook } from "@core/BookSchema";
import { BookRepository, openStorybookDb, asPromise } from "@persistence/Repository";

afterEach(() => {
  indexedDB.deleteDatabase("storybook-ai");
});

async function putRaw(row: unknown): Promise<void> {
  const db = await openStorybookDb(indexedDB);
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction("books", "readwrite");
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.objectStore("books").put(row);
  });
  db.close();
}

async function readRaw(id: string): Promise<unknown> {
  const db = await openStorybookDb(indexedDB);
  const row = await asPromise(db.transaction("books", "readonly").objectStore("books").get(id));
  db.close();
  return row;
}

it("lists a row that fails the schema without changing, repairing or deleting it", async () => {
  const repo = new BookRepository(indexedDB);
  const good = createBook("Readable");
  await repo.save(good);
  const damaged = { ...createBook("Damaged"), chapters: "not-a-list" };
  await putRaw(damaged);
  const before = JSON.stringify(await readRaw(damaged.id));

  const unreadable = await repo.listUnreadable();
  expect(unreadable).toHaveLength(1);
  expect(unreadable[0]).toMatchObject({ id: damaged.id, title: "Damaged" });
  expect(unreadable[0]!.issues).toContain("chapters");
  // The readable book is not reported, and the shelf list still hides the damaged row.
  expect((await repo.list()).map((item) => item.id)).toEqual([good.id]);
  // Listing never rewrites the stored row.
  expect(JSON.stringify(await readRaw(damaged.id))).toBe(before);
});

it("returns the stored row unparsed so it can be exported byte for byte", async () => {
  const repo = new BookRepository(indexedDB);
  const damaged = { ...createBook("Raw copy"), chapters: 7, future_field: { keep: "me" } };
  await putRaw(damaged);
  expect(await repo.rawRecord(damaged.id)).toEqual(damaged);
  expect(await repo.rawRecord("missing-id")).toBeUndefined();
});

it("reports nothing for a shelf of readable books and keeps the issue text free of manuscript prose", async () => {
  const repo = new BookRepository(indexedDB);
  await repo.save(createBook("Fine"));
  expect(await repo.listUnreadable()).toEqual([]);
  const secret = { ...createBook("Secret prose"), chapters: [{ id: "c1", title: "T", prose: "THE PRIVATE SENTENCE" }] };
  await putRaw(secret);
  const [record] = await repo.listUnreadable();
  expect(record).toBeDefined();
  expect(record!.issues).not.toContain("THE PRIVATE SENTENCE");
});
