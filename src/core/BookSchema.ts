import { z } from "zod";
import { POV_MODES, TENSES } from "./craft";
import { CharacterProfileSchema } from "./characterProfile";
import { EventProfileSchema } from "./eventProfile";
import { EntityKindSchema } from "./bibleGroups";
import { EntityMediaSchema, EntityPictureSchema } from "./entityMedia";
import { EntityTrackingSchema } from "./entityTracking";
import { EntityPrivateNoteSchema } from "./entityPrivateNotes";
import { ILLUSTRATION_ORIENTATIONS } from "./illustrationStyle";
import { PUBLISH_FONT_IDS } from "./publishFonts";
import { newId, nowIso, slugify } from "./ids";
import { NarrativeFactSchema, type NarrativeFact } from "./NarrativeFact";
import { ensureBrainstormNotes, NOTE_COLORS } from "./brainstormNotes";
import { parsePlotlineColor, PLOTLINE_COLORS } from "./plotlineColors";
import { ProofreadJobSchema } from "./proofreadSchema";
import { DevelopmentalJobSchema } from "./developmentalSchema";
import { countWords } from "./proseStats";
import { SceneMetaSchema } from "./bookScene";
import { ProseFormattingRangeSchema } from "./proseFormatting";
import { PlaceholderSchema } from "./placeholders";
import { DarlingSchema } from "./darlings";
import { MarkerConversionRuleSchema } from "./markerConversion";

export const PROSE_HISTORY_OPS = [
  "draft",
  "recast",
  "extend",
  "elaborate",
  "rewrite",
  "beat",
  "restore",
  "format",
  "darling",
  "polish",
  "translate"
] as const;
export type ProseHistoryOp = (typeof PROSE_HISTORY_OPS)[number];

/**
 * Default instructions for the Polish step (Settings → its own "Polish"
 * section) — a whole-chapter cleanup pass, separate from Draft/Recast,
 * that the author reviews in a diff before accepting (see
 * PolishReviewCard.tsx). Mats wrote the original version of this prompt
 * himself; kept close to his wording, with two additions: the note about
 * trimming a fact's delivery rather than the fact itself, so an
 * aggressive cut doesn't silently erase the only place a locked Story
 * Bible detail was established; and rule 2 (originally "strip all emotion
 * nouns and adjectives") softened to "vary how emotion is conveyed" —
 * the StoryScope paper (roadmap-ideas.md #45) found human prose names a
 * feeling plainly far more often than AI prose does (29% vs. 8%), while
 * AI leans on bodily sensation almost exclusively (81% vs. 38%); the old
 * absolute rule pushed every rewrite toward the AI-leaning pattern on
 * this one axis. Book-level, not a hardcoded constant like RECAST_SYSTEM,
 * because Mats asked for it to be editable per manuscript.
 */
export const DEFAULT_POLISH_PROMPT = `Act as a ruthless literary editor. Rewrite the provided scene to remove all AI writing habits and elevate the prose to high-end literary fiction standards.

APPLY THESE SPECIFIC EDITORIAL CUTS AND CHANGES:

1. CUT ALL EXPOSITORY INSERTS & RELATIONSHIP LABELS:
   - Remove parenthetical explanations of backstory, dead relatives, or past trauma.
   - Remove relationship labels when characters are introduced (e.g., cut "his longtime friend and chief engineer"). Let their roles and closeness show purely through dialogue and action.
   - Trim how a locked Story Bible fact is delivered, never the fact itself — the information must still be recoverable from the scene, just not stated as a label.

2. VARY HOW EMOTION IS CONVEYED:
   - Don't strip every emotion noun or adjective automatically — naming a feeling plainly (grief, unease, relief, tension, comfort, dread) is sometimes the sharper, more human choice, not always a tell.
   - Replace an emotion word with a physical reaction only when the label is pure padding the action already conveys. Don't force every feeling through the body.

3. REPLACE VAGUE/ABSTRACT STATEMENTS WITH CONCRETE DETAILS:
   - If a character notices "something wrong", "an anomaly", or says "look at this", replace the vague statement with a specific, tangible physical detail (e.g., an exact screen reading, a specific sound, a broken mechanical part, an unexpected flicker).

4. ELIMINATE PURPLE PROSE AND AI CLICHÉS:
   - Remove overused stock phrases (e.g., "racing heart", "fingers dancing/flying", "inky blackness", "creeping sense of unease", "heavy silence", "shadows dancing").
   - Cut filler sentences that just describe scenery without driving the scene (e.g., "the endless void stretched before them").

5. TRIM DIALOGUE & END SHARPLY:
   - Make dialogue more clipped, realistic, and subtextual.
   - Ensure the scene ends on a sharp physical action or a specific line of dialogue. Cut any final sentence that summarizes the mood or acts as a "Hollywood teaser".

Maintain the core narrative beats, but execute them with precision and restraint. Do not invent new plot, characters, or facts. Return ONLY the edited text.`;

