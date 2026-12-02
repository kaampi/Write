import { validUtf16Span } from "@core/proofreading/positions";
import type { Correction } from "@core/proofreading/correction";
import type { TextSpan } from "@core/textSpan";
import { flowBlocks, proseFromElement } from "./proseDom";

type Point = { node: Text; offset: number };
type Character = { value: string; start: Point; end: Point };

/** Map normalized prose to actual text nodes, including whitespace collapsed by
 * proseFromElement. Rendering diagnostics never mutates the editable DOM.
 */
export function proofreadingRange(root: HTMLElement, source: string, span: TextSpan): Range | null {
  return proofreadingRangeMapper(root, source)(span);
}

export function proofreadingRangeMapper(root: HTMLElement, source: string): (span: TextSpan) => Range | null {
  if (proseFromElement(root) !== source) return () => null;
  const blocks = flowBlocks(root);
  const runs: { start: number; text: string; characters: Character[] }[] = [];
  let position = 0;
  for (const block of blocks.length ? blocks : [root]) {
    const raw: Character[] = [];
    const walker = root.ownerDocument.createTreeWalker(block, NodeFilter.SHOW_TEXT);
    let node: Node | null;
    while ((node = walker.nextNode())) {
      const text = node as Text;
      for (let i = 0; i < text.data.length; i++) {
        raw.push({ value: text.data[i]!, start: { node: text, offset: i }, end: { node: text, offset: i + 1 } });
      }
    }
    const normalized: Character[] = [];
    for (let i = 0; i < raw.length; i++) {
      const character = raw[i]!;
      if (/\s/.test(character.value)) {
        let end = character.end;
        while (i + 1 < raw.length && /\s/.test(raw[i + 1]!.value)) end = raw[++i]!.end;
        if (normalized.length && i + 1 < raw.length) normalized.push({ value: " ", start: character.start, end });
      } else normalized.push(character);
    }
    if (!normalized.length) continue;
    const text = normalized.map((char) => char.value).join("");
    runs.push({ start: position, text, characters: normalized });
    position += text.length + 2;
  }
  if (runs.map((run) => run.text).join("\n\n") !== source) return () => null;
  return (span) => {
  if (!validUtf16Span(source, span)) return null;
  // A correction may not cross paragraph or invisible structural markers.
  const run = runs.find((item) => span.start >= item.start && span.end <= item.start + item.text.length);
  if (!run) return null;
  const localStart = span.start - run.start;
  const localEnd = span.end - run.start;
  const start = run.characters[localStart]?.start ?? run.characters.at(-1)?.end;
  const end = localEnd === localStart ? start : run.characters[localEnd - 1]?.end;
  if (!start || !end) return null;
  const range = root.ownerDocument.createRange();
  range.setStart(start.node, start.offset);
  range.setEnd(end.node, end.offset);
  const hidden = root.querySelectorAll('.prose-quote-marker, .prose-hr, [contenteditable="false"]');
  for (const element of hidden) if (range.intersectsNode(element)) return null;
  return range;
  };
}

/** Native insertion keeps the browser's undo stack. No innerHTML fallback.
 * Caller must suppress its regular input commit during this synchronous call,
 * then commit the prepared text + metadata as one state change on success.
 * Mixed-format replacements and zero-width insertions are intentionally rejected
 * in this first prototype (insertion formatting affinity needs browser tests).
 */
export function applyNativeCorrection(root: HTMLElement, correction: Correction): boolean {
  if (correction.span.start === correction.span.end) return false;
  if (!root.isContentEditable || proseFromElement(root) !== correction.before.text) return false;
  const range = proofreadingRange(root, correction.before.text, correction.span);
  if (!range) return false;
  const stylesAt = (node: Node) => {
    const styles = new Set<string>();
    let element = node.parentElement;
    while (element && element !== root) {
      const tag = element.tagName;
      if (["B", "STRONG"].includes(tag)) styles.add("bold");
      if (["I", "EM"].includes(tag)) styles.add("italic");
      if (tag === "U") styles.add("underline");
      element = element.parentElement;
    }
    return [...styles].sort().join(",");
  };
  const expectedStyle = stylesAt(range.startContainer);
  const walker = root.ownerDocument.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let node: Node | null;
  while ((node = walker.nextNode())) {
    if (range.intersectsNode(node) && stylesAt(node) !== expectedStyle) return false;
  }
  const document = root.ownerDocument;
  const selection = document.getSelection();
  if (!selection) return false;
  const prior = selection.rangeCount ? selection.getRangeAt(0).cloneRange() : null;
  const previousFocus = document.activeElement;
  root.focus({ preventScroll: true });
  selection.removeAllRanges();
  selection.addRange(range);
  // Deprecated, but currently the same undo-preserving primitive used by the
  // existing canvas. Browser + WebView2 acceptance tests remain required.
  document.execCommand(correction.replacement ? "insertText" : "delete", false, correction.replacement);
  const result = proseFromElement(root);
  if (result === correction.after.text) return true;
  if (result !== correction.before.text) {
    throw new Error("Native correction produced unexpected text; synchronize from the DOM before continuing.");
  }
  if (previousFocus instanceof HTMLElement) previousFocus.focus({ preventScroll: true });
  selection.removeAllRanges();
  if (prior) selection.addRange(prior);
  return false;
}
