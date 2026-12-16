import React, { useEffect, useMemo, useRef, useState } from "react";
import { CloseIconButton } from "./CloseIconButton";
import { readAiFreeMode, subscribeAiFreeMode } from "./aiFreeMode";
import {
  BIBLE_KIND_ADD_PREDICATES,
  BIBLE_KIND_DEFAULT_PREDICATE,
  BIBLE_KINDS,
  classifyEntity,
  entityMatchesQuery,
  groupBibleEntities,
  groupFacts,
  setEntityKind,
  type BibleEntityGroup,
  type BibleKind
} from "@core/bibleGroups";
import { activeFacts, inheritedFactsFor, seriesCanonConflict, type FactDraft, type FactOrigin, type NarrativeFact } from "@core/NarrativeFact";
import { applyAuthorAddition, applyAuthorDraft, rejectFact } from "@core/ConsistencyGate";
import { chainsWithHistory, factHistoryForEntity, factsAsOfSequence, type FactHistoryChain } from "@core/bibleHistory";
import { mentionsForEntity, type MentionHit } from "@core/bibleMentions";
import { type CorePredicate } from "@core/predicates";
import { normalizeValue, slugify } from "@core/ids";
import {
  CHARACTER_PRONOUNS,
  formatTagList,
  parseTagList,
  profileFor,
  upsertCharacterProfile,
  type CharacterProfile,
  type CharacterProfileInput
} from "@core/characterProfile";
import {
  eventProfileFor,
  participantsAtLocation,
  eventsAtLocation,
  upsertEventProfile,
  type EventProfile,
  type EventProfileInput
} from "@core/eventProfile";
import {
  addEntityPicture,
  MAX_ENTITY_PICTURES,
  picturesFor,
  removeEntityPicture,
  type EntityMedia,
  type EntityPicture
} from "@core/entityMedia";
import { sortedChapters, touch, type Book, type Chapter } from "@core/BookSchema";
import { manuscriptNameHits, renameEntityLabel, replaceNameInManuscript } from "@core/renameEntity";
import { deleteEntity } from "@core/deleteEntity";
import { applyMerge, buildMergeProposal, canMergeEntities, type MergeChoice } from "@core/mergeEntities";
import { storyTimeRankByChapterId } from "@core/timeline";
import {
  entityIsHidden,
  nextPositionOverride,
  setFactHidden,
  setFactPositionOverride,
  toggleHiddenEntity,
  visibleLockedFacts
} from "@core/visibility";
import { addAlias, trackingFor, upsertEntityTracking, type EntityTracking, type EntityTrackingInput } from "@core/entityTracking";
import { count, format, useLocale } from "./i18n";
import { picturesFromFile, EntityImageError } from "./entityImage";
import { downloadJson } from "./downloadJson";
import { useBookStore } from "./useBookStore";
import { useSeriesStore } from "./useSeriesStore";
import { exportSandboxCards, sandboxCardCount, sandboxExportFilename } from "@core/sandboxExport";
import { GuideHelpButton } from "./GuidePanel";
import { privateNoteFor, setPrivateNote } from "@core/entityPrivateNotes";
import { PrivateNotesButton, PrivateNotesEditor, PrivateNotesIcon } from "./EntityPrivateNotes";
import { privateNoteHasContent } from "./privateNoteHtml";

type Overlay =
  | { type: "review" }
  | { type: "entity"; ref: string }
  | { type: "asOfEntity"; ref: string }
  | { type: "new"; kind: BibleKind }
  | { type: "interviewPicker" }
  | { type: "merge" };

function chapterLabel(chapterId: string | undefined, chapters: Chapter[], untitled: string): string {
  const chapter = chapterId ? chapters.find((item) => item.id === chapterId) : undefined;
  if (!chapter) return "—";
  return `${chapter.sequence_index + 1} · ${chapter.title.trim() || untitled}`;
}