export const ProseRevisionSchema = z.object({
  id: z.string().min(1),
  at: z.string().min(1),
  op: z.enum(PROSE_HISTORY_OPS),
  prose: z.string()
});
export type ProseRevision = z.infer<typeof ProseRevisionSchema>;

/** One author-pinned chapter/scene reference — see Chapter.context_refs below. */
export const ChapterContextRefSchema = z.object({
  chapter_id: z.string().min(1),
  /** Absent = the whole chapter; present = just this one scene within it. */
  scene_id: z.string().min(1).optional()
});
export type ChapterContextRef = z.infer<typeof ChapterContextRefSchema>;

export const ChapterSchema = z.object({
  id: z.string().min(1),
  title: z.string(),
  /** Writing instruction for this chapter — not in-world canon. */
  brief: z.string(),
  /**
   * A short, backward-looking digest of what actually happens in this
   * chapter — brief's counterpart, pointed the other way. Written by hand
   * or generated on demand from the chapter's own prose. Feeds
   * `formatStorySoFar` (generateProse.ts), so a later chapter's Draft/
   * Extend/Elaborate/Beat pass can see what happened earlier without
   * needing that chapter's full prose in context. Missing/empty on older
   * saves and any chapter nobody has summarized yet — just leaves it out
   * of the story-so-far block, nothing breaks.
   */
  summary: z.string().default(""),
  prose: z.string(),
  /**
   * Earlier chapter prose from model writes. Newest first.
   * Missing on older saves — default keeps IndexedDB loadable.
   */
  revisions: z.array(ProseRevisionSchema).default([]),
  sequence_index: z.number().int().nonnegative(),
  /** Optional camera for this chapter. Missing fields inherit the manuscript. */
  pov: z.enum(POV_MODES).optional(),
  tense: z.enum(TENSES).optional(),
  viewpoint: z.string().optional(),
  /** Optional register for this chapter. Missing inherits the manuscript Voice. */
  voice: z.string().optional(),
  /** Optional intended reader age for this chapter. Missing inherits the manuscript Reader. */
  reader_age: z.number().int().min(1).max(99).optional(),
  /**
   * Which chapter this one continues. Missing = previous in the list.
   * `"none"` opens a new strand. A chapter id jumps to that strand.
   * Missing on older saves — default keeps IndexedDB loadable.
   */
  continues_from: z.string().min(1).optional(),
  /**
   * Earlier chapters/scenes the author manually pinned as extra context for
   * Draft/Recast on this chapter (roadmap-ideas.md #44) — the model sees
   * their full prose, not just a `formatStorySoFar` summary line, for the
   * cases a summary loses (the exact wording a place or character was
   * first described in). `scene_id` absent pins the whole chapter; present,
   * only that one scene. Author-curated, so never auto-populated and never
   * auto-cleared except when the pinned chapter itself is discarded (see
   * `clearPointersTo`) — a merged-away scene id or a re-split chapter just
   * resolves to nothing and is skipped, same as any other stale reference
   * in this schema. Missing/empty on older saves.
   */
  context_refs: z.array(ChapterContextRefSchema).default([]),
  /**
   * The chapter in the SOURCE book (Book.translated_from_book_id) this one
   * is a translation of — only set on chapters belonging to a translated
   * book (roadmap-ideas.md #43). Set once, when the language version is
   * first created or a chapter is explicitly linked afterward; chapter ids
   * are stable, so this survives the source book being reordered or
   * resplit. Missing on an original, never-translated chapter.
   */
  translated_from_chapter_id: z.string().min(1).optional(),
  /**
   * The source chapter's own prose, exactly as it read the last time this
   * chapter's translation was generated or accepted — not a hash, because
   * the point isn't just to detect that the source changed but to show
   * WHAT changed, by diffing this snapshot against the source's current
   * prose with the same diffProse/HistorySplit the History panel already
   * uses (same-language diff; translated vs. source text side by side
   * would compare two different languages and say nothing useful).
   * Missing until the first translation is generated.
   */
  translated_from_snapshot: z.string().optional(),
  /**
   * When set, the chapter sits in Discarded chapters until restored or thrown away.
   * Missing on older saves — live chapters stay loadable.
   */
  discarded_at: z.string().min(1).optional(),
  /**
   * Illustration shown as a banner at the top of the chapter editor and
   * carried into Publish's HTML/ePub/PDF exports. Missing until the author
   * uploads one.
   */
  startImage: EntityPictureSchema.optional(),
  /**
   * Where this chapter's scenes split, plus per-scene title/brief. Missing/
   * empty until the author splits the chapter — chapterScenes() (bookScene.ts)
   * derives a single scene from `prose` in that case. Never stores prose
   * itself; a split is a paragraph index, so `prose` stays the one source
   * of truth for the text (see bookScene.ts for the full design decision).
   */
  scenes: z.array(SceneMetaSchema).optional(),
  /**
   * Free-text "when this happens in-world" label — a writing note, not a
   * date. Chapter-level in v1 since a chapter is still exactly one scene
   * (bookScene.ts); moves onto the scene itself once real scene-splitting
   * exists. Missing on older saves.
   */
  story_time: z.string().min(1).optional(),
  /**
   * Sort key for the Timeline's story-clock ordering, independent of
   * `sequence_index` (manuscript/reading order). Missing = falls back to
   * `sequence_index`, so an untouched book's timeline matches its
   * manuscript order exactly. Only ever written by timeline.ts's
   * moveStoryTimeOrder() so it always stays a consistent 0..N-1 ranking
   * across live chapters — never patched ad hoc via updateChapter().
   */
  story_time_order: z.number().int().nonnegative().optional(),
  /**
   * Which of the book's plotlines run through this chapter. Chapter-level
   * in v1, same reasoning as story_time — a chapter is still one scene.
   * Missing/empty on older saves and untouched chapters.
   */
  plotline_ids: z.array(z.string().min(1)).optional(),
  /**
   * Bold/Italic/Underline ranges over `prose`'s own character offsets —
   * display-only formatting, never spliced into the text itself, so the
   * model, extraction, proofreading, and word count all keep reading
   * `prose` exactly as before. Missing/empty on older saves and chapters
   * with no formatting applied. Cleared (not migrated) whenever `prose` is
   * regenerated wholesale (Draft, Recast, restoring an older revision) —
   * old positions would no longer line up with the new text.
   */
  formatting: z.array(ProseFormattingRangeSchema).optional(),
  /**
   * Point markers the author drops mid-draft without breaking flow — "what
   * was this character's last name again?" — a sticky note at a text
   * offset, display-only like `formatting` and for the same reason: the
   * model, extraction, proofreading, and word count all keep reading
   * `prose` exactly as before. Missing/empty on older saves and chapters
   * with none. Cleared (not migrated) whenever `prose` is regenerated
   * wholesale (Draft, Recast, restoring an older revision) — same policy as
   * `formatting`, for the same reason: old positions no longer line up
   * with the new text.
   */
  placeholders: z.array(PlaceholderSchema).optional(),
  /**
   * Cut passages kept on purpose — "kill your darlings" but keep the
   * bodies. Point-anchored the same way `placeholders` is, so a darling
   * restores to the spot it was cut from through ordinary edits elsewhere.
   * Unlike `formatting`/`placeholders`, NOT cleared when `prose` is
   * regenerated wholesale (Recast, restoring an older revision): the
   * author's actual cut text would be lost, not just a stale position, so
   * a darling instead keeps its (now best-effort) spot, clamped to the new
   * prose's length when restored. Missing/empty on older saves and
   * chapters with none.
   */
  darlings: z.array(DarlingSchema).optional()
});
export type Chapter = z.infer<typeof ChapterSchema>;

