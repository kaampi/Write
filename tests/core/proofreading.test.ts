import { describe, expect, it } from "vitest";
import { prepareCorrection, type CorrectionState } from "@core/proofreading/correction";
import { scalarSpanToUtf16, validUtf16Span } from "@core/proofreading/positions";

function state(): CorrectionState {
  return {
    documentId: "chapter-1", revision: 7, text: "😀 This is teh word.",
    formatting: [{ start: 11, end: 14, style: "bold" }],
    placeholders: [
      { id: "inside", at: 12, note: "Keep this note", created_at: "now" },
      { id: "after", at: 15, note: "Later", created_at: "now" }
    ],
    darlings: [{ id: "darling", at: 18, text: "Kept text", created_at: "now" }]
  };
}

describe("proofreading positions", () => {
  it("converts scalar positions after emoji without changing combining sequences", () => {
    const text = "😀 e\u0301 teh";
    const span = scalarSpanToUtf16(text, { start: 5, end: 8 });
    expect(span).toEqual({ start: 6, end: 9 });
    expect(text.slice(span!.start, span!.end)).toBe("teh");
  });
  it("rejects invalid ranges rather than clamping a correction to other text", () => {
    for (const span of [{ start: -1, end: 1 }, { start: 2, end: 1 }, { start: 0.5, end: 1 }, { start: 0, end: 999 }]) {
      expect(scalarSpanToUtf16("abc", span)).toBeNull();
      expect(validUtf16Span("abc", span)).toBe(false);
    }
    expect(validUtf16Span("😀a", { start: 1, end: 2 })).toBe(false);
    expect(validUtf16Span("😀a", { start: 2, end: 3 })).toBe(true);
    expect(scalarSpanToUtf16("😀", { start: 1, end: 1 })).toEqual({ start: 2, end: 2 });
  });
});

describe("prepared corrections", () => {
  it("preserves full-word formatting and anchors, retaining an independent undo snapshot", () => {
    const current = state();
    const correction = prepareCorrection(current, current, { start: 11, end: 14 }, "another")!;
    expect(correction.after.text).toBe("😀 This is another word.");
    expect(correction.after.formatting).toEqual([{ start: 11, end: 18, style: "bold" }]);
    expect(correction.after.placeholders.map((p) => p.at)).toEqual([11, 19]);
    expect(correction.after.darlings[0]!.at).toBe(22);
    expect(correction.after.revision).toBe(8);
    expect(correction.before).toEqual(current);
    correction.after.placeholders[0]!.note = "changed";
    expect(correction.before.placeholders[0]!.note).toBe("Keep this note");
    expect(current).toEqual(state());
  });
  it("rejects stale revisions, different chapters and changed source even if the word still matches", () => {
    const current = state();
    for (const snapshot of [{ ...current, revision: 6 }, { ...current, documentId: "chapter-2" }, { ...current, text: current.text + "!" }]) {
      expect(prepareCorrection(current, snapshot, { start: 11, end: 14 }, "the")).toBeNull();
    }
  });
  it("supports insertion/deletion and rejects paragraph edits or no-ops", () => {
    const current = state();
    expect(prepareCorrection(current, current, { start: 11, end: 15 }, "")!.after.text).toBe("😀 This is word.");
    expect(prepareCorrection(current, current, { start: 11, end: 14 }, "")).toBeNull();
    expect(prepareCorrection(current, current, { start: 11, end: 11 }, "a ")!.after.text).toBe("😀 This is a teh word.");
    expect(prepareCorrection(current, current, { start: 11, end: 14 }, "teh")).toBeNull();
    expect(prepareCorrection(current, current, { start: 11, end: 14 }, "the\nword")).toBeNull();
    const paragraphs = { ...current, text: "one\n\ntwo" };
    expect(prepareCorrection(paragraphs, paragraphs, { start: 2, end: 6 }, "test")).toBeNull();
  });
});