export function BiblePanel({
  onInterview,
  openEntitySignal,
  pinned,
  onTogglePinned,
  railClassName,
  onMouseEnter,
  onMouseLeave,
  onResizeHandleDown,
  resizing
}: {
  onInterview?: (entityRef: string, entityLabel: string, kind: BibleKind) => void;
  /** A fresh object each time, so opening the same entity twice in a row still re-opens the card. */
  openEntitySignal?: { ref: string } | null;
  /** Whether this panel stays open always, or auto-hides and reveals on hover — view state the Editor owns alongside the matching left rail. */
  pinned: boolean;
  onTogglePinned: () => void;
  /** Pre-built class list reflecting pinned/collapsed/floating state, computed by the Editor so both rails share one place for that logic. */
  railClassName: string;
  onMouseEnter: () => void;
  onMouseLeave: () => void;
  /** Starts the drag-to-resize gesture; owned by the Editor alongside the matching left rail's resize state. */
  onResizeHandleDown: (event: React.PointerEvent) => void;
  resizing: boolean;
}) {
  const {
    book,
    approve,
    reject,
    keepSeparate,
    addFact,
    reviseFact,
    retractFact,
    patchBook,
    setChapterId,
    setBookSeries,
    seriesFacts,
    seriesMissing,
    mirrorRelationshipFact
  } = useBookStore();
  const { createSeries, promoteBookFact, closeSeries } = useSeriesStore();
  const { messages: m } = useLocale();
  const [aiFree, setAiFree] = useState(readAiFreeMode);
  useEffect(() => subscribeAiFreeMode(setAiFree), []);
  const [noteRef, setNoteRef] = useState<string | null>(null);
  const [kind, setKind] = useState<BibleKind>("characters");
  const [creatingSeries, setCreatingSeries] = useState(false);
  const [query, setQuery] = useState("");
  const [overlay, setOverlay] = useState<Overlay | null>(null);
  const [asOfChapterId, setAsOfChapterId] = useState<string | null>(null);
  const [merging, setMerging] = useState(false);
  const [mergeSelection, setMergeSelection] = useState<Set<string>>(new Set());
  /** Every losing label from the last confirmed merge that still shows up in the manuscript text — offered one combined "replace these too?" prompt, same spirit as the single-name `nameOffer` but for however many names a merge drops at once. */
  const [mergeReplaceOffer, setMergeReplaceOffer] = useState<{ names: { from: string; hits: number }[]; to: string } | null>(null);
  /** A pending fact's "Merge with…" pick landed on a predicate the target already has a different locked value for — same ambiguity the ongoing "Add fact" form already resolves with Keep both/Replace, asked here before the merge actually happens instead of silently picking one. */
  const [mergeFactChoice, setMergeFactChoice] = useState<{
    fact: NarrativeFact;
    targetRef: string;
    targetLabel: string;
    existingValue: string;
  } | null>(null);
  const pendingSeen = useRef(0);

  useEffect(() => {
    if (openEntitySignal) setOverlay({ type: "entity", ref: openEntitySignal.ref });
  }, [openEntitySignal]);

  function toggleMergeSelect(ref: string) {
    if (seriesOnlyRefs.has(ref)) return;
    setMergeSelection((current) => {
      const next = new Set(current);
      if (next.has(ref)) next.delete(ref);
      else next.add(ref);
      return next;
    });
  }

  function exitMergeSelection() {
    setMerging(false);
    setMergeSelection(new Set());
  }

  /** "Merge with…" on a still-pending fact: approves it straight onto an existing card instead of locking it as its own new one first. If the target already has a different locked value for this predicate, that's the same ambiguity the ongoing "Add fact" form resolves with Keep both/Replace — ask here too, rather than silently picking a side. */
  function mergeFactWithExisting(fact: NarrativeFact, targetRef: string, targetLabel: string) {
    const existing = sections
      .flatMap((section) => section.entities)
      .find((entity) => entity.entity_ref === targetRef)
      ?.facts.find((row) => row.predicate === fact.predicate && row.status === "locked");
    if (existing && normalizeValue(existing.value) !== normalizeValue(fact.value)) {
      setMergeFactChoice({ fact, targetRef, targetLabel, existingValue: existing.value });
      return;
    }
    void finalizeMergeFact(fact, targetRef, targetLabel, "replace");
  }

  /**
   * "Create series from this book" (Mats, 2026-10-31: "Kan jag på nåt sätt
   * skapa en serie utifrån boken men de fakta om världen som bör följa
   * med?") - the one-click version of what was otherwise three manual
   * steps: create a series, assign this book to it, then promote every
   * locked fact up to series level one "Send to series" click at a time.
   * Here all of a standalone book's own currently-visible locked facts
   * (same set `formatBibleForPrompt` treats as this book's canon -
   * `visibleLockedFacts` excludes anything hidden from the model) go up
   * in one pass, reusing `promoteBookFact`'s own author-wins merge logic
   * per fact exactly like the single-fact button does. New series starts
   * named after the book; rename it afterward from the Series workspace
   * if "X series" isn't what's wanted.
   */
  async function createSeriesFromBook() {
    if (!book) return;
    if (!window.confirm(format(m.bible.createSeriesFromBookConfirm, { title: book.title }))) return;
    setCreatingSeries(true);
    try {
      const created = await createSeries(book.title);
      await setBookSeries(book.id, created.id);
      let skippedUnconfirmed = 0;
      for (const fact of visibleLockedFacts(book.facts, book.hidden_entities)) {
        if (fact.confidence === "unconfirmed") {
          skippedUnconfirmed += 1;
          continue;
        }
        const chapterTitle = fact.chapter_id ? book.chapters.find((chapter) => chapter.id === fact.chapter_id)?.title : undefined;
        await promoteBookFact(
          { entity_ref: fact.entity_ref, entity_label: fact.entity_label, predicate: fact.predicate, value: fact.value },
          { book_id: book.id, book_title: book.title, ...(chapterTitle ? { chapter_title: chapterTitle } : {}) }
        );
      }
      if (skippedUnconfirmed > 0) window.alert(format(m.bible.seriesSkippedUnconfirmed, { count: String(skippedUnconfirmed) }));
      window.alert(format(m.bible.createSeriesFromBookDone, { title: created.title }));
    } finally {
      // createSeries() above opens the new series in the global Series store
      // (seriesId), same as the Home "new series" form does - fine there,
      // since Home has nothing else to show instead. Here the author never
      // left their book, so leaving that global state set is a trap: the
      // next time they close THIS book (top bar logo, "Manuscripts"), the
      // app has no open book to show and falls back to that still-open
      // series (App.tsx's `book ? Editor : seriesId ? SeriesWorkspace :
      // Home`) instead of Home - and since the series is named after this
      // very book, it looks like "the book" rather than a different screen.
      // Closing it here (promotion is already persisted, nothing pending)
      // leaves the author exactly where they were: in their book.
      closeSeries();
      setCreatingSeries(false);
    }
  }

  /**
   * The relationship-mirror step needs an AI call (`mirrorRelationshipFact`,
   * routed to the Review model in BookStore.tsx), so it has to resolve
   * before `patchBook`'s own `mutate` runs — that callback is synchronous.
   * Reads `book.facts` straight from this render's snapshot rather than
   * `patchBook`'s own `current`, same as any other async-then-commit flow
   * in this codebase; the gap between the two is the same tick the click
   * handler runs in, barring a concurrent edit elsewhere.
   */
  async function finalizeMergeFact(fact: NarrativeFact, targetRef: string, targetLabel: string, mode: "replace" | "add") {
    if (!book) return;
    const draft: FactDraft = { entity_ref: targetRef, entity_label: targetLabel, predicate: fact.predicate, value: fact.value };
    const apply = mode === "add" ? applyAuthorAddition : applyAuthorDraft;
    const withNewFact = apply(book.facts, draft, fact.sequence_index, fact.chapter_id, fact.scene_id);
    const withMirror = await mirrorRelationshipFact(withNewFact, draft, book.entity_kinds);
    await patchBook((current) => {
      const facts = rejectFact(withMirror, fact.id);
      const entity_tracking =
        fact.entity_label && fact.entity_label !== targetLabel
          ? addAlias(current.entity_tracking, targetRef, fact.entity_label)
          : current.entity_tracking;
      return touch(current, { facts, entity_tracking });
    });
    setMergeFactChoice(null);
  }

  /** The series' locked facts this book inherits (not saved in the book; shown read-only, own facts win). */
  const inheritedFacts = useMemo(() => (book ? inheritedFactsFor(book.facts, seriesFacts) : []), [book, seriesFacts]);
  const inheritedIds = useMemo(() => new Set(inheritedFacts.map((fact) => fact.id)), [inheritedFacts]);
  const sections = useMemo(
    () => (book ? groupBibleEntities([...book.facts, ...inheritedFacts], book.entity_kinds) : []),
    [book, inheritedFacts]
  );
  /** Cards that exist only in the series canon for this book: nothing of their own to rename, delete or merge here. */
  const seriesOnlyRefs = useMemo(() => {
    const own = new Set(book ? book.facts.map((fact) => fact.entity_ref) : []);
    return new Set(inheritedFacts.map((fact) => fact.entity_ref).filter((ref) => !own.has(ref)));
  }, [book, inheritedFacts]);
  const liveChapters = useMemo(() => (book ? sortedChapters(book) : []), [book]);
  const asOfChapter = asOfChapterId ? liveChapters.find((item) => item.id === asOfChapterId) : undefined;
  const storyTimeRanks = useMemo(() => (book ? storyTimeRankByChapterId(book) : new Map<string, number>()), [book]);
  const displaySections = useMemo(() => {
    const asOfRank = asOfChapter ? storyTimeRanks.get(asOfChapter.id) : undefined;
    return book && asOfChapter && asOfRank !== undefined
      ? groupFacts(factsAsOfSequence(book.facts, storyTimeRanks, asOfRank), book.entity_kinds)
      : sections;
  }, [book, asOfChapter, storyTimeRanks, sections]);
  const pending = book ? activeFacts(book.facts).filter((fact) => fact.status !== "locked") : [];
  const flagged = pending.some((fact) => fact.status === "flagged" && !fact.is_merge_suggestion);
  const canExportCards = sections.some(
    (section) =>
      (section.kind === "characters" || section.kind === "locations" || section.kind === "objects") &&
      section.entities.length > 0
  );
  const hasAnyEntities = sections.some((section) => section.entities.length > 0);
  const mergeGuard = book ? canMergeEntities(book, [...mergeSelection]) : { ok: false as const, reason: "too-few" as const };

  useEffect(() => {
    if (pending.length > pendingSeen.current) setOverlay({ type: "review" });
    pendingSeen.current = pending.length;
  }, [pending.length]);

  useEffect(() => {
    if (overlay?.type === "review" && pending.length === 0) setOverlay(null);
  }, [overlay, pending.length]);

  const searching = query.trim().length > 0;
  const visibleSections = useMemo(() => {
    const filtered = displaySections
      .map((section) => ({
        ...section,
        entities: section.entities.filter((entity) =>
          entityMatchesQuery(entity, query, profileFor(book?.profiles ?? [], entity.entity_ref))
        )
      }))
      .filter((section) => section.entities.length > 0);
    if (searching) return filtered;
    return filtered.filter((section) => section.kind === kind);
  }, [book?.profiles, kind, query, searching, displaySections]);
  const openSection =
    overlay?.type === "entity" ? sections.find((section) => section.entities.some((entity) => entity.entity_ref === overlay.ref)) : undefined;
  const openEntity = openSection?.entities.find((entity) => overlay?.type === "entity" && entity.entity_ref === overlay.ref);
  const openAsOfEntity =
    overlay?.type === "asOfEntity"
      ? displaySections.flatMap((section) => section.entities).find((entity) => entity.entity_ref === overlay.ref)
      : undefined;

  const characterOptions = useMemo(
    () =>
      (sections.find((section) => section.kind === "characters")?.entities ?? []).map((entity) => ({
        ref: entity.entity_ref,
        label: entity.entity_label
      })),
    [sections]
  );
  const locationOptions = useMemo(
    () =>
      (sections.find((section) => section.kind === "locations")?.entities ?? []).map((entity) => ({
        ref: entity.entity_ref,
        label: entity.entity_label
      })),
    [sections]
  );
  /** Only computed when the open card is a Location — "which events happened here, who was at them", read straight off Event's own where/participants rather than a separately stored list (see eventProfile.ts). */
  const locationDerived = useMemo(() => {
    const empty = { events: [] as { ref: string; label: string }[], people: [] as { ref: string; label: string }[] };
    if (!book || !openEntity || openSection?.kind !== "locations") return empty;
    const eventLabels = new Map(
      (sections.find((section) => section.kind === "events")?.entities ?? []).map((entity) => [
        entity.entity_ref,
        entity.entity_label
      ])
    );
    const charLabels = new Map(characterOptions.map((item) => [item.ref, item.label]));
    return {
      events: eventsAtLocation(book.event_profiles, openEntity.entity_ref).map((ref) => ({
        ref,
        label: eventLabels.get(ref) ?? ref
      })),
      people: participantsAtLocation(book.event_profiles, openEntity.entity_ref).map((ref) => ({
        ref,
        label: charLabels.get(ref) ?? ref
      }))
    };
  }, [book, openEntity, openSection, sections, characterOptions]);

  if (!book) return null;

  return (
    <aside className={railClassName} onMouseEnter={onMouseEnter} onMouseLeave={onMouseLeave}>
      <button
        type="button"
        className="icon-button rail-pin"
        title={pinned ? m.editor.unpinPanel : m.editor.pinPanel}
        aria-label={pinned ? m.editor.unpinPanel : m.editor.pinPanel}
        aria-pressed={pinned}
        onClick={onTogglePinned}
      >
        {pinned ? "📌" : "📍"}
      </button>
      {pinned ? (
        <div
          className={["rail-resize-handle", resizing ? "is-dragging" : ""].filter(Boolean).join(" ")}
          onPointerDown={onResizeHandleDown}
          role="separator"
          aria-orientation="vertical"
          aria-label={m.editor.resizePanel}
        />
      ) : null}
      <div className="rail-head">
        <span className="rail-head-title">
          <h2>{m.bible.title}</h2>
          <GuideHelpButton anchor="story-bible" ariaLabel={format(m.guide.helpFor, { topic: m.bible.title })} />
        </span>
        <div className="bible-head-tools">
          {asOfChapter || !hasAnyEntities || !onInterview ? null : (
            <button
              type="button"
              className="text-button"
              onClick={() => setOverlay({ type: "interviewPicker" })}
              disabled={aiFree}
              title={aiFree ? m.editor.aiFreeModeDisabledHint : undefined}
            >
              {m.bible.interview}
            </button>
          )}
        </div>
      </div>

      <label className="bible-asof">
        <span>{m.bible.asOfLabel}</span>
        <select
          value={asOfChapterId ?? ""}
          onChange={(event) => setAsOfChapterId(event.target.value === "" ? null : event.target.value)}
          aria-label={m.bible.asOfLabel}
        >
          <option value="">{m.bible.asOfNow}</option>
          {liveChapters.map((item) => (
            <option key={item.id} value={item.id}>
              {chapterLabel(item.id, liveChapters, m.editor.untitled)}
            </option>
          ))}
        </select>
      </label>

      <div className="bible-head-tools bible-head-tools-secondary">
        {asOfChapter ? null : pending.length > 0 ? (
          <button
            type="button"
            className={flagged ? "text-button bible-review-btn is-flagged" : "text-button bible-review-btn"}
            onClick={() => setOverlay({ type: "review" })}
          >
            {format(m.bible.reviewCount, { count: pending.length })}
          </button>
        ) : (
          <span className="quiet">
            {inheritedFacts.length > 0
              ? format(m.bible.lockedCountWithSeries, {
                  own: book.facts.filter((fact) => fact.status === "locked" && fact.superseded_by === undefined).length,
                  series: inheritedFacts.length
                })
              : format(m.bible.lockedCount, {
                  count: book.facts.filter((fact) => fact.status === "locked" && fact.superseded_by === undefined).length
                })}
          </span>
        )}
        {asOfChapter ? null : (
          <button
            type="button"
            className="text-button"
            onClick={async () => {
              try {
                const payload = exportSandboxCards(book);
                if (sandboxCardCount(payload) === 0) return;
                await downloadJson(sandboxExportFilename(book), payload);
              } catch {
                window.alert(m.common.fileSaveError);
              }
            }}
            disabled={!canExportCards}
            title={m.bible.exportCardsTitle}
          >
            {m.bible.exportCards}
          </button>
        )}
        {asOfChapter || merging || !hasAnyEntities ? null : (
          <button type="button" className="text-button" onClick={() => setMerging(true)}>
            {m.bible.mergeStart}
          </button>
        )}
        {asOfChapter || book.series_id ? null : (
          <button
            type="button"
            className="text-button"
            disabled={creatingSeries}
            title={m.bible.createSeriesFromBookTitle}
            onClick={() => void createSeriesFromBook()}
          >
            {creatingSeries ? m.bible.creatingSeriesFromBook : m.bible.createSeriesFromBook}
          </button>
        )}
      </div>
      {!asOfChapter && book.series_id && seriesMissing ? (
        <div className="banner home-banner" role="status">
          <p>{m.bible.seriesMissing}</p>
          <button
            type="button"
            className="text-button"
            onClick={() => {
              if (window.confirm(m.bible.seriesMissingConfirm)) void setBookSeries(book.id, undefined);
            }}
          >
            {m.bible.seriesMissingFix}
          </button>
        </div>
      ) : null}
      {merging ? (
        <div className="bible-merge-toolbar" role="status">
          <span className="quiet">{count(mergeSelection.size, m.bible.mergeSelectedCount)}</span>
          <button type="button" className="text-button" onClick={exitMergeSelection}>
            {m.common.cancel}
          </button>
          <button
            type="button"
            className="primary"
            disabled={!mergeGuard.ok}
            title={!mergeGuard.ok && mergeGuard.reason === "kind-mismatch" ? m.bible.mergeKindMismatch : undefined}
            onClick={() => setOverlay({ type: "merge" })}
          >
            {format(m.bible.mergeAction, { count: mergeSelection.size })}
          </button>
        </div>
      ) : null}
      {asOfChapter ? (
        <p className="banner bible-asof-banner" role="status">
          {format(m.bible.asOfBanner, { chapter: chapterLabel(asOfChapter.id, liveChapters, m.editor.untitled) })}
          <button type="button" className="text-button" onClick={() => setAsOfChapterId(null)}>
            {m.bible.asOfBack}
          </button>
        </p>
      ) : null}

      <label className="bible-search">
        <span className="visually-hidden">{m.bible.search}</span>
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={m.bible.searchPlaceholder}
          aria-label={m.bible.search}
        />
      </label>

      <div className="bible-tabs" role="tablist" aria-label={m.bible.shelves}>
        {BIBLE_KINDS.map((item) => {
          const count = displaySections.find((section) => section.kind === item)?.entities.length ?? 0;
          return (
            <button
              key={item}
              type="button"
              role="tab"
              aria-selected={!searching && kind === item}
              className={!searching && kind === item ? "bible-tab is-active" : "bible-tab"}
              onClick={() => {
                setKind(item);
                setQuery("");
              }}
            >
              {m.bible.kinds[item]}
              {count ? <span className="bible-tab-count">{count}</span> : null}
            </button>
          );
        })}
      </div>

      <section className="bible-roster">
        {visibleSections.length === 0 ? (
          <p className="quiet">
            {searching ? m.bible.nothingMatches : m.bible.empty[kind]}
          </p>
        ) : searching ? (
          visibleSections.map((section) => (
            <div key={section.kind} className="bible-kind">
              <h3>{m.bible.kinds[section.kind]}</h3>
              <RosterList
                entities={section.entities}
                thumbs={book.media}
                hiddenEntities={book.hidden_entities}
                notes={book.entity_private_notes}
                {...(section.kind === "characters" && !asOfChapter ? { onOpenNote: setNoteRef } : {})}
                onOpen={(ref) => setOverlay(asOfChapter ? { type: "asOfEntity", ref } : { type: "entity", ref })}
                selecting={merging}
                selectedRefs={mergeSelection}
                onToggleSelect={toggleMergeSelect}
                seriesOnlyRefs={seriesOnlyRefs}
              />
            </div>
          ))
        ) : (
          <RosterList
            entities={visibleSections[0]?.entities ?? []}
            thumbs={book.media}
            hiddenEntities={book.hidden_entities}
            notes={book.entity_private_notes}
            {...(kind === "characters" && !asOfChapter ? { onOpenNote: setNoteRef } : {})}
            onOpen={(ref) => setOverlay(asOfChapter ? { type: "asOfEntity", ref } : { type: "entity", ref })}
            selecting={merging}
            selectedRefs={mergeSelection}
            onToggleSelect={toggleMergeSelect}
            seriesOnlyRefs={seriesOnlyRefs}
          />
        )}
      </section>

      {noteRef ? <PrivateNotesEditor
        key={`${book.id}:${noteRef}`}
        entityLabel={sections.flatMap((section) => section.entities).find((entity) => entity.entity_ref === noteRef)?.entity_label ?? noteRef}
        html={privateNoteFor(book.entity_private_notes, noteRef)}
        onChange={(html) => patchBook((current) => {
          if (current.id !== book.id) throw new Error("Manuscript changed");
          return touch(current, { entity_private_notes: setPrivateNote(current.entity_private_notes, noteRef, html) });
        }, true)}
        onClose={() => setNoteRef(null)}
      /> : null}

      {asOfChapter ? null : (
        <button type="button" className="bible-new" onClick={() => setOverlay({ type: "new", kind })}>
          {m.bible.newLabel[kind]}
        </button>
      )}

      {overlay?.type === "review" ? (
        <ReviewOverlay
          pending={pending}
          sections={sections}
          against={(id) => book.facts.find((row) => row.id === id)}
          onLock={(id, value) => void approve(id, value)}
          onReject={(id) => void reject(id)}
          onKeepSeparate={(id, value) => void keepSeparate(id, value)}
          onMergeWith={mergeFactWithExisting}
          onClose={() => setOverlay(null)}
        />
      ) : null}

      {mergeFactChoice ? (
        <div
          className="edit-overlay merge-fact-choice-overlay"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setMergeFactChoice(null);
          }}
        >
          <div className="edit-card" role="dialog" aria-modal="true" aria-labelledby="merge-fact-choice-title">
            <h2 id="merge-fact-choice-title">{m.bible.addChoiceTitle}</h2>
            <p className="quiet">
              {format(m.bible.addChoiceBody, {
                predicate: m.bible.predicates[mergeFactChoice.fact.predicate],
                existing: mergeFactChoice.existingValue
              })}
            </p>
            <div className="edit-actions">
              <button type="button" className="text-button" onClick={() => setMergeFactChoice(null)}>
                {m.common.cancel}
              </button>
              <button
                type="button"
                className="text-button"
                onClick={() =>
                  void finalizeMergeFact(mergeFactChoice.fact, mergeFactChoice.targetRef, mergeFactChoice.targetLabel, "add")
                }
              >
                {m.bible.addChoiceKeepBoth}
              </button>
              <button
                type="button"
                className="primary"
                onClick={() =>
                  void finalizeMergeFact(mergeFactChoice.fact, mergeFactChoice.targetRef, mergeFactChoice.targetLabel, "replace")
                }
              >
                {m.bible.addChoiceReplace}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {overlay?.type === "entity" && openEntity && openSection ? (
        <EntityOverlay
          key={openEntity.entity_ref}
          entity={openEntity}
          privateNote={privateNoteFor(book.entity_private_notes, openEntity.entity_ref)}
          onPrivateNote={(html) => patchBook((current) => {
            if (current.id !== book.id) throw new Error("Manuscript changed");
            return touch(current, { entity_private_notes: setPrivateNote(current.entity_private_notes, openEntity.entity_ref, html) });
          }, true)}
          kind={openSection.kind}
          hidden={entityIsHidden(book.hidden_entities, openEntity.entity_ref)}
          profile={profileFor(book.profiles, openEntity.entity_ref)}
          pictures={picturesFor(book.media, openEntity.entity_ref)}
          history={chainsWithHistory(factHistoryForEntity(book.facts, openEntity.entity_ref))}
          mentions={mentionsForEntity(book, openEntity.entity_ref, openEntity.entity_label)}
          chapters={book.chapters}
          seriesFacts={seriesFacts}
          inheritedIds={inheritedIds}
          seriesOnly={seriesOnlyRefs.has(openEntity.entity_ref)}
          onJumpToChapter={(chapterId) => {
            setChapterId(chapterId);
            setOverlay(null);
          }}
          onAdd={(predicate, value, mode) =>
            void addFact({ label: openEntity.entity_label, predicate, value, ...(mode ? { mode } : {}) })
          }
          onSave={(id, value) => void reviseFact(id, value)}
          onRetract={(id) => void retractFact(id)}
          {...(book.series_id
            ? {
                onPromote: (id: string) => {
                  const fact = openEntity.facts.find((row) => row.id === id);
                  if (!fact) return;
                  if (fact.confidence === "unconfirmed") {
                    const claimant = fact.claimed_by_label ?? fact.claimed_by_ref;
                    const message = claimant
                      ? format(m.bible.promoteUnconfirmedConfirmClaimedBy, { value: fact.value, name: claimant })
                      : format(m.bible.promoteUnconfirmedConfirm, { value: fact.value });
                    if (!window.confirm(message)) return;
                  }
                  const chapterTitle = fact.chapter_id ? book.chapters.find((chapter) => chapter.id === fact.chapter_id)?.title : undefined;
                  void promoteBookFact(
                    { entity_ref: fact.entity_ref, entity_label: fact.entity_label, predicate: fact.predicate, value: fact.value },
                    { book_id: book.id, book_title: book.title, ...(chapterTitle ? { chapter_title: chapterTitle } : {}) }
                  );
                }
              }
            : {})}
          onToggleHidden={() =>
            void patchBook((current) =>
              touch(current, { hidden_entities: toggleHiddenEntity(current.hidden_entities, openEntity.entity_ref) })
            )
          }
          onToggleFactHidden={(id, hidden) =>
            void patchBook((current) => touch(current, { facts: setFactHidden(current.facts, id, hidden) }))
          }
          onCycleFactPositionOverride={(id, current) =>
            void patchBook((book) =>
              touch(book, { facts: setFactPositionOverride(book.facts, id, nextPositionOverride(current)) })
            )
          }
          onKind={(kind) =>
            void patchBook((current) =>
              touch(current, {
                entity_kinds: setEntityKind(
                  current.entity_kinds,
                  openEntity.entity_ref,
                  kind,
                  classifyEntity(openEntity.facts)
                )
              })
            )
          }
          onProfile={(next) =>
            void patchBook((current) =>
              touch(current, { profiles: upsertCharacterProfile(current.profiles, { ...next, entity_ref: openEntity.entity_ref }) })
            )
          }
          tracking={trackingFor(book.entity_tracking, openEntity.entity_ref)}
          onTracking={(next) =>
            void patchBook((current) =>
              touch(current, {
                entity_tracking: upsertEntityTracking(current.entity_tracking, { ...next, entity_ref: openEntity.entity_ref })
              })
            )
          }
          eventProfile={eventProfileFor(book.event_profiles, openEntity.entity_ref)}
          onEventProfile={(next) =>
            void patchBook((current) =>
              touch(current, {
                event_profiles: upsertEventProfile(current.event_profiles, { ...next, entity_ref: openEntity.entity_ref })
              })
            )
          }
          locationOptions={locationOptions}
          characterOptions={characterOptions}
          locationDerived={locationDerived}
          onAddPicture={async (file) => {
            const picture = await picturesFromFile(file);
            await patchBook((current) => touch(current, { media: addEntityPicture(current.media, openEntity.entity_ref, picture) }));
          }}
          onRemovePicture={(index) =>
            void patchBook((current) => touch(current, { media: removeEntityPicture(current.media, openEntity.entity_ref, index) }))
          }
          onCommitName={(next) => {
            const from = openEntity.entity_label;
            const to = next.trim();
            if (!to || to === from) return null;
            const hits = manuscriptNameHits(book, from);
            void patchBook((current) =>
              touch(current, { facts: renameEntityLabel(current.facts, openEntity.entity_ref, to) })
            );
            return hits > 0 ? { from, to, hits } : null;
          }}
          onReplaceTexts={(from, to) => {
            void patchBook((current) => replaceNameInManuscript(current, from, to));
          }}
          {...(onInterview
            ? { onInterview: () => onInterview(openEntity.entity_ref, openEntity.entity_label, openSection.kind) }
            : {})}
          onDelete={() => {
            if (!window.confirm(format(m.bible.deleteConfirm, { name: openEntity.entity_label }))) return;
            void patchBook((current) => deleteEntity(current, openEntity.entity_ref));
            setOverlay(null);
          }}
          onClose={() => setOverlay(null)}
        />
      ) : null}

      {overlay?.type === "asOfEntity" && openAsOfEntity && asOfChapter ? (
        <AsOfEntityOverlay
          entity={openAsOfEntity}
          chapterLabel={chapterLabel(asOfChapter.id, liveChapters, m.editor.untitled)}
          onClose={() => setOverlay(null)}
        />
      ) : null}

      {overlay?.type === "new" ? (
        <NewEntityOverlay
          kind={overlay.kind}
          onCreate={async (label, predicate, value, aliases) => {
            await addFact({ label, predicate, value });
            if (aliases.length > 0) {
              await patchBook((current) =>
                touch(current, {
                  entity_tracking: upsertEntityTracking(current.entity_tracking, { entity_ref: slugify(label), aliases })
                })
              );
            }
            setOverlay({ type: "entity", ref: slugify(label) });
          }}
          onClose={() => setOverlay(null)}
        />
      ) : null}

      {overlay?.type === "interviewPicker" && onInterview ? (
        <div
          className="edit-overlay"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setOverlay(null);
          }}
        >
          <div className="edit-card bible-card" role="dialog" aria-modal="true" aria-labelledby="interview-picker-title">
            <div className="bible-card-head">
              <h2 id="interview-picker-title">{m.bible.interviewPickerTitle}</h2>
              <div className="bible-card-head-actions">
                <CloseIconButton onClick={() => setOverlay(null)} label={m.bible.close} />
              </div>
            </div>
            <p className="quiet">{m.bible.interviewPickerLede}</p>
            {sections
              .filter((section) => section.entities.length > 0)
              .map((section) => (
                <div key={section.kind} className="bible-kind">
                  <h3>{m.bible.kinds[section.kind]}</h3>
                  <RosterList
                    entities={section.entities}
                    thumbs={book.media}
                    hiddenEntities={book.hidden_entities}
                    onOpen={(ref) => {
                      const entity = section.entities.find((item) => item.entity_ref === ref);
                      if (!entity) return;
                      onInterview(entity.entity_ref, entity.entity_label, section.kind);
                      setOverlay(null);
                    }}
                  />
                </div>
              ))}
          </div>
        </div>
      ) : null}

      {overlay?.type === "merge" ? (
        <MergeEntitiesCard
          book={book}
          refs={[...mergeSelection]}
          sections={sections}
          onConfirm={({ winnerRef, finalLabel, choices }) => {
            const refs = [...mergeSelection];
            const label = finalLabel.trim();
            const losingLabels = refs
              .filter((ref) => ref !== winnerRef)
              .map((ref) => sections.flatMap((section) => section.entities).find((entity) => entity.entity_ref === ref)?.entity_label)
              .filter((candidate): candidate is string => Boolean(candidate) && candidate !== label);
            void patchBook((current) => applyMerge(current, { refs, winnerRef, finalLabel: label, choices }));
            setOverlay(null);
            exitMergeSelection();
            const withHits = [...new Set(losingLabels)]
              .map((from) => ({ from, hits: manuscriptNameHits(book, from) }))
              .filter((item) => item.hits > 0);
            if (withHits.length > 0) setMergeReplaceOffer({ names: withHits, to: label });
          }}
          onClose={() => setOverlay(null)}
        />
      ) : null}

      {mergeReplaceOffer ? (
        <MergeReplaceNamesCard
          offer={mergeReplaceOffer}
          onApply={(selectedNames) => {
            void patchBook((current) => {
              let next = current;
              for (const from of selectedNames) next = replaceNameInManuscript(next, from, mergeReplaceOffer.to);
              return next;
            });
            setMergeReplaceOffer(null);
          }}
          onClose={() => setMergeReplaceOffer(null)}
        />
      ) : null}
    </aside>
  );
}