export const PlotlineSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  color: z.preprocess((value) => parsePlotlineColor(value), z.enum(PLOTLINE_COLORS)),
  /** Optional, shown as a tooltip over the thread's name and its bars in the Timeline/Plotlines board — never required, missing on every save before this field existed. */
  description: z.string().optional(),
  /** When true, this thread is left out of the Draft/Extend/Elaborate/Beat prompts (generateProse.ts's formatPlotlinesForPrompt) even for a chapter tagged against it. Missing/false = included, the default for every thread until the author opts one out. */
  hide_from_ai: z.boolean().optional()
});
export type Plotline = z.infer<typeof PlotlineSchema>;

export const WritingGoalSchema = z.object({
  targetWords: z.number().int().positive(),
  /** ISO date, e.g. "2026-12-31". */
  deadline: z.string().min(1),
  daysPerWeek: z.number().int().min(1).max(7)
});
export type WritingGoal = z.infer<typeof WritingGoalSchema>;

export const BrainstormNoteSchema = z.object({
  id: z.string().min(1),
  text: z.string(),
  x: z.number(),
  y: z.number(),
  color: z.enum(NOTE_COLORS).default("paper"),
  send_index: z.number().int().nonnegative().optional(),
  /**
   * Card width in pixels, author-resized by dragging its right edge.
   * Missing = the board's default width (`NOTE_WIDTH` in
   * BrainstormBoard.tsx). A long note otherwise only grows taller, never
   * wider, and can end up longer than the screen (Mats, 2026-11-05:
   * "texterna skjuter iväg så kortet blir längre än skärmen... Skulle man
   * kunna skala om kortet själv? I bredd tänker jag.").
   */
  width: z.number().positive().optional()
});

