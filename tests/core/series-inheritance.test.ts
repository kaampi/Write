import { describe, expect, it } from "vitest";
import { inheritedFactsFor, mergeInheritedFacts, type NarrativeFact } from "@core/NarrativeFact";
import { createBook } from "@core/BookSchema";
import { applyAuthorDraft } from "@core/ConsistencyGate";

const locked = (ref: string, label: string, predicate: "core.identity" | "core.trait", value: string): NarrativeFact[] =>
  applyAuthorDraft([], { entity_ref: ref, entity_label: label, predicate, value }, 0);

describe("inheritedFactsFor (what the book's Story Bible shows from the series)", () => {
  const series = [...locked("kael", "Kael", "core.identity", "captain"), ...locked("kael", "Kael", "core.trait", "grey eyes"), ...locked("mira", "Mira", "core.identity", "doctor")];

  it("is every locked series fact for a book with none of its own", () => {
    expect(inheritedFactsFor([], series).map((f) => f.value).sort()).toEqual(["captain", "doctor", "grey eyes"]);
  });

  it("leaves out a value the book has its own locked fact for (same card and predicate): the book wins", () => {
    const own = locked("kael", "Kael", "core.identity", "pilot");
    expect(inheritedFactsFor(own, series).map((f) => f.value).sort()).toEqual(["doctor", "grey eyes"]);
  });

  it("is empty for a standalone book and ignores series facts that are not locked", () => {
    expect(inheritedFactsFor([], [])).toEqual([]);
    const proposed = series.map((f) => ({ ...f, status: "ai_proposed" as const }));
    expect(inheritedFactsFor([], proposed)).toEqual([]);
  });

  it("agrees with what the prompts get: mergeInheritedFacts = own facts + exactly these", () => {
    const own = locked("kael", "Kael", "core.identity", "pilot");
    expect(mergeInheritedFacts(own, series)).toEqual([...own, ...inheritedFactsFor(own, series)]);
    expect(createBook("x").facts).toEqual([]);
  });
});