function RosterList({
  entities,
  thumbs,
  hiddenEntities,
  notes = [],
  onOpenNote,
  onOpen,
  selecting = false,
  selectedRefs,
  onToggleSelect,
  seriesOnlyRefs
}: {
  entities: BibleEntityGroup[];
  thumbs: EntityMedia[];
  hiddenEntities: string[];
  notes?: Book["entity_private_notes"];
  onOpenNote?: (ref: string) => void;
  onOpen: (ref: string) => void;
  /** Merge-selection mode: clicking a card toggles it instead of opening it. Omitted (default false) everywhere but the main roster. */
  selecting?: boolean;
  selectedRefs?: Set<string>;
  onToggleSelect?: (ref: string) => void;
  /** Cards that come only from the series canon: marked, and not selectable for a merge. */
  seriesOnlyRefs?: Set<string>;
}) {
  const { messages: m } = useLocale();
  return (
    <ul className="bible-names">
      {entities.map((entity) => {
        const thumb = picturesFor(thumbs, entity.entity_ref)[0]?.thumbDataUrl;
        const hidden = entityIsHidden(hiddenEntities, entity.entity_ref);
        const checked = selecting && (selectedRefs?.has(entity.entity_ref) ?? false);
        const fromSeries = seriesOnlyRefs?.has(entity.entity_ref) === true;
        return (
          <li key={entity.entity_ref} className="bible-name-row">
            <button
              type="button"
              className={[thumb ? "bible-name has-thumb" : "bible-name", hidden ? "is-hidden-from-model" : ""]
                .filter(Boolean)
                .join(" ")}
              aria-pressed={selecting ? checked : undefined}
              disabled={selecting && fromSeries}
              onClick={() => (selecting ? onToggleSelect?.(entity.entity_ref) : onOpen(entity.entity_ref))}
            >
              {selecting ? (
                <input type="checkbox" className="bible-name-check" checked={checked} readOnly tabIndex={-1} />
              ) : null}
              {thumb ? <img className="bible-name-thumb" src={thumb} alt="" /> : null}
              <span>{entity.entity_label}</span>
              {hidden ? <span className="bible-hidden-mark">{m.bible.hidden}</span> : null}
              {fromSeries ? <span className="bible-series-mark">{m.bible.fromSeries}</span> : null}
            </button>
            {!selecting && onOpenNote && privateNoteHasContent(privateNoteFor(notes, entity.entity_ref)) ? (
              <button type="button" className="text-button bible-note-indicator"
                title={m.privateNotes.hasNote} aria-label={entity.entity_label + ": " + m.privateNotes.hasNote}
                aria-haspopup="dialog" onClick={() => onOpenNote(entity.entity_ref)}>
                <PrivateNotesIcon />
              </button>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}

function MergeEntitiesCard({
  book,
  refs,
  sections,
  onConfirm,
  onClose
}: {
  book: Book;
  refs: string[];
  sections: { kind: BibleKind; label: string; entities: BibleEntityGroup[] }[];
  onConfirm: (params: { winnerRef: string; finalLabel: string; choices: MergeChoice[] }) => void;
  onClose: () => void;
}) {
  const { messages: m } = useLocale();
  const entities = useMemo(() => {
    const all = sections.flatMap((section) => section.entities);
    return refs.map((ref) => ({ ref, label: all.find((entity) => entity.entity_ref === ref)?.entity_label ?? ref }));
  }, [refs, sections]);
  const [finalLabel, setFinalLabel] = useState(entities[0]?.label ?? "");
  const [customLabel, setCustomLabel] = useState(false);
  const proposal = useMemo(() => buildMergeProposal(book, refs), [book, refs]);
  const [kept, setKept] = useState<Record<string, Set<string>>>(() =>
    Object.fromEntries(proposal.map((group) => [group.predicate, new Set(group.options.map((option) => option.value))]))
  );

  function toggleOption(predicate: CorePredicate, value: string) {
    setKept((current) => {
      const next = new Set(current[predicate] ?? []);
      if (next.has(value)) {
        if (next.size <= 1) return current; // at least one value must survive per predicate
        next.delete(value);
      } else {
        next.add(value);
      }
      return { ...current, [predicate]: next };
    });
  }

  const label = finalLabel.trim();

  return (
    <div
      className="edit-overlay"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="edit-card bible-merge-card" role="dialog" aria-modal="true" aria-labelledby="merge-title">
        <h2 id="merge-title">{format(m.bible.mergeTitle, { count: refs.length })}</h2>
        <p className="quiet">{m.bible.mergeLede}</p>

        <fieldset className="proofread-setup-scope">
          <legend className="chapter-craft-label">{m.bible.mergeLabelLegend}</legend>
          {entities.map((entity) => (
            <label key={entity.ref} className="proofread-setup-scope-option">
              <input
                type="radio"
                name="merge-label"
                checked={!customLabel && finalLabel === entity.label}
                onChange={() => {
                  setCustomLabel(false);
                  setFinalLabel(entity.label);
                }}
              />
              {entity.label}
            </label>
          ))}
          <label className="proofread-setup-scope-option">
            <input type="radio" name="merge-label" checked={customLabel} onChange={() => setCustomLabel(true)} />
            {m.bible.mergeLabelCustom}
          </label>
          {customLabel ? (
            <input
              type="text"
              value={finalLabel}
              onChange={(event) => setFinalLabel(event.target.value)}
              aria-label={m.bible.mergeLabelCustom}
              autoFocus
            />
          ) : null}
        </fieldset>

        {proposal.length > 0 ? (
          <div className="bible-merge-conflicts">
            <p className="chapter-craft-label">{m.bible.mergeConflictsLabel}</p>
            {proposal.map((group) => (
              <fieldset key={group.predicate} className="proofread-setup-scope">
                <legend className="chapter-craft-label">{m.bible.predicates[group.predicate]}</legend>
                {group.options.map((option) => {
                  const checked = kept[group.predicate]?.has(option.value) ?? true;
                  return (
                    <label key={option.value} className="proofread-setup-stage">
                      <input type="checkbox" checked={checked} onChange={() => toggleOption(group.predicate, option.value)} />
                      {option.value}
                    </label>
                  );
                })}
              </fieldset>
            ))}
          </div>
        ) : null}

        <div className="edit-actions">
          <button type="button" className="text-button" onClick={onClose}>
            {m.common.cancel}
          </button>
          <button
            type="button"
            className="primary"
            disabled={!label}
            onClick={() =>
              onConfirm({
                winnerRef: refs[0]!,
                finalLabel: label,
                choices: proposal.map((group) => ({
                  predicate: group.predicate,
                  keptValues: [...(kept[group.predicate] ?? [])]
                }))
              })
            }
          >
            {m.bible.mergeConfirm}
          </button>
        </div>
      </div>
    </div>
  );
}

function MergeReplaceNamesCard({
  offer,
  onApply,
  onClose
}: {
  offer: { names: { from: string; hits: number }[]; to: string };
  onApply: (selectedNames: string[]) => void;
  onClose: () => void;
}) {
  const { messages: m } = useLocale();
  const [checked, setChecked] = useState<Set<string>>(() => new Set(offer.names.map((item) => item.from)));

  function toggle(from: string) {
    setChecked((current) => {
      const next = new Set(current);
      if (next.has(from)) next.delete(from);
      else next.add(from);
      return next;
    });
  }

  return (
    <div
      className="edit-overlay"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="edit-card" role="dialog" aria-modal="true" aria-labelledby="merge-replace-title">
        <h2 id="merge-replace-title">{m.bible.mergeReplaceTitle}</h2>
        <p className="quiet">{format(m.bible.mergeReplaceBody, { to: offer.to })}</p>
        <fieldset className="proofread-setup-scope">
          {offer.names.map((item) => (
            <label key={item.from} className="proofread-setup-stage">
              <input type="checkbox" checked={checked.has(item.from)} onChange={() => toggle(item.from)} />
              {format(m.bible.mergeReplaceRow, { from: item.from, places: count(item.hits, m.bible.places) })}
            </label>
          ))}
        </fieldset>
        <div className="edit-actions">
          <button type="button" className="text-button" onClick={onClose}>
            {m.bible.keepTexts}
          </button>
          <button type="button" className="primary" onClick={() => onApply([...checked])}>
            {m.bible.replace}
          </button>
        </div>
      </div>
    </div>
  );
}

export function OverlayCard({
  titleId,
  title,
  onClose,
  onEscape,
  onRename,
  actions,
  className,
  children
}: {
  titleId: string;
  title: string;
  onClose: () => void;
  onEscape?: () => void;
  onRename?: (next: string) => void;
  actions?: React.ReactNode;
  className?: string | undefined;
  children: React.ReactNode;
}) {
  const [draft, setDraft] = useState(title);
  const dismiss = onEscape ?? onClose;
  const { messages: m } = useLocale();

  useEffect(() => {
    setDraft(title);
  }, [title]);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      const tag = (event.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      dismiss();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [dismiss]);

  function commitName() {
    if (!onRename) return;
    const next = draft.trim();
    if (!next) {
      setDraft(title);
      return;
    }
    if (next !== title) onRename(next);
  }

  return (
    <div
      className="edit-overlay"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        className={["edit-card bible-card", className].filter(Boolean).join(" ")}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
      >
        <div className="bible-card-head">
          {onRename ? (
            <input
              id={titleId}
              className="bible-card-title"
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              onBlur={commitName}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  (event.target as HTMLInputElement).blur();
                }
                if (event.key === "Escape") {
                  event.preventDefault();
                  setDraft(title);
                  (event.target as HTMLInputElement).blur();
                }
              }}
              aria-label={m.bible.name}
            />
          ) : (
            <h2 id={titleId}>{title}</h2>
          )}
          <div className="bible-card-head-actions">
            {actions}
            <CloseIconButton onClick={onClose} label={m.bible.close} />
          </div>
        </div>
        {children}
      </div>
    </div>
  );
}

function AsOfEntityOverlay({
  entity,
  chapterLabel: label,
  onClose
}: {
  entity: BibleEntityGroup;
  chapterLabel: string;
  onClose: () => void;
}) {
  const { messages: m } = useLocale();
  return (
    <OverlayCard titleId={`asof-entity-${entity.entity_ref}`} title={entity.entity_label} onClose={onClose}>
      <p className="quiet">{format(m.bible.asOfEntityLede, { chapter: label })}</p>
      <ul className="bible-card-facts">
        {entity.facts.map((row) => (
          <li key={row.id} className="bible-asof-fact">
            <span className="bible-history-predicate">{m.bible.predicates[row.predicate]}</span>
            <span className="bible-history-value">{row.value}</span>
          </li>
        ))}
      </ul>
    </OverlayCard>
  );
}

function ReviewOverlay({
  pending,
  sections,
  against,
  onLock,
  onReject,
  onKeepSeparate,
  onMergeWith,
  onClose
}: {
  pending: NarrativeFact[];
  /** For the "Merge with…" picker — same-kind existing cards to offer instead of locking this as its own new one. */
  sections: { kind: BibleKind; label: string; entities: BibleEntityGroup[] }[];
  against: (id: string) => { value: string } | undefined;
  onLock: (id: string, value: string) => void;
  onReject: (id: string) => void;
  onKeepSeparate: (id: string, value: string) => void;
  onMergeWith: (fact: NarrativeFact, targetRef: string, targetLabel: string) => void;
  onClose: () => void;
}) {
  const { messages: m } = useLocale();
  return (
    <OverlayCard titleId="bible-review-title" title={m.bible.review} onClose={onClose} className="bible-review-card">
      <div className="bible-review-scroll">
        <p className="quiet">{m.bible.reviewBody}</p>
        <ul className="bible-review-list">
          {pending.map((fact) => {
            const conflict = fact.conflict_with ? against(fact.conflict_with) : undefined;
            const kind = classifyEntity([fact]);
            const mergeOptions = (sections.find((section) => section.kind === kind)?.entities ?? []).filter(
              (entity) => entity.entity_ref !== fact.entity_ref
            );
            return (
              <PendingFact
                key={fact.id}
                fact={fact}
                {...(conflict ? { against: conflict } : {})}
                mergeOptions={mergeOptions}
                onLock={(value) => onLock(fact.id, value)}
                onReject={() => onReject(fact.id)}
                onKeepSeparate={(value) => onKeepSeparate(fact.id, value)}
                onMergeWith={(targetRef, targetLabel) => onMergeWith(fact, targetRef, targetLabel)}
              />
            );
          })}
        </ul>
      </div>
    </OverlayCard>
  );
}

function EntityOverlay({
  entity,
  privateNote,
  onPrivateNote,
  kind,
  hidden,
  profile,
  pictures,
  history,
  mentions,
  chapters,
  seriesFacts,
  inheritedIds,
  seriesOnly,
  onJumpToChapter,
  onAdd,
  onSave,
  onRetract,
  onToggleHidden,
  onToggleFactHidden,
  onCycleFactPositionOverride,
  onKind,
  onProfile,
  tracking,
  onTracking,
  eventProfile,
  onEventProfile,
  locationOptions,
  characterOptions,
  locationDerived,
  onAddPicture,
  onRemovePicture,
  onCommitName,
  onReplaceTexts,
  onInterview,
  onDelete,
  onClose,
  onPromote
}: {
  entity: BibleEntityGroup;
  privateNote: string;
  onPrivateNote: (html: string) => Promise<void>;
  kind: BibleKind;
  hidden: boolean;
  profile: CharacterProfile;
  pictures: EntityPicture[];
  history: FactHistoryChain[];
  mentions: MentionHit[];
  chapters: Chapter[];
  /** This book's series' own locked facts, if it belongs to one — empty for a standalone book. For warning when a new value would diverge from series canon, same data `withInheritedFacts` merges for prompts. */
  seriesFacts: NarrativeFact[];
  /** Ids of the facts this card shows that come from the series canon (read-only here). */
  inheritedIds: Set<string>;
  /** The whole card comes from the series: nothing of its own to delete, and its name is changed in the series. */
  seriesOnly: boolean;
  onJumpToChapter: (chapterId: string) => void;
  onAdd: (predicate: CorePredicate, value: string, mode?: "replace" | "add") => void;
  onSave: (factId: string, value: string) => void;
  onRetract: (factId: string) => void;
  onToggleHidden: () => void;
  onToggleFactHidden: (factId: string, hidden: boolean) => void;
  onCycleFactPositionOverride: (factId: string, current: "include" | "exclude" | undefined) => void;
  onKind: (kind: BibleKind) => void;
  onProfile: (next: CharacterProfileInput) => void;
  tracking: EntityTracking;
  onTracking: (next: EntityTrackingInput) => void;
  eventProfile: EventProfile;
  onEventProfile: (next: EventProfileInput) => void;
  locationOptions: { ref: string; label: string }[];
  characterOptions: { ref: string; label: string }[];
  locationDerived: { events: { ref: string; label: string }[]; people: { ref: string; label: string }[] };
  onAddPicture: (file: File) => Promise<void>;
  onRemovePicture: (index: number) => void;
  onCommitName: (next: string) => { from: string; to: string; hits: number } | null;
  onReplaceTexts: (from: string, to: string) => void;
  onInterview?: () => void;
  onDelete: () => void;
  onClose: () => void;
  /** Only passed when this book belongs to a Series — "Send to series" on a locked fact. */
  onPromote?: (factId: string) => void;
}) {
  const allowedPredicates = BIBLE_KIND_ADD_PREDICATES[kind];
  const [notesOpen, setNotesOpen] = useState(false);
  const notesButtonRef = useRef<HTMLButtonElement>(null);
  function closeNotes() {
    setNotesOpen(false);
    notesButtonRef.current?.focus();
  }
  const [predicateChoice, setPredicate] = useState<CorePredicate>(allowedPredicates[0]!);
  const predicate = allowedPredicates.includes(predicateChoice) ? predicateChoice : allowedPredicates[0]!;
  const [value, setValue] = useState("");
  const updateValueRef = useRef<HTMLTextAreaElement>(null);

  function requestUpdate(targetPredicate: CorePredicate) {
    setPredicate(targetPredicate);
    setValue("");
    requestAnimationFrame(() => {
      updateValueRef.current?.focus();
      updateValueRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    });
  }
  const [imageError, setImageError] = useState<string | null>(null);
  const [imageBusy, setImageBusy] = useState(false);
  const [nameOffer, setNameOffer] = useState<{ from: string; to: string; hits: number } | null>(null);
  const [addChoice, setAddChoice] = useState<{ predicate: CorePredicate; value: string; existingValue: string } | null>(null);
  /** A new value for this predicate would diverge from what the series already says — confirm before locking it in this book. `factId` set only when revising an already-locked row (the "edit" path); absent for a brand-new add. */
  const [seriesConflict, setSeriesConflict] = useState<{
    predicate: CorePredicate;
    value: string;
    seriesValue: string;
    factId?: string;
  } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const { messages: m } = useLocale();
  const [aiFree, setAiFree] = useState(readAiFreeMode);
  useEffect(() => subscribeAiFreeMode(setAiFree), []);

  return (
    <>
    <OverlayCard
      titleId="bible-entity-title"
      title={entity.entity_label}
      onClose={() => {
        setNameOffer(null);
        onClose();
      }}
      onEscape={() => {
        if (notesOpen) return;
        else if (nameOffer) setNameOffer(null);
        else onClose();
      }}
      onRename={(next) => {
        const offer = onCommitName(next);
        if (offer) setNameOffer(offer);
      }}
      className={kind === "characters" ? "is-character" : undefined}
      actions={
        <>
          <PrivateNotesButton buttonRef={notesButtonRef} hasNote={Boolean(privateNote)} open={notesOpen} onClick={() => setNotesOpen((open) => !open)} />
          {onInterview ? (
            <button
              type="button"
              className="text-button"
              onClick={onInterview}
              disabled={aiFree}
              title={aiFree ? m.editor.aiFreeModeDisabledHint : undefined}
            >
              {m.bible.interview}
            </button>
          ) : null}
          <button
            type="button"
            className={hidden ? "text-button bible-vis is-hidden" : "text-button bible-vis"}
            aria-pressed={hidden}
            onClick={onToggleHidden}
          >
            {hidden ? m.bible.showToDraft : m.bible.hideFromDraft}
          </button>
          {seriesOnly ? null : (
            <button type="button" className="text-button danger" onClick={onDelete}>
              {m.bible.deleteEntity}
            </button>
          )}
        </>
      }
    >
      {notesOpen ? <PrivateNotesEditor entityLabel={entity.entity_label} html={privateNote} onChange={onPrivateNote} onClose={closeNotes} /> : null}
      {hidden ? <p className="quiet bible-hidden-note">{m.bible.hiddenNote}</p> : null}
      {seriesOnly || entity.facts.some((row) => inheritedIds.has(row.id)) ? <p className="quiet bible-series-note">{m.bible.fromSeriesNote}</p> : null}
      <label className="bible-field bible-field-row bible-kind-field">
        <span className="bible-field-label">{m.bible.thisIsA}</span>
        <select value={kind} onChange={(event) => onKind(event.target.value as BibleKind)} aria-label={m.bible.thisIsA}>
          {BIBLE_KINDS.map((item) => (
            <option key={item} value={item}>
              {m.bible.singular[item]}
            </option>
          ))}
        </select>
      </label>
      <section className="bible-pictures">
        <div className="bible-pictures-head">
          <h3 className="bible-field-label">
            {m.bible.pictures} <span className="bible-field-aside">{m.bible.picturesAside}</span>
          </h3>
        </div>
        <ul className="bible-picture-list">
          {pictures.map((picture, index) => (
            <li key={`${picture.thumbDataUrl.slice(0, 48)}-${index}`}>
              <img src={picture.thumbDataUrl} alt="" />
              <button
                type="button"
                className="bible-picture-remove"
                aria-label={format(m.bible.removePicture, { n: index + 1 })}
                onClick={() => onRemovePicture(index)}
              >
                ×
              </button>
            </li>
          ))}
          {pictures.length < MAX_ENTITY_PICTURES ? (
            <li>
              <button
                type="button"
                className="bible-picture-add"
                aria-label={imageBusy ? m.bible.addingImage : m.bible.addImage}
                disabled={imageBusy}
                onClick={() => fileRef.current?.click()}
              >
                {imageBusy ? "…" : "+"}
              </button>
            </li>
          ) : null}
        </ul>
        <input
          ref={fileRef}
          className="visually-hidden"
          type="file"
          accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (!file) return;
            setImageError(null);
            setImageBusy(true);
            void onAddPicture(file)
              .catch((err) => {
                setImageError(
                  err instanceof EntityImageError
                    ? err.code === "choose"
                      ? m.errors.imageChoose
                      : m.errors.imageRead
                    : m.errors.imageAdd
                );
              })
              .finally(() => setImageBusy(false));
          }}
        />
        {imageError ? <p className="conflict-note">{imageError}</p> : null}
      </section>
      {kind === "characters" ? <CharacterFields profile={profile} onChange={onProfile} /> : null}
      {kind === "events" ? (
        <EventFields
          profile={eventProfile}
          locationOptions={locationOptions}
          characterOptions={characterOptions}
          onChange={onEventProfile}
        />
      ) : null}
      {kind === "locations" ? <LocationDerived events={locationDerived.events} people={locationDerived.people} /> : null}
      <ul className="bible-card-facts">
        {entity.facts.map((row) => (
          <LockedFact
            key={row.id}
            fact={row}
            fromSeries={inheritedIds.has(row.id)}
            onSave={(next) => {
              const seriesValue = seriesCanonConflict(entity.entity_ref, row.predicate, next, seriesFacts);
              if (seriesValue) {
                setSeriesConflict({ predicate: row.predicate, value: next, seriesValue, factId: row.id });
                return;
              }
              onSave(row.id, next);
            }}
            onRetract={() => onRetract(row.id)}
            onToggleHidden={() => onToggleFactHidden(row.id, row.hidden_from_ai !== true)}
            onCyclePositionOverride={() => onCycleFactPositionOverride(row.id, row.position_override)}
            {...(allowedPredicates.includes(row.predicate) ? { onRequestUpdate: () => requestUpdate(row.predicate) } : {})}
            {...(onPromote ? { onPromote: () => onPromote(row.id) } : {})}
          />
        ))}
      </ul>
      {history.length > 0 ? (
        <section className="bible-history">
          <h3 className="bible-field-label">
            {m.bible.history} <span className="bible-field-aside">{m.bible.historyAside}</span>
          </h3>
          <ul className="bible-history-list">
            {history.map((chain) => (
              <li key={`${chain.predicate}-${chain.entries[0]!.id}`} className="bible-history-chain">
                <span className="bible-history-predicate">{m.bible.predicates[chain.predicate]}</span>
                <ol>
                  {chain.entries.map((fact, index) => (
                    <li key={fact.id}>
                      <span className="bible-history-chapter">{chapterLabel(fact.chapter_id, chapters, m.editor.untitled)}</span>
                      <span className="bible-history-value">{fact.value}</span>
                      {index === chain.entries.length - 1 ? (
                        <span className="bible-history-current">{m.bible.historyCurrent}</span>
                      ) : null}
                    </li>
                  ))}
                </ol>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      <TrackingFields tracking={tracking} onChange={onTracking} />
      {mentions.length > 0 ? (
        <section className="bible-mentions">
          <h3 className="bible-field-label">
            {m.bible.mentions} <span className="bible-field-aside">{m.bible.mentionsAside}</span>
          </h3>
          <ul className="bible-mentions-list">
            {mentions.map((mention) => (
              <li key={mention.chapterId} className="bible-mention-chapter">
                <button type="button" className="bible-mention-jump" onClick={() => onJumpToChapter(mention.chapterId)}>
                  {chapterLabel(mention.chapterId, chapters, m.editor.untitled)}
                  <span className="bible-mention-count">{mention.count}</span>
                </button>
                {mention.snippets.map((snippet, index) => (
                  <p key={index} className="bible-mention-snippet">
                    {snippet}
                  </p>
                ))}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      <form
        className="add-fact bible-card-add"
        action="#"
        onSubmit={(event) => {
          event.preventDefault();
          const next = value.trim();
          if (!next) return;
          const existing = entity.facts.find(
            (fact) => fact.predicate === predicate && normalizeValue(fact.value) !== normalizeValue(next)
          );
          if (existing) {
            setAddChoice({ predicate, value: next, existingValue: existing.value });
            return;
          }
          const seriesValue = seriesCanonConflict(entity.entity_ref, predicate, next, seriesFacts);
          if (seriesValue) {
            setSeriesConflict({ predicate, value: next, seriesValue });
            return;
          }
          onAdd(predicate, next);
          setValue("");
        }}
      >
        <h3>{m.bible.addFact}</h3>
        <p className="quiet bible-add-fact-hint">{m.bible.addFactHint}</p>
        <select value={predicate} onChange={(event) => setPredicate(event.target.value as CorePredicate)}>
          {allowedPredicates.map((item) => (
            <option key={item} value={item}>
              {m.bible.predicates[item]}
            </option>
          ))}
        </select>
        <textarea
          ref={updateValueRef}
          value={value}
          onChange={(event) => setValue(event.target.value)}
          placeholder={m.bible.claimPlaceholder}
          rows={1}
          required
        />
        <button type="submit" className="primary" disabled={!value.trim()}>
          {m.bible.lockInto}
        </button>
      </form>
    </OverlayCard>
    {nameOffer ? (
      <div
        className="edit-overlay"
        role="presentation"
        onMouseDown={(event) => {
          if (event.target === event.currentTarget) setNameOffer(null);
        }}
      >
        <div className="edit-card" role="dialog" aria-modal="true" aria-labelledby="rename-texts-title">
          <h2 id="rename-texts-title">{m.bible.replaceTitle}</h2>
          <p className="quiet">
            {format(m.bible.replaceBody, {
              from: nameOffer.from,
              to: nameOffer.to,
              places: count(nameOffer.hits, m.bible.places)
            })}
          </p>
          <div className="edit-actions">
            <button type="button" className="text-button" onClick={() => setNameOffer(null)}>
              {m.bible.keepTexts}
            </button>
            <button
              type="button"
              className="primary"
              onClick={() => {
                onReplaceTexts(nameOffer.from, nameOffer.to);
                setNameOffer(null);
              }}
            >
              {m.bible.replace}
            </button>
          </div>
        </div>
      </div>
    ) : null}
    {addChoice ? (
      <div
        className="edit-overlay"
        role="presentation"
        onMouseDown={(event) => {
          if (event.target === event.currentTarget) setAddChoice(null);
        }}
      >
        <div className="edit-card" role="dialog" aria-modal="true" aria-labelledby="add-choice-title">
          <h2 id="add-choice-title">{m.bible.addChoiceTitle}</h2>
          <p className="quiet">
            {format(m.bible.addChoiceBody, {
              predicate: m.bible.predicates[addChoice.predicate],
              existing: addChoice.existingValue
            })}
          </p>
          <div className="edit-actions">
            <button type="button" className="text-button" onClick={() => setAddChoice(null)}>
              {m.common.cancel}
            </button>
            <button
              type="button"
              className="text-button"
              onClick={() => {
                onAdd(addChoice.predicate, addChoice.value, "add");
                setAddChoice(null);
                setValue("");
              }}
            >
              {m.bible.addChoiceKeepBoth}
            </button>
            <button
              type="button"
              className="primary"
              onClick={() => {
                onAdd(addChoice.predicate, addChoice.value, "replace");
                setAddChoice(null);
                setValue("");
              }}
            >
              {m.bible.addChoiceReplace}
            </button>
          </div>
        </div>
      </div>
    ) : null}
    {seriesConflict ? (
      <div
        className="edit-overlay"
        role="presentation"
        onMouseDown={(event) => {
          if (event.target === event.currentTarget) setSeriesConflict(null);
        }}
      >
        <div className="edit-card" role="dialog" aria-modal="true" aria-labelledby="series-conflict-title">
          <h2 id="series-conflict-title">{m.series.conflictTitle}</h2>
          <p className="quiet">
            {format(m.series.conflictBody, {
              predicate: m.bible.predicates[seriesConflict.predicate],
              seriesValue: seriesConflict.seriesValue
            })}
          </p>
          <div className="edit-actions">
            <button type="button" className="text-button" onClick={() => setSeriesConflict(null)}>
              {m.common.cancel}
            </button>
            <button
              type="button"
              className="primary"
              onClick={() => {
                if (seriesConflict.factId) onSave(seriesConflict.factId, seriesConflict.value);
                else onAdd(seriesConflict.predicate, seriesConflict.value);
                setSeriesConflict(null);
                setValue("");
              }}
            >
              {m.series.conflictLockAnyway}
            </button>
          </div>
        </div>
      </div>
    ) : null}
    </>
  );
}

function CharacterFields({
  profile,
  onChange
}: {
  profile: CharacterProfile;
  onChange: (next: CharacterProfileInput) => void;
}) {
  const [draft, setDraft] = useState(profile);
  const [tagsText, setTagsText] = useState(formatTagList(profile.tags));
  const draftRef = useRef(profile);
  const tagsRef = useRef(tagsText);
  const onChangeRef = useRef(onChange);
  const timerRef = useRef<number>(0);
  const dirtyRef = useRef(false);
  const { messages: m } = useLocale();

  onChangeRef.current = onChange;
  draftRef.current = draft;
  tagsRef.current = tagsText;

  function snapshot(nextDraft = draftRef.current, nextTags = tagsRef.current): CharacterProfileInput {
    return { ...nextDraft, tags: parseTagList(nextTags) };
  }

  function flush() {
    window.clearTimeout(timerRef.current);
    if (!dirtyRef.current) return;
    dirtyRef.current = false;
    onChangeRef.current(snapshot());
  }

  function commit(next: CharacterProfile) {
    dirtyRef.current = true;
    draftRef.current = next;
    setDraft(next);
    window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => {
      dirtyRef.current = false;
      onChangeRef.current(snapshot(next));
    }, 160);
  }

  useEffect(() => {
    setDraft(profile);
    setTagsText(formatTagList(profile.tags));
    draftRef.current = profile;
    tagsRef.current = formatTagList(profile.tags);
    return () => {
      window.clearTimeout(timerRef.current);
      if (!dirtyRef.current) return;
      dirtyRef.current = false;
      onChangeRef.current(snapshot());
    };
    // Re-bind only when the open card changes. Live book patches must not reset typing.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile.entity_ref]);

  return (
    <div className="bible-card-fields">
      <div className="bible-pronoun-age">
        <div className="bible-field">
          <span className="bible-field-label" id="bible-pronoun-label">
            {m.bible.pronoun}
          </span>
          <div className="bible-pronouns" role="group" aria-labelledby="bible-pronoun-label">
            {CHARACTER_PRONOUNS.map((item) => {
              const on = draft.pronoun === item;
              return (
                <button
                  key={item}
                  type="button"
                  className={on ? "bible-pronoun is-on" : "bible-pronoun"}
                  aria-pressed={on}
                  onClick={() => commit({ ...draft, pronoun: on ? undefined : item })}
                >
                  {m.bible.pronouns[item]}
                </button>
              );
            })}
          </div>
        </div>
        <label className="bible-field bible-age-field">
          <span className="bible-field-label">{m.bible.age}</span>
          <input
            type="number"
            min={1}
            max={130}
            inputMode="numeric"
            value={draft.approximateAge ?? ""}
            placeholder="28"
            onChange={(event) => {
              const raw = event.target.value;
              if (raw === "") {
                const { approximateAge: _dropped, ...rest } = draft;
                void _dropped;
                commit(rest);
                return;
              }
              const n = Number(raw);
              if (!Number.isInteger(n) || n < 1 || n > 130) return;
              commit({ ...draft, approximateAge: n });
            }}
          />
        </label>
      </div>
      <label className="bible-field">
        <span className="bible-field-label">{m.bible.looks}</span>
        <textarea
          className="bible-looks"
          value={draft.looks}
          onChange={(event) => commit({ ...draft, looks: event.target.value })}
          placeholder={m.bible.looksPlaceholder}
          rows={1}
        />
      </label>
      <label className="bible-field">
        <span className="bible-field-label">
          {m.bible.tags} <span className="bible-field-aside">{m.bible.tagsAside}</span>
        </span>
        <input
          value={tagsText}
          onChange={(event) => {
            dirtyRef.current = true;
            const nextTags = event.target.value;
            tagsRef.current = nextTags;
            setTagsText(nextTags);
            window.clearTimeout(timerRef.current);
            timerRef.current = window.setTimeout(() => {
              dirtyRef.current = false;
              onChangeRef.current(snapshot(draftRef.current, nextTags));
            }, 160);
          }}
          onBlur={flush}
          placeholder={m.bible.tagsPlaceholder}
        />
      </label>
      <label className="bible-field">
        <span className="bible-field-label">{m.bible.personality}</span>
        <textarea
          className="bible-personality"
          value={draft.personality}
          onChange={(event) => commit({ ...draft, personality: event.target.value })}
          placeholder={m.bible.personalityPlaceholder}
          rows={1}
        />
      </label>
      <label className="bible-field">
        <span className="bible-field-label">{m.bible.goals}</span>
        <textarea
          className="bible-goals"
          value={draft.goals}
          onChange={(event) => commit({ ...draft, goals: event.target.value })}
          placeholder={m.bible.goalsPlaceholder}
          rows={1}
        />
      </label>
      <label className="bible-field">
        <span className="bible-field-label">{m.bible.fears}</span>
        <textarea
          className="bible-fears"
          value={draft.fears}
          onChange={(event) => commit({ ...draft, fears: event.target.value })}
          placeholder={m.bible.fearsPlaceholder}
          rows={1}
        />
      </label>
    </div>
  );
}

function TrackingFields({
  tracking,
  onChange
}: {
  tracking: EntityTracking;
  onChange: (next: EntityTrackingInput) => void;
}) {
  const [aliasesText, setAliasesText] = useState(formatTagList(tracking.aliases));
  const [exclusionsText, setExclusionsText] = useState(formatTagList(tracking.exclusions));
  const aliasesRef = useRef(aliasesText);
  const exclusionsRef = useRef(exclusionsText);
  const onChangeRef = useRef(onChange);
  const timerRef = useRef<number>(0);
  const dirtyRef = useRef(false);
  const { messages: m } = useLocale();

  onChangeRef.current = onChange;
  aliasesRef.current = aliasesText;
  exclusionsRef.current = exclusionsText;

  function flush() {
    window.clearTimeout(timerRef.current);
    if (!dirtyRef.current) return;
    dirtyRef.current = false;
    onChangeRef.current({
      entity_ref: tracking.entity_ref,
      aliases: parseTagList(aliasesRef.current),
      exclusions: parseTagList(exclusionsRef.current)
    });
  }

  function commit(nextAliasesText = aliasesRef.current, nextExclusionsText = exclusionsRef.current) {
    dirtyRef.current = true;
    window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => {
      dirtyRef.current = false;
      onChangeRef.current({
        entity_ref: tracking.entity_ref,
        aliases: parseTagList(nextAliasesText),
        exclusions: parseTagList(nextExclusionsText)
      });
    }, 160);
  }

  useEffect(() => {
    setAliasesText(formatTagList(tracking.aliases));
    setExclusionsText(formatTagList(tracking.exclusions));
    aliasesRef.current = formatTagList(tracking.aliases);
    exclusionsRef.current = formatTagList(tracking.exclusions);
    return () => {
      window.clearTimeout(timerRef.current);
      if (!dirtyRef.current) return;
      dirtyRef.current = false;
      onChangeRef.current({
        entity_ref: tracking.entity_ref,
        aliases: parseTagList(aliasesRef.current),
        exclusions: parseTagList(exclusionsRef.current)
      });
    };
    // Re-bind only when the open card changes. Live book patches must not reset typing.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tracking.entity_ref]);

  return (
    <section className="bible-card-fields bible-tracking">
      <label className="bible-field">
        <span className="bible-field-label">
          {m.bible.aliases} <span className="bible-field-aside">{m.bible.aliasesAside}</span>
        </span>
        <input
          value={aliasesText}
          onChange={(event) => {
            const next = event.target.value;
            setAliasesText(next);
            commit(next, exclusionsRef.current);
          }}
          onBlur={flush}
          placeholder={m.bible.aliasesPlaceholder}
        />
      </label>
      <label className="bible-field">
        <span className="bible-field-label">
          {m.bible.exclusions} <span className="bible-field-aside">{m.bible.exclusionsAside}</span>
        </span>
        <input
          value={exclusionsText}
          onChange={(event) => {
            const next = event.target.value;
            setExclusionsText(next);
            commit(aliasesRef.current, next);
          }}
          onBlur={flush}
          placeholder={m.bible.exclusionsPlaceholder}
        />
      </label>
    </section>
  );
}

function EventFields({
  profile,
  locationOptions,
  characterOptions,
  onChange
}: {
  profile: EventProfile;
  locationOptions: { ref: string; label: string }[];
  characterOptions: { ref: string; label: string }[];
  onChange: (next: EventProfileInput) => void;
}) {
  const { messages: m } = useLocale();
  return (
    <div className="bible-card-fields">
      <label className="bible-field">
        <span className="bible-field-label">{m.bible.eventWhere}</span>
        <select
          value={profile.where ?? ""}
          onChange={(event) =>
            onChange({ ...profile, where: event.target.value || undefined })
          }
        >
          <option value="">{m.bible.eventWhereNone}</option>
          {locationOptions.map((location) => (
            <option key={location.ref} value={location.ref}>
              {location.label}
            </option>
          ))}
        </select>
      </label>
      {characterOptions.length > 0 ? (
        <fieldset className="bible-field bible-participants-field">
          <legend className="bible-field-label">{m.bible.eventParticipants}</legend>
          <div className="bible-participants" role="group" aria-label={m.bible.eventParticipants}>
            {characterOptions.map((character) => {
              const on = profile.participants.includes(character.ref);
              return (
                <button
                  key={character.ref}
                  type="button"
                  className={on ? "bible-participant is-on" : "bible-participant"}
                  aria-pressed={on}
                  onClick={() =>
                    onChange({
                      ...profile,
                      participants: on
                        ? profile.participants.filter((ref) => ref !== character.ref)
                        : [...profile.participants, character.ref]
                    })
                  }
                >
                  {character.label}
                </button>
              );
            })}
          </div>
        </fieldset>
      ) : null}
    </div>
  );
}

function LocationDerived({
  events,
  people
}: {
  events: { ref: string; label: string }[];
  people: { ref: string; label: string }[];
}) {
  const { messages: m } = useLocale();
  if (events.length === 0) return null;
  return (
    <div className="bible-card-fields bible-location-derived">
      <div className="bible-field">
        <span className="bible-field-label">{m.bible.eventsHere}</span>
        <ul className="bible-derived-list">
          {events.map((event) => (
            <li key={event.ref}>{event.label}</li>
          ))}
        </ul>
      </div>
      {people.length > 0 ? (
        <div className="bible-field">
          <span className="bible-field-label">{m.bible.peopleHere}</span>
          <ul className="bible-derived-list">
            {people.map((person) => (
              <li key={person.ref}>{person.label}</li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}

function NewEntityOverlay({
  kind,
  onCreate,
  onClose
}: {
  kind: BibleKind;
  onCreate: (label: string, predicate: CorePredicate, value: string, aliases: string[]) => Promise<void>;
  onClose: () => void;
}) {
  const [label, setLabel] = useState("");
  const [value, setValue] = useState("");
  const [aliasesText, setAliasesText] = useState("");
  const { messages: m } = useLocale();

  return (
    <OverlayCard titleId="bible-new-title" title={m.bible.newLabel[kind]} onClose={onClose}>
      <form
        className="add-fact bible-card-add"
        action="#"
        onSubmit={(event) => {
          event.preventDefault();
          const nextLabel = label.trim();
          const nextValue = value.trim();
          if (!nextLabel || !nextValue) return;
          void onCreate(nextLabel, BIBLE_KIND_DEFAULT_PREDICATE[kind], nextValue, parseTagList(aliasesText));
        }}
      >
        <input value={label} onChange={(event) => setLabel(event.target.value)} placeholder={m.bible.namePlaceholder} required autoFocus />
        <textarea value={value} onChange={(event) => setValue(event.target.value)} placeholder={m.bible.claimPlaceholder} rows={1} required />
        <label className="bible-field">
          <span className="bible-field-label">
            {m.bible.aliases} <span className="bible-field-aside">{m.bible.aliasesAside}</span>
          </span>
          <input
            value={aliasesText}
            onChange={(event) => setAliasesText(event.target.value)}
            placeholder={m.bible.aliasesPlaceholder}
          />
        </label>
        <div className="edit-actions">
          <button type="button" className="text-button" onClick={onClose}>
            {m.common.cancel}
          </button>
          <button type="submit" className="primary" disabled={!label.trim() || !value.trim()}>
            {m.bible.lockInto}
          </button>
        </div>
      </form>
    </OverlayCard>
  );
}

export function PendingFact({
  fact,
  against,
  mergeOptions,
  onLock,
  onReject,
  onKeepSeparate,
  onMergeWith
}: {
  fact: {
    id: string;
    entity_label: string;
    predicate: CorePredicate;
    value: string;
    status: string;
    origin?: FactOrigin | undefined;
    is_merge_suggestion?: boolean | undefined;
    confidence?: "confirmed" | "unconfirmed" | undefined;
    claimed_by_label?: string | undefined;
  };
  against?: { value: string };
  /** Existing same-kind cards this pending fact could belong to instead of becoming its own new one. Empty hides the picker entirely. */
  mergeOptions: { entity_ref: string; entity_label: string }[];
  onLock: (value: string) => void;
  onReject: () => void;
  onKeepSeparate: (value: string) => void;
  onMergeWith: (targetRef: string, targetLabel: string) => void;
}) {
  const [draft, setDraft] = useState(fact.value);
  const { messages: m } = useLocale();
  const isMergeSuggestion = fact.is_merge_suggestion === true;
  const rowClass =
    fact.status !== "flagged" ? "proposal" : isMergeSuggestion ? "proposal is-merge-suggestion" : "proposal is-flagged";
  return (
    <li className={rowClass}>
      <p>
        <strong>{fact.entity_label}</strong>
        <span className="quiet"> {m.bible.predicates[fact.predicate]}</span>
      </p>
      {fact.origin ? (
        <p className="quiet proposal-source">{format(m.bible.sourceLabel, { source: m.bible.sources[fact.origin] })}</p>
      ) : null}
      {fact.confidence === "unconfirmed" ? (
        <p className="quiet proposal-source fact-unconfirmed">
          {fact.claimed_by_label ? format(m.bible.unconfirmedClaimedBy, { name: fact.claimed_by_label }) : m.bible.unconfirmed}
        </p>
      ) : null}
      <textarea value={draft} onChange={(event) => setDraft(event.target.value)} rows={2} aria-label={m.bible.factText} />
      {against ? (
        <p className={isMergeSuggestion ? "merge-note" : "conflict-note"}>
          {format(isMergeSuggestion ? m.bible.similarTo : m.bible.conflictsWith, { value: against.value })}
        </p>
      ) : null}
      <div className="proposal-actions">
        <button type="button" className="primary" onClick={() => onLock(draft)} disabled={!draft.trim()}>
          {isMergeSuggestion ? m.bible.merge : m.bible.lock}
        </button>
        {against ? (
          <button type="button" className="text-button" onClick={() => onKeepSeparate(draft)} disabled={!draft.trim()}>
            {m.bible.keepSeparate}
          </button>
        ) : null}
        <button type="button" className="text-button" onClick={onReject}>
          {m.bible.reject}
        </button>
        {mergeOptions.length > 0 ? (
          <select
            className="proposal-merge-with"
            value=""
            aria-label={m.bible.mergeWithPlaceholder}
            onChange={(event) => {
              const target = mergeOptions.find((option) => option.entity_ref === event.target.value);
              if (target) onMergeWith(target.entity_ref, target.entity_label);
            }}
          >
            <option value="" disabled>
              {m.bible.mergeWithPlaceholder}
            </option>
            {mergeOptions.map((option) => (
              <option key={option.entity_ref} value={option.entity_ref}>
                {option.entity_label}
              </option>
            ))}
          </select>
        ) : null}
      </div>
    </li>
  );
}

function LockedFact({
  fact,
  fromSeries = false,
  onSave,
  onRetract,
  onToggleHidden,
  onCyclePositionOverride,
  onRequestUpdate,
  onPromote
}: {
  fact: {
    id: string;
    predicate: CorePredicate;
    value: string;
    hidden_from_ai?: boolean | undefined;
    position_override?: "include" | "exclude" | undefined;
    confidence?: "confirmed" | "unconfirmed" | undefined;
    claimed_by_label?: string | undefined;
  };
  /** Comes from the series canon: shown, never edited, hidden or removed from here. */
  fromSeries?: boolean;
  onSave: (value: string) => void;
  onRetract: () => void;
  onToggleHidden: () => void;
  onCyclePositionOverride: () => void;
  /** Missing when this predicate has no ongoing add-fact slot for the card's kind (e.g. Identity) — "Update" has nowhere to send the author. */
  onRequestUpdate?: () => void;
  /** Only present when this book belongs to a Series. */
  onPromote?: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(fact.value);
  const hidden = fact.hidden_from_ai === true;
  const { messages: m } = useLocale();
  const override = fact.position_override;
  const overrideLabel =
    override === "include" ? m.bible.positionOverrideInclude : override === "exclude" ? m.bible.positionOverrideExclude : m.bible.positionOverrideAuto;
  const overrideAriaLabel =
    override === "include"
      ? m.bible.positionOverrideToExclude
      : override === "exclude"
        ? m.bible.positionOverrideToAuto
        : m.bible.positionOverrideToInclude;

  function save() {
    if (!draft.trim()) return;
    onSave(draft);
    setEditing(false);
  }

  if (fromSeries) {
    return (
      <li className="locked-fact is-from-series">
        <span className="pred">{m.bible.predicates[fact.predicate]}</span>
        {fact.value}
        <span className="bible-series-mark">{m.bible.fromSeries}</span>
      </li>
    );
  }

  if (!editing) {
    return (
      <li className={hidden ? "locked-fact is-hidden-from-model" : "locked-fact"}>
        <span className="pred">{m.bible.predicates[fact.predicate]}</span>
        {fact.value}
        {fact.confidence === "unconfirmed" ? (
          <span className="fact-unconfirmed-badge" title={fact.claimed_by_label ? format(m.bible.unconfirmedClaimedBy, { name: fact.claimed_by_label }) : m.bible.unconfirmed}>
            {m.bible.unconfirmedBadge}
          </span>
        ) : null}
        <div className="fact-actions">
          <button
            type="button"
            className={override ? "text-button bible-position is-set" : "text-button bible-position"}
            aria-label={overrideAriaLabel}
            title={overrideAriaLabel}
            onClick={onCyclePositionOverride}
          >
            {overrideLabel}
          </button>
          <button
            type="button"
            className={hidden ? "text-button bible-vis is-hidden" : "text-button bible-vis"}
            aria-pressed={hidden}
            aria-label={hidden ? m.bible.showClaim : m.bible.hideClaim}
            onClick={onToggleHidden}
          >
            {hidden ? m.bible.show : m.bible.hide}
          </button>
          <button type="button" className="text-button fact-edit-btn" onClick={() => setEditing(true)}>
            {m.bible.edit}
          </button>
          {onPromote ? (
            <button type="button" className="text-button" onClick={onPromote}>
              {m.series.sendToSeries}
            </button>
          ) : null}
          <button
            type="button"
            className="text-button danger fact-remove-btn"
            onClick={() => {
              if (window.confirm(format(m.bible.removeFactConfirm, { value: fact.value }))) onRetract();
            }}
          >
            {m.bible.remove}
          </button>
          {onRequestUpdate ? (
            <button type="button" className="text-button fact-update-btn" title={m.bible.updateFactHint} onClick={onRequestUpdate}>
              {m.bible.updateFact}
            </button>
          ) : null}
        </div>
      </li>
    );
  }

  return (
    <li className="locked-fact is-editing">
      <span className="pred">{m.bible.predicates[fact.predicate]}</span>
      <textarea value={draft} onChange={(event) => setDraft(event.target.value)} rows={3} aria-label={m.bible.editFact} />
      <div className="proposal-actions">
        <button type="button" className="primary" onClick={save} disabled={!draft.trim()}>
          {m.bible.save}
        </button>
        <button
          type="button"
          className="text-button"
          onClick={() => {
            setDraft(fact.value);
            setEditing(false);
          }}
        >
          {m.common.cancel}
        </button>
      </div>
    </li>
  );
}