export const BookSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  /** Camera for drafted prose. Writing instruction, not a world fact. */
  pov: z.enum(POV_MODES).default("limited"),
  /** Verb tense for drafted prose. Writing instruction, not a world fact. */
  tense: z.enum(TENSES).default("past"),
  /** Named viewpoint for limited / first person. Empty until the author chooses. */
  viewpoint: z.string().default(""),
  /** How the prose should sound. Writing instruction, not a world fact. */
  voice: z.string(),
  /**
   * Active illustration-style prompt text. Filled by picking a library entry, freely
   * editable afterward, independent of the library once set. Missing on older saves.
   */
  illustration_style: z.string().default(""),
  /**
   * Aspect ratio to hint into generated illustration prompts. Missing on older
   * saves — landscape matches the library's own example images.
   */
  illustration_orientation: z.enum(ILLUSTRATION_ORIENTATIONS).default("landscape"),
  /**
   * Drop-cap ("anfang") height, in lines, for each chapter's opening
   * letter — 0 turns it off. A manuscript-wide typesetting choice, not a
   * writing instruction, so it lives here rather than as a one-off Publish
   * option: the same value both previews live in the editor (on the first
   * paragraph of each chapter) and carries into Publish's exports, instead
   * of the author having to remember to re-pick it at export time. Missing
   * on older saves — 0 keeps today's plain-paragraph look.
   */
  drop_cap_lines: z.number().int().min(0).max(5).default(0),
  /**
   * Body-text typeface — the first piece of a larger Typography settings
   * group (roadmap-ideas.md, 2026-10-09: weight/size/color and a matching
   * heading typeface are follow-ups). One manuscript-wide choice drives
   * both the live editor and Publish's exports, instead of Publish having
   * its own separate, unsaved font picker the way it used to (an author
   * had to re-pick a font on every export, and never saw it while
   * writing). Missing on older saves — "literata" is the editor's new
   * default serif, chosen for this since the previous hardcoded editor
   * font (Newsreader) isn't one of Publish's embeddable choices.
   */
  body_font: z.enum(PUBLISH_FONT_IDS).default("literata"),
  /**
   * Body-text weight — the second piece of Typography (after body_font;
   * size/color and a matching heading typeface are still follow-ups, see
   * roadmap-ideas.md). Only "regular"/"bold" because that's what every
   * bundled font actually embeds (publishFonts.ts loads just those two
   * static weights per family) — a finer scale would need more font files
   * per family. Same live-editor-plus-export wiring as body_font. Missing
   * on older saves — "regular" keeps today's look.
   */
  body_font_weight: z.enum(["regular", "bold"]).default("regular"),
  /**
   * Body-text color — two values, not one, because the editor itself has
   * a dark and a light theme (Settings → General has no toggle for this;
   * it's the header's own Light/Dark switch) and Mats asked for the
   * prose to stay legible and intentional in both rather than picking a
   * single color that would look wrong in one of them. Defaults match
   * today's actual rendered color in each theme (styles.css's --text:
   * #f3eadc dark / #2a2218 light), so choosing custom colors is opt-in —
   * nothing changes on an existing manuscript until the author picks one.
   * Exports (HTML/ePub/ODT/RTF/PDF) are static, theme-less documents, so
   * they always use body_color_light — the printed-page convention of
   * dark text on a light background, same choice already made for every
   * export's own CSS/style defaults before this field existed.
   */
  body_color_dark: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/)
    .default("#f3eadc"),
  body_color_light: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/)
    .default("#2a2218"),
  /**
   * Decorative style for scene breaks (a `---` paragraph on its own) — the
   * third piece of Typography, same manuscript-wide/live-editor-plus-export
   * wiring as drop_cap_lines and body_font. "plain" keeps today's short
   * unadorned rule; the other four are named ornaments (fading rule plus a
   * centered symbol) the author picks from rather than typing free
   * CSS/Unicode. Missing on older saves — "plain" keeps today's look.
   */
  scene_break_style: z.enum(["plain", "vignette", "diamond", "fleur", "sparkle"]).default("plain"),
  /**
   * Scale factors on top of scene_break_style's own per-ornament width/
   * spacing — "narrow"/"wide" and "tight"/"loose" multiply each style's
   * existing numbers rather than replacing them with one shared absolute
   * value, so a narrowed diamond and a narrowed vignette stay proportioned
   * the same relative to each other as the defaults already are. Only
   * applies where a scene break actually draws a line with real width/
   * margin — the live editor, HTML/ePub, and PDF. RTF/ODT/IDML already
   * collapse every style to a single centered symbol with no line
   * geometry at all (see SCENE_BREAK_ORNAMENTS' own comment in
   * manuscriptExport.ts), so width/spacing have nothing to scale there.
   * Mats, 2026-11-05: "Valbar bredd på linjen" / "Valbart mellanrum
   * ovanför och under linjen."
   */
  scene_break_width: z.enum(["narrow", "default", "wide"]).default("default"),
  scene_break_spacing: z.enum(["tight", "default", "loose"]).default("default"),
  /**
   * Page size for every format with a real printed page — IDML, PDF, and
   * ODT (RTF and HTML/ePub have no fixed page geometry to set). The
   * fourth piece of Typography, same manuscript-wide/live-editor-plus-
   * export wiring as the others: the live editor's writing column also
   * scales its width to roughly match the chosen page's proportions (not
   * true pagination — the editor still scrolls as one continuous column;
   * real page-by-page layout is Publish's job, and ultimately InDesign/
   * Affinity's for IDML). "6x9" (a common trade-paperback trim) is the
   * default rather than a plain paper size, since this app's exports are
   * manuscripts headed toward a book, not office documents. Missing on
   * older saves — "6x9" keeps a sensible default rather than an unset page.
   * "pocket"/"storpocket"/"a5"/"s5" are the common Nordic trade trims
   * (Mats, 2026-11-04) — their dimensions live in manuscriptExport.ts's
   * PAGE_SIZES, same as every size here.
   */
  page_size: z.enum(["a4", "letter", "6x9", "pocket", "storpocket", "a5", "s5"]).default("6x9"),
  /**
   * Page margin for the same three formats as page_size, one shared
   * setting rather than per-format — a preset (not a free numeric field)
   * to keep the control as simple as the rest of Typography. Missing on
   * older saves — "normal" (0.75in) matches IDML's original fixed margin.
   */
  page_margin: z.enum(["narrow", "normal", "wide"]).default("normal"),
  /**
   * Decorative backdrop shown behind the chapter-head card and the prose
   * page in the live editor — purely a writing-environment preference, not
   * part of Typography's manuscript-wide/export-affecting settings above:
   * Publish's exports are static documents with no "canvas" to speak of, so
   * this never touches them. "none" keeps today's plain panel background.
   * Both the chapter-head card and the prose page itself are opaque
   * (--panel) regardless of this setting, so an arbitrarily busy image
   * never has to be checked for text contrast — only the margins around
   * those cards show it. Missing on older saves — "none" keeps today's look.
   */
  editor_background: z
    .enum(["none", "forest", "milky-way", "cork", "triangles", "fabric", "school", "pine", "leaves"])
    .default("none"),
  /**
   * Instructions for the Polish step — a whole-chapter cleanup pass the
   * author reviews in a diff before accepting, separate from Draft/
   * Recast. Editable per manuscript (Settings → Polish); defaults to
   * Mats's own ruthless-editor prompt. Missing on older saves — the
   * default keeps today's Polish behavior.
   */
  polish_prompt: z.string().default(DEFAULT_POLISH_PROMPT),
  /**
   * Language the sentences are written in. Writing instruction, not a world fact.
   * Missing or empty on older saves — Draft infers from the manuscript.
   */
  prose_language: z.string().default(""),
  /**
   * Shared by every book in a translation family (roadmap-ideas.md #43) —
   * the original manuscript and each of its language versions all carry
   * the same id, generated once when the first translation is spun off
   * from a book that didn't have one yet. Lets the shelf (Home.tsx) group
   * them and the editor offer a language switcher without a separate
   * lookup table; `prose_language` already tells them apart within the
   * group. Missing on a manuscript with no translations.
   */
  translation_group_id: z.string().min(1).optional(),
  /**
   * The book this one was translated FROM — unset on the original/source
   * book in a translation group, set on every language version spun off
   * from it. A straight book id, not a chapter-level pointer: chapter
   * correspondence within the pair is each Chapter's own
   * translated_from_chapter_id instead, since chapters can be added,
   * reordered, or resplit independently in either book afterward.
   */
  translated_from_book_id: z.string().min(1).optional(),
  /**
   * The Series this book belongs to, if any — lets it inherit the
   * series' own locked facts (SeriesSchema.ts) as a base Story Bible,
   * on top of which this book's own facts can still override a given
   * entity/predicate. Missing on a standalone book, same as today.
   */
  series_id: z.string().min(1).optional(),
  /**
   * Intended reader age. Writing instruction, not a world fact.
   * Missing on older saves — empty keeps the adult Dale–Chall baseline.
   */
  reader_age: z.number().int().min(1).max(99).optional(),
  /**
   * Private scratch before (and beside) the map. Draft never reads this.
   * Missing on older saves — default keeps IndexedDB loadable.
   */
  brainstorm: z.string().default(""),
  /**
   * Free notes on the Brainstorm surface. Missing on older saves.
   * The running `brainstorm` string stays in sync for prompts and find.
   */
  brainstorm_notes: z.array(BrainstormNoteSchema).default([]),
  /**
   * Short-form story. A writing map for Draft, not locked canon.
   * Missing on older saves — default keeps IndexedDB loadable.
   */
  synopsis: z.string().default(""),
  /**
   * Bold/Italic/Underline ranges over `synopsis`'s own character offsets —
   * same display-only mechanism as `Chapter.formatting` (see that field's
   * own comment), just for the book-level synopsis instead of one
   * chapter's prose. Missing/empty on older saves and a synopsis with no
   * formatting applied (Mats, 2026-11-05: noticed Synopsis used the same
   * rich-text editor as chapter prose but Ctrl+B/I/U silently did nothing
   * there — the formatting storage/toggle wiring had just never been
   * connected for this one surface).
   */
  synopsis_formatting: z.array(ProseFormattingRangeSchema).optional(),
  /**
   * Home page Shelf view (roadmap-ideas.md #58) — optional, author-set
   * presentation for the 3D bookshelf: a cover image (same thumb+full-size
   * pair as chapter start images/entity pictures, `EntityPictureSchema`),
   * a fixed spine color (unset = the shelf's own deterministic per-title
   * color), a height adjustment in percent (-10 to +10, unset/0 = the
   * shelf's shared base height), a display author name (unset/empty =
   * the shelf falls back to showing the app's own name), and a short
   * card description. A deliberate separate field from `synopsis`, not a
   * reuse of it — synopsis is a writing map Draft and the series
   * extractor both read; a quick edit from the shelf's gear dialog
   * should never silently change what Draft sees. None of these are
   * writing instructions or world facts — Draft never reads them.
   * Missing on older saves — the shelf's existing hash-derived look is
   * unchanged until an author opens the gear dialog and sets one.
   */
  cover: EntityPictureSchema.optional(),
  shelf_color: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/)
    .optional(),
  shelf_height_adjust: z.number().int().min(-10).max(10).default(0),
  shelf_author: z.string().default(""),
  shelf_description: z.string().default(""),
  chapters: z.array(ChapterSchema),
  facts: z.array(NarrativeFactSchema),
  /**
   * Portraits and place pictures for later Sandbox export.
   * Missing on older saves — default keeps IndexedDB loadable.
   * Writing prompts never read this.
   */
  media: z.array(EntityMediaSchema).default([]),
  /** Author-only notes, excluded from AI context and publication exports. */
  entity_private_notes: z.array(EntityPrivateNoteSchema).default([]),
  /**
   * Character card fields (pronoun, age, looks, personality, tags).
   * Missing on older saves — default keeps IndexedDB loadable.
   * Tags are shelf/export only. The other fields go into Draft.
   */
  profiles: z.array(CharacterProfileSchema).default([]),
  /**
   * Event card fields (where it happened, who was there) — same
   * side-table pattern as `profiles`. Missing on older saves.
   */
  event_profiles: z.array(EventProfileSchema).default([]),
  /**
   * Entity refs the model must not see. The author still sees the cards.
   * Missing on older saves — default keeps IndexedDB loadable.
   */
  hidden_entities: z.array(z.string().min(1)).default([]),
  /**
   * Shelf overrides when Identity was the first lock (a ship, an order).
   * Missing on older saves — default keeps IndexedDB loadable.
   */
  entity_kinds: z.array(EntityKindSchema).default([]),
  /**
   * Aliases (nicknames, titles) and exclusion phrases per entity — same
   * side-table pattern as `profiles`/`entity_kinds`. Aliases widen name
   * matching for the mentions tracker and the lore-relevance filter;
   * exclusions stop a specific phrase from counting as a mention even
   * though the name/alias appears inside it. Missing on older saves.
   */
  entity_tracking: z.array(EntityTrackingSchema).default([]),
  /**
   * Filters locked Story Bible facts whose origin is lore import by
   * relevance to the chapter being drafted (roadmap-ideas.md #38),
   * instead of including every one of them unconditionally the way
   * chapter/interview-origin facts always are. Off by default — existing
   * books keep today's "everything always included" behavior; an author
   * with a large, lore-heavy Story Bible can turn it on. Missing on
   * older saves.
   */
  filter_lore_by_relevance: z.boolean().default(false),
  /**
   * How hard Proofread's Scenes stage looks for repeated-scene pairs
   * (roadmap-ideas.md #40) — scales the number of candidate pairs actually
   * sent to the model for judgment, after the free local pre-ranking.
   * Unlike Style's sampling (which scales from Context window, a size
   * question — how much fits in one call), this is a how-many-calls-am-I-
   * willing-to-wait-for question Context window is the wrong proxy for:
   * each candidate pair is already small regardless of context window
   * size. "balanced" keeps today's long-standing cap (24) — existing
   * manuscripts proofread exactly as before. Missing on older saves.
   */
  proofread_thoroughness: z.enum(["fast", "balanced", "thorough"]).default("balanced"),
  /**
   * Named threads (plotlines) an author can mark chapters against, shown
   * as a chapter × plotline matrix. Missing on older saves.
   */
  plotlines: z.array(PlotlineSchema).default([]),
  /**
   * Chosen outline method id (roadmap-ideas.md #13), e.g. "snowflake".
   * Purely a UI choice — a method only ever writes into Synopsis or
   * Plotlines, never its own data. Missing means no method chosen.
   */
  development_method: z.string().optional(),
  /**
   * Last-pass Review job over the manuscript. Missing on older saves.
   */
  proofread: ProofreadJobSchema.optional(),
  /** Whole-manuscript developmental analysis (roadmap-ideas.md #14) — a manually started, resumable job, same shape as `proofread`. */
  developmental: DevelopmentalJobSchema.optional(),
  /**
   * Optional author-set word target and deadline. Missing means no goal —
   * no pace UI shown. Missing on older saves.
   */
  goal: WritingGoalSchema.optional(),
  /**
   * Author-defined rules for "Convert markers to formatting" (Settings).
   * Missing on older saves and on a book that's never opened the tool —
   * the Settings panel shows the two starter examples (`*`/`**`) in that
   * case without writing them here, so a book stays untouched until the
   * author actually edits, adds, or removes a rule.
   */
  marker_conversion_rules: z.array(MarkerConversionRuleSchema).optional(),
  created_at: z.string().min(1),
  updated_at: z.string().min(1)
});
export type Book = z.infer<typeof BookSchema>;

