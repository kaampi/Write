import type { TextSpan } from "../textSpan";

export function validUtf16Span(text: string, span: TextSpan): boolean {
  const boundary = (at: number) => {
    if (!Number.isInteger(at) || at < 0 || at > text.length) return false;
    const left = text.charCodeAt(at - 1);
    const right = text.charCodeAt(at);
    return !(left >= 0xd800 && left <= 0xdbff && right >= 0xdc00 && right <= 0xdfff);
  };
  return span.start <= span.end && boundary(span.start) && boundary(span.end);
}

/** Use only for an engine API confirmed to return Unicode scalar offsets. */
export function scalarSpanToUtf16(text: string, span: TextSpan): TextSpan | null {
  if (!Number.isInteger(span.start) || !Number.isInteger(span.end) || span.start < 0 || span.end < span.start) return null;
  const boundaries = [0];
  let at = 0;
  for (const character of text) {
    at += character.length;
    boundaries.push(at);
  }
  const start = boundaries[span.start];
  const end = boundaries[span.end];
  return start === undefined || end === undefined ? null : { start, end };
}
