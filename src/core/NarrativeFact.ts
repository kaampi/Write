import { z } from "zod";
import { normalizeValue } from "./ids";
import { CORE_PREDICATES, type CorePredicate } from "./predicates";

export const FactStatusSchema = z.enum(["locked", "ai_proposed", "flagged"]);
export type FactStatus = z.infer<typeof FactStatusSchema>;

export const FactSourceSchema = z.enum(["author", "extractor"]);
export type FactSource = z.infer<typeof FactSourceSchema>;

/**
 * Which piece of the author's own writing an extractor-sourced fact was
 * pulled from — shown in the review queue as "Source: X" (roadmap: extract
 * candidate facts from planning content, not just Lore/Interview/Chapter).
 * Purely a display label; it plays no role in the ConsistencyGate or the
 * story-time visibility gate, which stay keyed off `chapter_id`/`scene_id`
 * and `status` as before. Missing on facts from before this field existed,
 * and on any author-typed fact — both render with no source line.
 */
export const FactOriginSchema = z.enum(["chapter", "interview", "lore", "brainstorm", "synopsis", "brief", "series"]);
export type FactOrigin = z.infer<typeof FactOriginSchema>;

/**
 * One established (or proposed) narrative claim.
 * In this app the Story Bible *is* these rows — not an export shadow.
 * Facts are never deleted once locked; they are superseded.
 * Proposed/flagged rows may be dropped if the author rejects them
 * before they become truth.
 */
export const NarrativeFactSchema = z.object({
  id: z.string().min(1),
  entity_ref: z.string().min(1),
  entity_label: z.string().min(1),
  predicate: z.enum(CORE_PREDICATES),
  value: z.string().min(1),
  sequence_index: z.number().int().nonnegative(),
  chapter_id: z.string().min(1).optional(),
  /**
   * Which scene within chapter_id established this fact. Optional,
   * additive, non-breaking — same pattern as chapter_id. Missing on
   * older saves and on facts predating scene-awareness.
   */
  scene_id: z.string().min(1).optional(),
  status: FactStatusSchema,
  source: FactSourceSchema,
  origin: FactOriginSchema.optional(),
  conflict_with: z.string().min(1).optional(),
  superseded_by: z.string().min(1).optional(),
  /**
   * When true, Draft / brainstorm / extract prompts omit this row.
   * Missing on older saves — the claim stays visible to the model.
   */
  hidden_from_ai: z.boolean().optional(),
  /**
   * Manual override for Draft's automatic story-time position filter
   * (roadmap-ideas.md #24): "include" always shows this fact to Draft
   * regardless of chapter position, "exclude" always hides it. Missing
   * (the common case) leaves the automatic story-time guess in charge —
   * this is the safety valve for when that guess is wrong, not a
   * replacement for it.
   */
  position_override: z.enum(["include", "exclude"]).optional(),
  /**
   * True when this flagged row is a near-duplicate of `conflict_with`
   * (e.g. "captain" vs "captain on a space ship") rather than a genuine
   * contradiction — the review UI offers "Merge" instead of "pick a side".
   * Missing on older saves and on genuine conflicts.
   */
  is_merge_suggestion: z.boolean().optional(),
  /**
   * Where a series-level fact was promoted from — set only by the author's
   * explicit "Send to series" action on an already-locked book fact, never
   * by the extractor. `source_book_title` (and `source_chapter_title`,
   * when the fact was attached to a chapter) are denormalized at
   * promotion time, same reasoning as `entity_label`: the series fact
   * must still read sensibly ("Established in: X, chapter Y") if that
   * book is later renamed or deleted, without a live cross-repository
   * lookup every time the series Story Bible renders.
   */
  source_book_id: z.string().min(1).optional(),
  source_book_title: z.string().min(1).optional(),
  source_chapter_title: z.string().min(1).optional(),
  /**
   * "A character's lie shouldn't become a fact in your AI story memory" -
   * Mats, 2026-10-31, relaying a reader's question. Missing means
   * "confirmed" (the overwhelming majority of facts, and every fact from
   * before this field existed) - a claim the narration itself states as
   * true, not just something one character asserted. "unconfirmed" is for
   * a claim that only ever came from someone's mouth: a lie, a rumor, a
   * guess, an alibi - still worth remembering (a later chapter may need to
   * know exactly what was claimed), but never fed to Draft as settled
   * backstory the way a locked fact normally is. Independent of `status`:
   * an unconfirmed claim can still be `locked` (the author is certain the
   * CLAIM itself is canon - that's what got said - without that claim
   * being true in-world).
   */
  confidence: z.enum(["confirmed", "unconfirmed"]).optional(),
  /**
   * Who in the story made an `unconfirmed` claim - the entity_ref of a
   * character, same deterministic slugify(name) scheme as entity_ref
   * itself. `claimed_by_label` is denormalized display text (same
   * reasoning as `source_book_title`: still readable if that character's
   * card is later renamed or merged away). Both optional and only
   * meaningful alongside `confidence: "unconfirmed"` - a confirmed fact
   * has no single claimant, it is simply true.
   */
  claimed_by_ref: z.string().min(1).optional(),
  claimed_by_label: z.string().min(1).optional(),
  created_at: z.string().min(1)
});
export type NarrativeFact = z.infer<typeof NarrativeFactSchema>;