export const BookSummarySchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  chapterCount: z.number().int().nonnegative(),
  factCount: z.number().int().nonnegative(),
  /** Whole-manuscript word count (sum of every chapter's prose, same count as writingGoal.ts's manuscriptWordCount) — carried on the summary so the Series detail view can show it per book without loading each full Book. */
  wordCount: z.number().int().nonnegative(),
  updated_at: z.string().min(1),
  created_at: z.string().min(1),
  prose_language: z.string().optional(),
  translation_group_id: z.string().optional(),
  translated_from_book_id: z.string().optional(),
  series_id: z.string().optional(),
  /**
   * Shelf view (roadmap-ideas.md #58) — see Book.cover/shelf_* for what
   * these mean. The full-size image, not the thumbnail: the shelf's 3D
   * cover face is often rendered well past 256px (the thumb's own max
   * edge) once CSS stretches it to the book's depth, especially at a 2x+
   * device pixel ratio — the thumb visibly blurs there. Nothing today
   * shows book covers at true-thumbnail size, so there's no second,
   * smaller field to carry alongside it.
   */
  cover_image_data_url: z.string().optional(),
  shelf_color: z.string().optional(),
  shelf_height_adjust: z.number().optional(),
  shelf_author: z.string().optional(),
  shelf_description: z.string().optional()
});
export type BookSummary = z.infer<typeof BookSummarySchema>;

