import "fake-indexeddb/auto";
import { indexedDB } from "fake-indexeddb";
import { afterEach, expect, it } from "vitest";
import { createBook } from "@core/BookSchema";
import { createSeries } from "@core/SeriesSchema";
import { findStyleByPromptText, newIllustrationStyle } from "@core/illustrationStyle";
import { packManuscriptBackup, parseManuscriptBackup } from "@core/manuscriptBackup";
import { BookRepository, asPromise, openStorybookDb } from "@persistence/Repository";
import { IllustrationStyleRepository } from "@persistence/IllustrationStyleRepository";
import { SeriesRepository, SeriesSchemaValidationError } from "@persistence/SeriesRepository";

afterEach(() => {
  indexedDB.deleteDatabase("storybook-ai");
});

it("W-004: a custom illustration style's prompt text survives a restore on a device without that style", async () => {
  const custom = newIllustrationStyle("Salt and ink", "Loose salt-and-ink washes, muted teal and rust", ["noir"]);
  const book = { ...createBook("Styled"), illustration_style: custom.promptText };

  // Backup carries the book only; the style library row is not part of it.
  const backup = packManuscriptBackup(book);
  expect(JSON.stringify(backup)).not.toContain(custom.name);

  // "Another installation": a fresh database with no custom style.
  const repo = new BookRepository(indexedDB);
  await repo.save(parseManuscriptBackup(JSON.parse(JSON.stringify(backup))).book);
  const restored = await repo.get(book.id);
  expect(restored.illustration_style).toBe(custom.promptText);

  const library = await new IllustrationStyleRepository(indexedDB).list();
  expect(library.find((style) => style.id === custom.id)).toBeUndefined();
  // The Settings panel then shows the text as a "custom" style, not as the named library entry.
  expect(findStyleByPromptText(library, restored.illustration_style)).toBeUndefined();
});

it("W-004: an unreadable series row is left in place, hidden from the list, and get() names the problem", async () => {
  const seriesRepo = new SeriesRepository(indexedDB);
  const good = createSeries("Readable series");
  await seriesRepo.save(good);
  const damaged = { ...createSeries("Damaged series"), id: "damaged-series-1", title: 42 };
  const db = await openStorybookDb(indexedDB);
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction("series", "readwrite");
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.objectStore("series").put(damaged);
  });
  db.close();

  const list = await seriesRepo.list();
  expect(list.map((item) => item.id)).toEqual([good.id]);
  await expect(seriesRepo.get("damaged-series-1")).rejects.toBeInstanceOf(SeriesSchemaValidationError);

  // A manuscript that belongs to the damaged series still opens; only the series is invisible.
  const bookRepo = new BookRepository(indexedDB);
  const member = { ...createBook("Member"), series_id: "damaged-series-1" };
  await bookRepo.save(member);
  expect((await bookRepo.get(member.id)).series_id).toBe("damaged-series-1");

  // The stored row is untouched.
  const check = await openStorybookDb(indexedDB);
  const row = await asPromise(check.transaction("series", "readonly").objectStore("series").get("damaged-series-1"));
  check.close();
  expect(row).toEqual(damaged);
});

it("W-004: listUnreadable and rawRecord for series report the damaged row without touching it", async () => {
  const seriesRepo = new SeriesRepository(indexedDB);
  await seriesRepo.save(createSeries("Fine series"));
  const damaged = { ...createSeries("Damaged series"), id: "damaged-series-2", title: 7, future_field: { keep: "me" } };
  const db = await openStorybookDb(indexedDB);
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction("series", "readwrite");
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.objectStore("series").put(damaged);
  });
  db.close();
  const before = JSON.stringify(await seriesRepo.rawRecord("damaged-series-2"));

  const unreadable = await seriesRepo.listUnreadable();
  expect(unreadable).toHaveLength(1);
  expect(unreadable[0]).toMatchObject({ id: "damaged-series-2" });
  expect(unreadable[0]!.issues).toContain("title");
  expect(JSON.stringify(await seriesRepo.rawRecord("damaged-series-2"))).toBe(before);
  expect(await seriesRepo.rawRecord("damaged-series-2")).toEqual(damaged);
  expect(await seriesRepo.rawRecord("nope")).toBeUndefined();
});
