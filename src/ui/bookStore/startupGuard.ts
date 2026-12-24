/**
 * Start guard (docs: "safe start"). The app reopens the book you had open last. If that book makes the app stop
 * responding while it opens, closing and restarting would freeze it again, every time, and the author is locked out of
 * the whole app. The guard writes a marker BEFORE a book is opened and removes it once the book has been on screen for a
 * few seconds (or the window is closed normally). If the marker is still there at the next start, that start did not
 * finish, so the book is not opened automatically; Home is shown with an explanation and an "Open it anyway" choice.
 *
 * It lives in localStorage, not in the book: nothing about the manuscript is read, changed or deleted by it. It works even
 * when the page is completely frozen, because the marker was written before anything could hang.
 */
export const OPENING_BOOK_KEY = "storybook-ai.opening-book";

/** How long a book must stay open and responsive before a start counts as finished. */
export const START_SETTLED_MS = 4000;

type Marker = { id: string; at: number };

function store(): Pick<Storage, "getItem" | "setItem" | "removeItem"> | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}

export function markOpening(id: string, storage: Pick<Storage, "setItem"> | null = store()): void {
  try {
    storage?.setItem(OPENING_BOOK_KEY, JSON.stringify({ id, at: Date.now() } satisfies Marker));
  } catch { /* the guard is a convenience; never block opening a book */ }
}

export function clearOpening(storage: Pick<Storage, "removeItem"> | null = store()): void {
  try {
    storage?.removeItem(OPENING_BOOK_KEY);
  } catch { /* ignore */ }
}

/** The book whose opening did not finish last time, if any. */
export function interruptedOpening(storage: Pick<Storage, "getItem"> | null = store()): string | null {
  try {
    const raw = storage?.getItem(OPENING_BOOK_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<Marker>;
    return typeof parsed.id === "string" && parsed.id ? parsed.id : null;
  } catch {
    return null;
  }
}