export function summarizeBook(book: Book): BookSummary {
  return {
    id: book.id,
    title: book.title,
    chapterCount: sortedChapters(book).length,
    factCount: book.facts.filter((fact) => fact.superseded_by === undefined && fact.status === "locked")
      .length,
    wordCount: sortedChapters(book).reduce((sum, chapter) => sum + countWords(chapter.prose), 0),
    updated_at: book.updated_at,
    created_at: book.created_at,
    ...(book.prose_language.trim() ? { prose_language: book.prose_language } : {}),
    ...(book.translation_group_id ? { translation_group_id: book.translation_group_id } : {}),
    ...(book.translated_from_book_id ? { translated_from_book_id: book.translated_from_book_id } : {}),
    ...(book.series_id ? { series_id: book.series_id } : {}),
    ...(book.cover ? { cover_image_data_url: book.cover.imageDataUrl } : {}),
    ...(book.shelf_color ? { shelf_color: book.shelf_color } : {}),
    ...(book.shelf_height_adjust ? { shelf_height_adjust: book.shelf_height_adjust } : {}),
    ...(book.shelf_author.trim() ? { shelf_author: book.shelf_author } : {}),
    ...(book.shelf_description.trim() ? { shelf_description: book.shelf_description } : {})
  };
}

export function parseBook(input: unknown): Book {
  return ensureBrainstormNotes(BookSchema.parse(input));
}