export type FactDraft = {
  entity_ref: string;
  entity_label: string;
  predicate: CorePredicate;
  value: string;
  confidence?: "confirmed" | "unconfirmed";
  claimed_by_ref?: string;
  claimed_by_label?: string;
};

export function isActiveFact(fact: NarrativeFact): boolean {
  return fact.superseded_by === undefined;
}

export function activeFacts(facts: NarrativeFact[]): NarrativeFact[] {
  return facts.filter(isActiveFact);
}

export function lockedFacts(facts: NarrativeFact[]): NarrativeFact[] {
  return facts.filter((fact) => isActiveFact(fact) && fact.status === "locked");
}

/**
 * Locked facts sourced from one chapter — for warning an author who is
 * about to discard or remove it that this Story Bible truth traces back
 * to text that is about to disappear. Deleting the chapter never touches
 * these rows (they are not deleted with it), so the warning is the only
 * signal the author gets before the link between fact and source text is
 * lost for good.
 */
export function lockedFactsFromChapter(facts: NarrativeFact[], chapterId: string): NarrativeFact[] {
  return lockedFacts(facts).filter((fact) => fact.chapter_id === chapterId);
}

/**
 * A book that belongs to a Series reads the series' own locked facts as a
 * base layer, on top of which this book's own locked facts for the same
 * entity+predicate win — "what held in the series isn't automatically
 * still true in this book" the same way a later chapter can supersede an
 * earlier one. Only LOCKED book facts override (a merely flagged or
 * proposed book-level claim hasn't been decided yet, so the series' word
 * still stands until the author resolves it). Returns the book's own
 * facts unchanged, with any non-overridden series facts appended — the
 * result is meant for read-only consumption (prompt-building, display),
 * never written back as a book's own `facts`, since that would duplicate
 * series canon into every book that inherits it.
 */
/**
 * Whether locking `value` for `entity_ref`+`predicate` in a book would
 * silently diverge from what the series already says — the book's own
 * fact still wins either way (same as `mergeInheritedFacts`), this is
 * only for surfacing that divergence to the author before it happens
 * rather than after, so "bok 3 ändrar en fakta som kom från bok 1" is a
 * choice, not a surprise. Returns the series' current value when it
 * conflicts, `undefined` when there's nothing to warn about (no series
 * fact for this entity+predicate, or the value matches).
 */
export function seriesCanonConflict(
  entity_ref: string,
  predicate: CorePredicate,
  value: string,
  seriesFacts: NarrativeFact[]
): string | undefined {
  const match = lockedFacts(seriesFacts).find((fact) => fact.entity_ref === entity_ref && fact.predicate === predicate);
  if (!match || normalizeValue(match.value) === normalizeValue(value)) return undefined;
  return match.value;
}

/** The series' locked facts a book inherits: all of them except those the book has its own locked value for (same card and predicate). */
export function inheritedFactsFor(bookFacts: NarrativeFact[], seriesFacts: NarrativeFact[]): NarrativeFact[] {
  if (seriesFacts.length === 0) return [];
  const overridden = new Set(lockedFacts(bookFacts).map((fact) => `${fact.entity_ref}\u0000${fact.predicate}`));
  return lockedFacts(seriesFacts).filter((fact) => !overridden.has(`${fact.entity_ref}\u0000${fact.predicate}`));
}

export function mergeInheritedFacts(bookFacts: NarrativeFact[], seriesFacts: NarrativeFact[]): NarrativeFact[] {
  const inherited = inheritedFactsFor(bookFacts, seriesFacts);
  if (inherited.length === 0) return bookFacts;
  return [...bookFacts, ...inherited];
}
