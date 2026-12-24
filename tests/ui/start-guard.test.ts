import { describe, expect, it } from "vitest";
import { OPENING_BOOK_KEY, clearOpening, interruptedOpening, markOpening } from "../../src/ui/bookStore/startupGuard";

function fakeStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
    removeItem: (key: string) => void data.delete(key),
    has: (key: string) => data.has(key)
  };
}

describe("start guard", () => {
  it("a book marked as opening and never cleared is reported as interrupted at the next start", () => {
    const storage = fakeStorage();
    markOpening("book-1", storage);
    expect(interruptedOpening(storage)).toBe("book-1");
  });

  it("a book whose opening finished (marker cleared) is not reported", () => {
    const storage = fakeStorage();
    markOpening("book-1", storage);
    clearOpening(storage);
    expect(interruptedOpening(storage)).toBeNull();
    expect(storage.has(OPENING_BOOK_KEY)).toBe(false);
  });

  it("no marker, or a damaged one, is never an interruption and never throws", () => {
    expect(interruptedOpening(fakeStorage())).toBeNull();
    expect(interruptedOpening(fakeStorage({ [OPENING_BOOK_KEY]: "not json" }))).toBeNull();
    expect(interruptedOpening(fakeStorage({ [OPENING_BOOK_KEY]: JSON.stringify({ id: 5 }) }))).toBeNull();
  });

  it("a storage that refuses to read or write never blocks anything", () => {
    const broken = { getItem: () => { throw new Error("denied"); }, setItem: () => { throw new Error("denied"); }, removeItem: () => { throw new Error("denied"); } };
    expect(() => markOpening("b", broken)).not.toThrow();
    expect(() => clearOpening(broken)).not.toThrow();
    expect(interruptedOpening(broken)).toBeNull();
  });
});