export function createBook(title: string): Book {
  const trimmed = title.trim() || "Untitled manuscript";
  const timestamp = nowIso();
  const chapter = createChapter(0, "Chapter 1");
  return {
    id: newId(),
    title: trimmed,
    pov: "limited",
    tense: "past",
    viewpoint: "",
    voice: "",
    illustration_style: "",
    illustration_orientation: "landscape",
    drop_cap_lines: 0,
    body_font: "literata",
    body_font_weight: "regular",
    body_color_dark: "#f3eadc",
    body_color_light: "#2a2218",
    scene_break_style: "plain",
    scene_break_width: "default",
    scene_break_spacing: "default",
    page_size: "6x9",
    page_margin: "normal",
    editor_background: "none",
    polish_prompt: DEFAULT_POLISH_PROMPT,
    prose_language: "",
    brainstorm: "",
    brainstorm_notes: [],
    synopsis: "",
    shelf_height_adjust: 0,
    shelf_author: "",
    shelf_description: "",
    chapters: [chapter],
    facts: [],
    media: [],
    entity_private_notes: [],
    profiles: [],
    event_profiles: [],
    hidden_entities: [],
    entity_kinds: [],
    entity_tracking: [],
    filter_lore_by_relevance: false,
    proofread_thoroughness: "balanced",
    plotlines: [],
    created_at: timestamp,
    updated_at: timestamp
  };
}

export type EditorSurface =
  | "settings"
  | "brainstorm"
  | "synopsis"
  | "chapter"
  | "ask"
  | "timeline"
  | "plotlines"
  | "method"
  | "guide"
  | "handbook"
  | "darlings";

/**
 * A blank manuscript opens on the Handbook — a new author has nothing to
 * configure yet, but everything to learn. Brainstorm once notes exist.
 * A book with a synopsis but no prose opens on the map. Once a chapter
 * has prose, reopen on the chapter. The Handbook (not the old anchor-driven
 * Guide) is the deliberate, sequential read for a newcomer — the Guide is
 * kept as the reference material behind the in-context "?" buttons.
 */
