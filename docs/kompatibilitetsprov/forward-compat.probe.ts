import "fake-indexeddb/auto";
import { indexedDB } from "fake-indexeddb";
import { expect, it } from "vitest";
import { createBook } from "@core/BookSchema";
import { BookRepository } from "@persistence/Repository";

// Synthetic book with fields a FUTURE Write would add: pages, links, and a source anchor on a locked fact.
function raw(): Record<string, unknown> {
  const b = createBook("Compat probe") as unknown as Record<string, unknown>;
  b.pages = [{ id: "pg1", title: "The Order", html: "<p>x</p>", links: [{ entity_ref: "org1" }] }];
  b.page_format_version = 2;
  b.facts = [{
    id: "f1", entity_ref: "org1", entity_label: "The Order", predicate: "core.group",
    value: "Funnits i tio år", sequence_index: 0, created_at: "2026-12-09T00:00:00.000Z", updated_at: "2026-12-09T00:00:00.000Z", status: "locked", source: "author",
    source_anchor: { page_id: "pg1", anchor_id: "a1", quote: "tio år" }
  }];
  return b;
}

it("PROBE: what does this version do to unknown fields on open+save?", async () => {
  const row = raw();
  const db: IDBDatabase = await new Promise((res, rej) => {
    const r = indexedDB.open("storybook-ai");
    r.onupgradeneeded = () => r.result.createObjectStore("books", { keyPath: "id" });
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
  await new Promise<void>((res, rej) => { const t = db.transaction("books", "readwrite"); t.objectStore("books").put(row); t.oncomplete = () => res(); t.onerror = () => rej(t.error); });
  db.close();
  const repo = new BookRepository(indexedDB);
  const opened = await repo.get(row.id as string);
  console.log("OPEN keys pages/format:", "pages" in opened, "page_format_version" in opened, "source_anchor" in ((opened as any).facts?.[0] ?? {}));
  await repo.save(opened); // any ordinary edit triggers this
  const db2: IDBDatabase = await new Promise((res, rej) => { const r = indexedDB.open("storybook-ai"); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
  const after: any = await new Promise((res, rej) => { const q = db2.transaction("books").objectStore("books").get(row.id as string); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); });
  db2.close();
  console.log("AFTER SAVE pages:", "pages" in after, "format:", "page_format_version" in after, "fact anchor:", "source_anchor" in (after.facts?.[0] ?? {}));
  expect(true).toBe(true);
});
