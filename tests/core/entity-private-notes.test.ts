import "fake-indexeddb/auto";
import { IDBFactory } from "fake-indexeddb";
import { describe, expect, it } from "vitest";
import { createBook, parseBook } from "@core/BookSchema";
import { createSeries, parseSeries } from "@core/SeriesSchema";
import { privateNoteFor, setPrivateNote } from "@core/entityPrivateNotes";
import { deleteEntity } from "@core/deleteEntity";
import { applyMerge } from "@core/mergeEntities";
import { BookRepository } from "@persistence/Repository";
import { SeriesRepository } from "@persistence/SeriesRepository";
import { packManuscriptBackup, parseManuscriptBackup } from "@core/manuscriptBackup";
import { packManuscriptExport } from "@core/manuscriptAppExport";
import { exportSandboxCards } from "@core/sandboxExport";
import { draftUserPrompt, recastUserPrompt, polishUserPrompt, formatBibleForPrompt } from "@core/generateProse";
import { brainstormChatSystemPrompt } from "@core/brainstorm";
import { characterInterviewSystem } from "@core/characterInterview";
import { analyzeUserPrompt } from "@core/chapterFeedback";

const richText = '<p><b>SECRET_AUTHOR_NOTE</b> <i>remember this</i></p><ul><li>One</li></ul><ol><li><font size="5">Two</font></li></ol>';

function fixture() {
  const book = createBook("Notes test");
  book.facts = ["emma", "jeff"].map((ref) => ({
    id: ref, entity_ref: ref, entity_label: ref, predicate: "core.identity" as const,
    value: "A person", status: "locked" as const, source: "author" as const,
    sequence_index: 0, created_at: book.created_at
  }));
  return book;
}

describe("author-only entity notes", () => {
  it("loads older books and series without notes", () => {
    const { entity_private_notes: _bookNotes, ...oldBook } = createBook("Old book");
    const { entity_private_notes: _seriesNotes, ...oldSeries } = createSeries("Old series");
    expect(parseBook(oldBook).entity_private_notes).toEqual([]);
    expect(parseSeries(oldSeries).entity_private_notes).toEqual([]);
  });

  it("preserves formatted notes through database reload and full backup restore", async () => {
    const factory = new IDBFactory();
    const books = new BookRepository(factory);
    const seriesRepo = new SeriesRepository(factory);
    const book = fixture();
    book.entity_private_notes = setPrivateNote([], "emma", richText);
    const series = createSeries("Series");
    series.entity_private_notes = setPrivateNote([], "emma", richText);
    await books.save(book);
    await seriesRepo.save(series);
    expect((await books.get(book.id)).entity_private_notes).toEqual(book.entity_private_notes);
    expect((await seriesRepo.get(series.id)).entity_private_notes).toEqual(series.entity_private_notes);
    const restored = parseManuscriptBackup(JSON.parse(JSON.stringify(packManuscriptBackup(book))));
    expect(restored.book.entity_private_notes).toEqual(book.entity_private_notes);
  });

  it("does not change AI prompts or shareable exports", () => {
    const book = fixture();
    const annotated = { ...book, entity_private_notes: setPrivateNote([], "emma", richText) };
    const chapter = book.chapters[0]!;
    const contexts = (input: typeof book) => [
      formatBibleForPrompt(input), draftUserPrompt(input, chapter), recastUserPrompt(input, chapter),
      polishUserPrompt(input, chapter), brainstormChatSystemPrompt(input), analyzeUserPrompt(input, chapter),
      characterInterviewSystem(input, "emma", "Emma", "characters")
    ];
    expect(contexts(annotated)).toEqual(contexts(book));
    const stamp = "2026-11-14T00:00:00.000Z";
    expect(packManuscriptExport(annotated, stamp)).toEqual(packManuscriptExport(book, stamp));
    expect(exportSandboxCards(annotated, stamp)).toEqual(exportSandboxCards(book, stamp));
  });

  it("removes empty notes and cleans up only the deleted entity", () => {
    const book = fixture();
    book.entity_private_notes = setPrivateNote(setPrivateNote([], "emma", richText), "jeff", "<p>Keep</p>");
    expect(setPrivateNote(book.entity_private_notes, "emma", "")).toEqual([{ entity_ref: "jeff", html: "<p>Keep</p>" }]);
    expect(deleteEntity(book, "emma").entity_private_notes).toEqual([{ entity_ref: "jeff", html: "<p>Keep</p>" }]);
  });

  it("retains both notes and their formatting when entities merge", () => {
    const book = fixture();
    book.entity_private_notes = setPrivateNote(setPrivateNote([], "emma", richText), "jeff", "<p><i>Donor</i></p>");
    const merged = applyMerge(book, { refs: ["jeff", "emma"], winnerRef: "emma", finalLabel: "Emma", choices: [] });
    expect(merged.entity_private_notes).toHaveLength(1);
    expect(privateNoteFor(merged.entity_private_notes, "emma")).toBe(`${richText}<p><br></p><p><i>Donor</i></p>`);
    expect(privateNoteFor(merged.entity_private_notes, "jeff")).toBe("");
  });
});
