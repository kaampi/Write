import { useEffect, useRef, useState, type RefObject } from "react";
import type { HarperEngine } from "../proofreading/HarperEngine";
import type { HarperDialectName } from "../proofreading/harperDialect";
import type { ProofreadingDiagnostic } from "@core/proofreading/types";
import { prepareCorrection } from "@core/proofreading/correction";
import { applyNativeCorrection, proofreadingRangeMapper } from "./proofreadingDom";
import { proseFromElement } from "./proseDom";
import { useLocale } from "./i18n";

type Hit = { diagnostic: ProofreadingDiagnostic; range: Range };
type Menu = { hit: Hit; text: string; x: number; y: number };

export function LiveProofreading({ area, text, documentId, anchors, dialect = "American" }: {
  area: RefObject<HTMLDivElement>; text: string; documentId: string; anchors: { at: number }[]; dialect?: HarperDialectName;
}) {
  const { messages: m } = useLocale();
  const engine = useRef<HarperEngine>();
  const composing = useRef(false);
  const ignored = useRef(new Set<string>());
  const [menu, setMenu] = useState<Menu | null>(null);
  useEffect(() => () => { void engine.current?.dispose(); engine.current = undefined; }, []);
  useEffect(() => {
    const root = area.current;
    if (!root || !globalThis.CSS?.highlights || typeof Highlight === "undefined") return;
    const highlights = CSS.highlights;
    let generation = 0;
    let timer: ReturnType<typeof setTimeout>;
    let hits: Hit[] = [];
    const key = (d: ProofreadingDiagnostic) => JSON.stringify([d.rule, d.span.start, text.slice(d.span.start,d.span.end)]);
    function paint() {
      highlights.set("harper", new Highlight(...hits.map(h => h.range)));
    }
    async function analyze(revision: number) {
      if (!root || !text.trim()) return;
      try {
        const { HarperEngine } = await import("../proofreading/HarperEngine");
        if (revision !== generation) return;
        engine.current ??= new HarperEngine();
        engine.current.setDialect(dialect);
        const result = await engine.current.analyze({ documentId, text, revision });
        if (revision !== generation) return;
        const rangeFor = proofreadingRangeMapper(root, text);
        for (const diagnostic of result) {
          if (ignored.current.has(key(diagnostic))) continue;
          const range = rangeFor(diagnostic.span);
          if (range && !range.collapsed) hits.push({ diagnostic, range });
        }
        paint();
      } catch (error) {
        if (revision === generation) console.warn("Local proofreading unavailable", error);
      }
    }
    function reset() {
      const revision = ++generation;
      clearTimeout(timer);
      hits = [];
      highlights.delete("harper");
      setMenu(null);
      if (!composing.current) timer = setTimeout(() => void analyze(revision), 550);
    }
    function start() { composing.current = true; reset(); }
    function end() { composing.current = false; reset(); }
    function click(e: MouseEvent) {
      if (e.ctrlKey || e.metaKey || !document.getSelection()?.isCollapsed) return;
      const hit = hits.find(h => !ignored.current.has(key(h.diagnostic)) && Array.from(h.range.getClientRects()).some(r =>
        e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom));
      setMenu(hit ? { hit, text, x: Math.max(4, Math.min(e.clientX, innerWidth - 280)), y: Math.max(4, Math.min(e.clientY + 8, innerHeight - 150)) } : null);
    }
    const observer = new MutationObserver(reset);
    observer.observe(root, { childList: true, characterData: true, subtree: true });
    root.addEventListener("click", click);
    root.addEventListener("compositionstart", start);
    root.addEventListener("compositionend", end);
    reset();
    return () => {
      generation++;
      clearTimeout(timer);
      observer.disconnect();
      highlights.delete("harper");
      root.removeEventListener("click", click);
      root.removeEventListener("compositionstart", start);
      root.removeEventListener("compositionend", end);
    };
  }, [area, text, documentId, dialect]);

  if (!menu || menu.text !== text) return null;
  const d = menu.hit.diagnostic;
  // Until native undo restores anchor metadata atomically, even an edit
  // before an anchor can shift it irreversibly. Keep diagnostics read-only
  // for anchored documents rather than risking manuscript metadata.
  const canReplace = d.span.start !== d.span.end && anchors.length === 0;
  function apply(replacement: string) {
    const root = area.current;
    if (!root || !canReplace || composing.current || proseFromElement(root) !== text) return;
    const snapshot = { documentId, revision: 0, text };
    const edit = prepareCorrection({ ...snapshot, formatting: [], placeholders: [], darlings: [] }, snapshot, d.span, replacement);
    // execCommand emits native input, just like typing. The canvas owns the
    // resulting text, formatting and anchor updates, including native undo.
    try { if (edit) applyNativeCorrection(root, edit); }
    catch (error) { console.warn("Local correction could not be completed", error instanceof Error ? error.name : "Error"); }
    setMenu(null);
  }
  return <div className="harper-menu" role="dialog" aria-label={d.message}
    style={{ left: menu.x, top: menu.y }} onMouseDown={e => e.preventDefault()}>
    <p>{d.message}</p>
    {canReplace && d.replacements.map(r => <button key={r} onClick={() => apply(r)}>{r || m.editor.harperRemove}</button>)}
    <button onClick={() => {
      ignored.current.add(JSON.stringify([d.rule, d.span.start, text.slice(d.span.start,d.span.end)]));
      CSS.highlights.get("harper")?.delete(menu.hit.range);
      setMenu(null);
    }}>{m.editor.harperIgnore}</button>
    <button aria-label={m.common.close} onClick={() => setMenu(null)}>×</button>
  </div>;
}
