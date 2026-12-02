import { useEffect, useId, useRef, useState, type Ref } from "react";
import { createPortal } from "react-dom";
import { useLocale } from "./i18n";
import { sanitizePrivateNoteHtml } from "./privateNoteHtml";

export function PrivateNotesButton({ hasNote, open, onClick, buttonRef }: {
  hasNote: boolean;
  open: boolean;
  onClick: () => void;
  buttonRef?: Ref<HTMLButtonElement>;
}) {
  const { messages: m } = useLocale();
  return (
    <button ref={buttonRef} type="button" className="text-button private-notes-button" title={m.privateNotes.title}
      aria-label={hasNote ? m.privateNotes.hasNote : m.privateNotes.title}
      aria-expanded={open} aria-haspopup="dialog" onClick={onClick}>
      <PrivateNotesIcon />
      {hasNote ? <span className="private-notes-dot" aria-hidden="true" /> : null}
    </button>
  );
}

export function PrivateNotesIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
        <rect x="5" y="3" width="15" height="18" rx="2" />
        <path d="M3 7h4M3 12h4M3 17h4M10 8h6M10 12h6M10 16h4" />
      </svg>
  );
}

/** Owns the editing DOM so autosave re-renders never reset the caret or undo stack. */
export function PrivateNotesEditor({ html, entityLabel, onChange, onClose }: {
  html: string;
  entityLabel: string;
  onChange: (html: string) => Promise<void>;
  onClose: () => void;
}) {
  const { messages: m } = useLocale();
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const privacyId = useId();
  const editor = useRef<HTMLDivElement>(null);
  const initialHtml = useRef(html);
  const selection = useRef<Range | null>(null);
  const [active, setActive] = useState<string[]>([]);
  const [saveError, setSaveError] = useState(false);
  const [closing, setClosing] = useState(false);
  const closingRef = useRef(false);
  const timer = useRef<number | null>(null);
  const pending = useRef<Promise<void>>(Promise.resolve());
  const saved = useRef<string | null>(null);
  const saveCallback = useRef(onChange);
  saveCallback.current = onChange;

  function updateActive() {
    setActive(["bold", "italic", "insertUnorderedList", "insertOrderedList"].filter((name) => document.queryCommandState(name)));
  }

  useEffect(() => {
    const root = editor.current;
    if (!root) return;
    const modal = dialog.current;
    modal?.showModal();
    root.innerHTML = sanitizePrivateNoteHtml(initialHtml.current);
    saved.current = root.innerHTML;
    root.focus();
    function rememberSelection() {
      const current = window.getSelection();
      if (current?.rangeCount && root?.contains(current.anchorNode) && root.contains(current.focusNode)) {
        selection.current = current.getRangeAt(0).cloneRange();
        updateActive();
      }
    }
    document.addEventListener("selectionchange", rememberSelection);
    return () => {
      if (timer.current !== null) window.clearTimeout(timer.current);
      document.removeEventListener("selectionchange", rememberSelection);
      modal?.close();
    };
  }, []);

  function cancelTimer() {
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = null;
  }

  // Serialise saves so an older asynchronous write cannot overwrite a newer note.
  function persistHtml(html: string): Promise<void> {
    const job = pending.current.then(async () => {
      if (saved.current === html) return;
      await saveCallback.current(html);
      saved.current = html;
    });
    pending.current = job.catch(() => { setSaveError(true); });
    return job.then(() => { setSaveError(false); });
  }

  function save() {
    if (closingRef.current) return;
    cancelTimer();
    timer.current = window.setTimeout(() => {
      timer.current = null;
      if (editor.current) void persistHtml(sanitizePrivateNoteHtml(editor.current.innerHTML)).catch(() => {});
    }, 400);
  }

  async function closeAfterSave() {
    if (closingRef.current || !editor.current) return;
    closingRef.current = true;
    setClosing(true);
    cancelTimer();
    try {
      await persistHtml(sanitizePrivateNoteHtml(editor.current.innerHTML));
      onClose();
    } catch {
      setSaveError(true);
      closingRef.current = false;
      setClosing(false);
    }
  }

  function command(name: string, value?: string) {
    if (closingRef.current) return;
    editor.current?.focus();
    const current = window.getSelection();
    if (selection.current && editor.current?.contains(selection.current.commonAncestorContainer)) {
      current?.removeAllRanges();
      current?.addRange(selection.current);
    }
    document.execCommand(name, false, value);
    updateActive();
    save();
  }

  function resize(delta: number) {
    // execCommand's seven browser sizes apply to selected text and future typing.
    editor.current?.focus();
    const current = window.getSelection();
    if (selection.current && editor.current?.contains(selection.current.commonAncestorContainer)) {
      current?.removeAllRanges();
      current?.addRange(selection.current);
    }
    const size = Number(document.queryCommandValue("fontSize")) || 3;
    command("fontSize", String(Math.max(1, Math.min(7, size + delta))));
  }

  return createPortal(
    <dialog ref={dialog} className="edit-card private-notes private-notes-modal"
      aria-labelledby={titleId} aria-describedby={privacyId}
      onCancel={(event) => event.preventDefault()}
      onKeyDown={(event) => {
        event.stopPropagation();
        if (event.key === "Escape") event.preventDefault();
      }}>
      <div className="private-notes-head">
        <div>
          <h2 id={titleId}>{m.privateNotes.title}</h2>
          <p className="quiet private-notes-entity">{entityLabel}</p>
        </div>
        <button type="button" className="text-button" aria-label={m.common.close} title={m.common.close} disabled={closing} onClick={() => void closeAfterSave()}>×</button>
      </div>
      <p id={privacyId} className="quiet">{m.privateNotes.privacy}</p>
      <div className="private-notes-toolbar" role="group" aria-label={m.privateNotes.formatting}>
        {([
          ["bold", m.privateNotes.bold, <b key="b">B</b>],
          ["italic", m.privateNotes.italic, <i key="i">I</i>],
          ["insertUnorderedList", m.privateNotes.bullets, "• ≡"],
          ["insertOrderedList", m.privateNotes.numbering, "1. ≡"]
        ] as const).map(([action, label, icon]) => (
          <button key={action} type="button" title={label} aria-label={label} aria-pressed={active.includes(action)}
            onMouseDown={(event) => event.preventDefault()} onClick={() => command(action)}>{icon}</button>
        ))}
        <button type="button" title={m.privateNotes.smaller} aria-label={m.privateNotes.smaller}
          onMouseDown={(event) => event.preventDefault()} onClick={() => resize(-1)}>A−</button>
        <button type="button" title={m.privateNotes.larger} aria-label={m.privateNotes.larger}
          onMouseDown={(event) => event.preventDefault()} onClick={() => resize(1)}>A+</button>
      </div>
      <div ref={editor} className="private-notes-editor" contentEditable={!closing} suppressContentEditableWarning
        role="textbox" aria-multiline="true" aria-label={m.privateNotes.title}
        data-placeholder={m.privateNotes.placeholder} onInput={save}
        onPaste={(event) => {
          event.preventDefault();
          document.execCommand("insertText", false, event.clipboardData.getData("text/plain"));
          save();
        }}
        onDrop={(event) => event.preventDefault()} />
      {saveError ? <p role="alert">{m.privateNotes.saveError}</p> : null}
      <small className="quiet">{closing ? m.privateNotes.saving : m.privateNotes.autosave}</small>
    </dialog>,
    document.body
  );
}
