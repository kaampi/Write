import type { Darling } from "../darlings";
import type { Placeholder } from "../placeholders";
import { joinFlowParagraphs, splitFlowParagraphs } from "../proseFlow";
import { FORMATTING_STYLES, isFullyStyled, mergeAdjacentRanges, shiftFormattingRanges, type ProseFormattingRange } from "../proseFormatting";
import type { TextSpan } from "../textSpan";
import { validUtf16Span } from "./positions";
import { sameProofreadingSnapshot, type ProofreadingSnapshot } from "./types";

export type CorrectionState = ProofreadingSnapshot & {
  formatting: ProseFormattingRange[];
  placeholders: Placeholder[];
  darlings: Darling[];
};

export type Correction = {
  before: CorrectionState;
  after: CorrectionState;
  span: TextSpan;
  replacement: string;
};

/** Preserve notes inside a corrected word by anchoring them to its beginning. */
function moveAnchors<T extends { at: number }>(items: T[], span: TextSpan, length: number): T[] {
  const delta = length - (span.end - span.start);
  return items.map((item) => ({ ...item, at: item.at <= span.start ? item.at : item.at >= span.end ? item.at + delta : span.start }));
}

/** Prepare atomically; the caller commits only after the DOM edit succeeds.
 * Before/after snapshots also retain metadata for native undo/redo integration.
 */
export function prepareCorrection(current: CorrectionState, analyzed: ProofreadingSnapshot, span: TextSpan, replacement: string): Correction | null {
  if (!sameProofreadingSnapshot(current, analyzed) || !validUtf16Span(current.text, span)) return null;
  // First prototype deliberately handles only replacements within one paragraph.
  if (/[\r\n]/.test(current.text.slice(span.start, span.end)) || /[\r\n]/.test(replacement)) return null;
  if (current.text.slice(span.start, span.end) === replacement) return null;
  const nextText = current.text.slice(0, span.start) + replacement + current.text.slice(span.end);
  // The canvas canonicalizes spaces and empty paragraphs on input. Reject an
  // edit whose declared offsets would no longer describe that canonical text.
  if (joinFlowParagraphs(splitFlowParagraphs(nextText)) !== nextText) return null;
  const before = structuredClone(current);
  const formatting = shiftFormattingRanges(before.formatting, span.start, span.end, replacement.length);
  for (const style of FORMATTING_STYLES) {
    if (replacement.length && isFullyStyled(before.formatting, span.start, span.end, style)) {
      formatting.push({ start: span.start, end: span.start + replacement.length, style });
    }
  }
  const after: CorrectionState = {
    ...before,
    revision: before.revision + 1,
    text: nextText,
    formatting: mergeAdjacentRanges(formatting),
    placeholders: moveAnchors(before.placeholders, span, replacement.length),
    darlings: moveAnchors(before.darlings, span, replacement.length)
  };
  return { before, after: structuredClone(after), span: { ...span }, replacement };
}