export function openingSurface(book: Book): EditorSurface {
  if (sortedChapters(book).some((chapter) => chapter.prose.trim().length > 0)) return "chapter";
  if (book.synopsis.trim().length > 0) return "synopsis";
  const notes = book.brainstorm_notes ?? [];
  if (book.brainstorm.trim() || notes.some((note) => note.text.trim())) return "brainstorm";
  return "handbook";
}

export function createChapter(sequence_index: number, title = ""): Chapter {
  return {
    id: newId(),
    title: title.trim() || `Chapter ${sequence_index + 1}`,
    brief: "",
    summary: "",
    prose: "",
    revisions: [],
    sequence_index,
    context_refs: []
  };
}

export function touch(book: Book, patch: Partial<Book>): Book {
  return { ...book, ...patch, updated_at: nowIso() };
}

export function isLiveChapter(chapter: Chapter): boolean {
  return chapter.discarded_at === undefined;
}

export function sortedChapters(book: Book): Chapter[] {
  return book.chapters.filter(isLiveChapter).sort((a, b) => a.sequence_index - b.sequence_index);
}

export function discardedChapters(book: Book): Chapter[] {
  return book.chapters
    .filter((chapter) => chapter.discarded_at !== undefined)
    .sort((a, b) => (b.discarded_at ?? "").localeCompare(a.discarded_at ?? ""));
}

function reindexLive(chapters: Chapter[]): Chapter[] {
  let index = 0;
  const nextIndex = new Map<string, number>();
  for (const chapter of [...chapters].filter(isLiveChapter).sort((a, b) => a.sequence_index - b.sequence_index)) {
    nextIndex.set(chapter.id, index);
    index += 1;
  }
  return chapters.map((chapter) => {
    const sequence_index = nextIndex.get(chapter.id);
    if (sequence_index === undefined || chapter.sequence_index === sequence_index) return chapter;
    return { ...chapter, sequence_index };
  });
}

function clearPointersTo(chapters: Chapter[], chapterId: string): Chapter[] {
  return chapters.map((chapter) => {
    const pointsAtIt = chapter.continues_from === chapterId;
    const pinsIt = chapter.context_refs.some((ref) => ref.chapter_id === chapterId);
    if (!pointsAtIt && !pinsIt) return chapter;
    const next: Chapter = { ...chapter };
    if (pointsAtIt) delete next.continues_from;
    if (pinsIt) next.context_refs = next.context_refs.filter((ref) => ref.chapter_id !== chapterId);
    return next;
  });
}

export function addChapter(book: Book): Book {
  const nextIndex = sortedChapters(book).length;
  return touch(book, { chapters: [...book.chapters, createChapter(nextIndex)] });
}

export function updateChapter(
  book: Book,
  chapterId: string,
  patch: Partial<Omit<Chapter, "id" | "sequence_index" | "discarded_at" | "story_time_order">>
): Book {
  return touch(book, {
    chapters: book.chapters.map((chapter) => {
      if (chapter.id !== chapterId) return chapter;
      const next: Chapter = { ...chapter, ...patch };
      for (const key of ["pov", "tense", "viewpoint", "continues_from", "voice", "reader_age"] as const) {
        if (Object.prototype.hasOwnProperty.call(patch, key) && patch[key] === undefined) {
          delete next[key];
        }
      }
      return next;
    })
  });
}

export function discardChapter(book: Book, chapterId: string): Book {
  const live = sortedChapters(book);
  if (live.length <= 1 || !live.some((chapter) => chapter.id === chapterId)) return book;
  const stamped = nowIso();
  const chapters = clearPointersTo(
    book.chapters.map((chapter) => {
      if (chapter.id !== chapterId) return chapter;
      const next: Chapter = { ...chapter, discarded_at: stamped };
      delete next.continues_from;
      return next;
    }),
    chapterId
  );
  return touch(book, { chapters: reindexLive(chapters) });
}

export function restoreChapter(book: Book, chapterId: string): Book {
  const target = book.chapters.find((chapter) => chapter.id === chapterId);
  if (!target || target.discarded_at === undefined) return book;
  const nextIndex = sortedChapters(book).length;
  const chapters = book.chapters.map((chapter) => {
    if (chapter.id !== chapterId) return chapter;
    const next: Chapter = { ...chapter, sequence_index: nextIndex };
    delete next.discarded_at;
    return next;
  });
  return touch(book, { chapters });
}

export function removeChapter(book: Book, chapterId: string): Book {
  const target = book.chapters.find((chapter) => chapter.id === chapterId);
  if (!target) return book;
  if (isLiveChapter(target) && sortedChapters(book).length <= 1) return book;
  const remaining = clearPointersTo(
    book.chapters.filter((chapter) => chapter.id !== chapterId),
    chapterId
  );
  return touch(book, { chapters: reindexLive(remaining) });
}

export function entityRefFromLabel(label: string): string {
  return slugify(label);
}

export function setWritingGoal(book: Book, goal: WritingGoal): Book {
  return touch(book, { goal });
}

export function clearWritingGoal(book: Book): Book {
  const next = { ...book };
  delete next.goal;
  return touch(next, {});
}
