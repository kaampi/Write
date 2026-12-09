import { parseBook, summarizeBook, type Book, type BookSummary } from "@core/BookSchema";
import type { CoreSyncSink } from "./CoreSyncOutbox";

const DB_NAME = "storybook-ai";
const STORE = "books";
export const ILLUSTRATION_STYLE_STORE = "illustration_styles";
export const SERIES_STORE = "series";
const DB_VERSION = 3;

/**
 * A stored manuscript or series row that fails schema validation. It is never deleted
 * or rewritten by the app; this only describes it so it can be shown and a
 * raw copy exported (W-004: visible recovery for incompatible records).
 */
export type UnreadableRecord = {
  id: string;
  title?: string;
  /** Short validation summary: field path and message only, never manuscript text. */
  issues: string;
};

export class BookNotFoundError extends Error {
  constructor(id: string) {
    super(`Book not found: ${id}`);
    this.name = "BookNotFoundError";
  }
}

export class SchemaValidationError extends Error {
  constructor(id: string, issues: string) {
    super(`Book ${id} failed schema validation on load: ${issues}`);
    this.name = "SchemaValidationError";
  }
}

function openDb(factory: IDBFactory): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = factory.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE)) {
        db.createObjectStore(STORE, { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains(ILLUSTRATION_STYLE_STORE)) {
        db.createObjectStore(ILLUSTRATION_STYLE_STORE, { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains(SERIES_STORE)) {
        db.createObjectStore(SERIES_STORE, { keyPath: "id" });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("IndexedDB open failed"));
  });
}

export function asPromise<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("IndexedDB request failed"));
  });
}

/** A successful put request is not yet a committed IndexedDB transaction. */
export function writeRecord(db: IDBDatabase, store: string, value: unknown): Promise<void> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, "readwrite");
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error ?? new Error("IndexedDB write aborted"));
    try {
      tx.objectStore(store).put(value);
    } catch (error) {
      tx.abort();
      reject(error);
    }
  });
}

export function openStorybookDb(factory: IDBFactory = globalThis.indexedDB): Promise<IDBDatabase> {
  return openDb(factory);
}

export class BookRepository {
  constructor(
    private readonly factory: IDBFactory = globalThis.indexedDB,
    private readonly coreSync?: CoreSyncSink,
    private readonly onSyncQueueError?: (error: unknown) => void
  ) {}

  private async db(): Promise<IDBDatabase> {
    return openDb(this.factory);
  }

  async list(): Promise<BookSummary[]> {
    const db = await this.db();
    const rows = await asPromise(db.transaction(STORE, "readonly").objectStore(STORE).getAll());
    db.close();
    const books: BookSummary[] = [];
    for (const row of rows) {
      const parsed = parseBookSafe(row);
      if (parsed) books.push(summarizeBook(parsed));
    }
    return books.sort((a, b) => b.updated_at.localeCompare(a.updated_at));
  }

  /** Rows that do not parse. Read-only: nothing is written, repaired or removed. */
  async listUnreadable(): Promise<UnreadableRecord[]> {
    const db = await this.db();
    const rows = await asPromise(db.transaction(STORE, "readonly").objectStore(STORE).getAll());
    db.close();
    const unreadable: UnreadableRecord[] = [];
    for (const row of rows) {
      try {
        parseBook(row);
      } catch (error) {
        const record = row as { id?: unknown; title?: unknown };
        if (typeof record?.id !== "string") continue;
        unreadable.push({
          id: record.id,
          ...(typeof record.title === "string" ? { title: record.title } : {}),
          issues: summarizeIssues(error)
        });
      }
    }
    return unreadable;
  }

  /** The stored row exactly as it is, unparsed, for a raw export. */
  async rawRecord(id: string): Promise<unknown | undefined> {
    const db = await this.db();
    const row = await asPromise(db.transaction(STORE, "readonly").objectStore(STORE).get(id));
    db.close();
    return row;
  }

  async get(id: string): Promise<Book> {
    const db = await this.db();
    const row = await asPromise(db.transaction(STORE, "readonly").objectStore(STORE).get(id));
    db.close();
    if (!row) throw new BookNotFoundError(id);
    try {
      return parseBook(row);
    } catch (error) {
      throw new SchemaValidationError(id, error instanceof Error ? error.message : String(error));
    }
  }

  async save(book: Book): Promise<void> {
    const parsed = parseBook(book);
    const db = await this.db();
    try { await writeRecord(db, STORE, parsed); }
    finally { db.close(); }
    try { await this.coreSync?.enqueueSave(parsed); }
    catch (error) { try { this.onSyncQueueError?.(error); } catch { /* local save remains authoritative */ } }
  }

  async delete(id: string): Promise<void> {
    const db = await this.db();
    await asPromise(db.transaction(STORE, "readwrite").objectStore(STORE).delete(id));
    db.close();
    try { await this.coreSync?.enqueueDelete(id); }
    catch (error) { try { this.onSyncQueueError?.(error); } catch { /* local delete remains authoritative */ } }
  }
}

export function summarizeIssues(error: unknown): string {
  const issues = (error as { issues?: unknown })?.issues;
  if (!Array.isArray(issues)) return "The record could not be read.";
  const shown = issues.slice(0, 5).map((issue) => {
    const entry = issue as { path?: unknown[]; message?: unknown };
    const path = Array.isArray(entry.path) ? entry.path.join(".") : "";
    return `${path || "(record)"}: ${typeof entry.message === "string" ? entry.message : "invalid"}`;
  });
  return issues.length > shown.length ? `${shown.join("; ")}; +${issues.length - shown.length} more` : shown.join("; ");
}

function parseBookSafe(row: unknown): Book | undefined {
  try {
    return parseBook(row);
  } catch {
    return undefined;
  }
}
