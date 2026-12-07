import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { peopleLabels, entityLabels, entityRefsAndLabels } from "@core/bibleGroups";
import { countWords } from "@core/proseStats";
import { replaceCollapsedSentence } from "@core/sentenceSplit";
import {
  CONTINUES_NONE,
  defaultPredecessor,
  earlierChapters,
  moveChapter,
  parseContinuesFrom,
  reorderDropIndex,
  strandLinksForChapter
} from "@core/continuesFrom";
import {
  addContextRef,
  attachableChapters,
  attachableScenes,
  removeContextRef,
  resolveContextRefs
} from "@core/chapterContext";
import { estimateTokens } from "./promptDebug";
import { CloseIconButton } from "./CloseIconButton";
import {
  ADVANCED_POV_MODES,
  PRIMARY_POV_MODES,
  TENSES,
  hasCraftOverride,
  needsViewpoint,
  parseOptionalPov,
  parseOptionalTense,
  resolveCraft,
  type ChapterCraft,
  type CraftFields,
  type PovMode,
  type Tense
} from "@core/craft";
import { characterCast, profileFor } from "@core/characterProfile";
import { lockedFactsFromChapter } from "@core/NarrativeFact";
import { toggleFormatting } from "@core/proseFormatting";
import {
  formatManuscriptMarkdown,
  manuscriptBackupBasename,
  manuscriptExportBasename,
  manuscriptNeedsJsonBackup,
  packManuscriptBackup,
  ensureDownloadFilename
} from "@core/manuscriptBackup";
import {
  buildManuscriptExport,
  formatExportHtml,
  formatExportPlainText,
  formatExportRtf,
  packEpub,
  packIdml,
  packOdt,
  packPdf,
  type ParagraphStyle
} from "@core/manuscriptExport";
import { manuscriptAppExportFilename, packManuscriptExport } from "@core/manuscriptAppExport";
import { publishFontById, loadPublishFontEmbed } from "@core/publishFonts";
import {
  addChapter,
  clearWritingGoal,
  discardChapter,
  discardedChapters,
  removeChapter,
  restoreChapter,
  setWritingGoal,
  sortedChapters,
  updateChapter,
  type Book,
  type Chapter,
  type ChapterContextRef,
  type WritingGoal
} from "@core/BookSchema";
import { computeGoalPace, manuscriptWordCount } from "@core/writingGoal";
import { moveStoryTimeOrder, timelineEntries } from "@core/timeline";
import { chapterScenes, createSceneFromSpan } from "@core/bookScene";
import { timelineBoardColumns } from "@core/timelineBoard";
import { knowledgeLeaksForChapter } from "@core/continuity";
import { addPlotline, plotlinesForChapter, removePlotline, toggleChapterPlotline, updatePlotline } from "@core/plotlines";
import { addBrainstormNote, replaceInBrainstormNotes } from "@core/brainstormNotes";
import {
  READER_CATEGORIES,
  READER_TIER_AGE,
  readerCategory,
  readerTuning,
  resolveReader,
  type ReaderCategory
} from "@core/reader";
import { selectedText } from "@core/textSpan";
import { picturesFor } from "@core/entityMedia";
import { useIllustrationStyles } from "./useIllustrationStyles";
import { IllustrationStyleLibraryCard } from "./IllustrationStyleLibraryCard";
import { AskManuscriptPanel } from "./AskManuscript";
import { AskAboutPassageCard } from "./AskAboutPassageCard";
import { TimelineBoardPanel } from "./TimelineBoard";
import { useBookStore, type Busy } from "./useBookStore";
import { downloadGeneratedBlob, downloadJson } from "./downloadJson";
import { readLastJsonBackup, recordLastJsonBackup } from "./jsonBackupStamp";
import { isTauri } from "@tauri-apps/api/core";
import { flushCoreSnapshots } from "@persistence/CoreSharingRuntime";
import { BiblePanel } from "./BiblePanel";
import { LoreImportCard } from "./LoreImportCard";
import { SeriesImportCard } from "./SeriesImportCard";
import { MarkerConversionCard } from "./MarkerConversionCard";
import { CharacterInterviewCard } from "./CharacterInterviewCard";
import { BrainstormChatCard } from "./BrainstormChatCard";
import { SettingsPanel } from "./SettingsPanel";
import { ChapterFeedbackCard } from "./ChapterFeedbackCard";
import { CriticsSetupCard } from "./CriticsSetupCard";
import { CriticFeedbackCard } from "./CriticFeedbackCard";
import { ChapterHistoryCard } from "./ChapterHistoryCard";
import { PolishReviewCard } from "./PolishReviewCard";
import { ChapterStartImageBanner } from "./ChapterStartImage";
import { ContinuityWarning } from "./ContinuityWarning";
import { PlaceholdersPanel } from "./PlaceholdersPanel";
import { collectPlaceholders } from "@core/placeholders";
import { DarlingsPanel } from "./DarlingsPanel";
import { collectDarlings } from "@core/darlings";
import { ScenesPanel } from "./ScenesPanel";
import { GuidePanel, GuideHelpButton, HelpTip, type GuideSectionId } from "./GuidePanel";
import { LanguageSwitcher, TranslationStatus } from "./LanguageVersions";
import { DevelopmentMethodPanel } from "./DevelopmentMethodPanel";
import { ChapterBriefCopy } from "./ChapterBriefCopy";
import { DispositionBoard } from "./DispositionBoard";
import { BrainstormBoard } from "./BrainstormBoard";
import { BusyDialog } from "./BusyDialog";
import { ProseCanvas } from "./ProseCanvas";
import { useHarperPreference, englishManuscript } from "./harperPreference";
import { harperDialectFor } from "../proofreading/harperDialect";
import { rareWordsSupported } from "@core/rareWords";
import { EDITOR_BACKGROUND_URLS, EDITOR_BACKGROUND_TILED, EDITOR_BACKGROUND_DARK } from "./editorBackgrounds";
import { ProseStatsCard } from "./ProseStatsCard";
import { FindReplaceCard, type FindHighlight, type FindLaunch } from "./FindReplaceCard";
import { ProofreadCard } from "./ProofreadCard";
import { ProofreadSetupCard } from "./ProofreadSetupCard";
import { DevelopmentalCard } from "./DevelopmentalCard";
import { DevelopmentalSetupCard } from "./DevelopmentalSetupCard";
import { ProgressCard } from "./ProgressCard";
import { PromptInspectorCard } from "./PromptInspector";
import type { FindOccurrence } from "@core/findReplace";
import type { ManuscriptPassage } from "@core/manuscriptReport";
import type { ManuscriptStatsView } from "./ManuscriptStatsReport";
import { count, format, STORE_ERROR, translateError, type Messages, useLocale } from "./i18n";
import { readAiFreeMode, subscribeAiFreeMode } from "./aiFreeMode";

/**
 * Line-art replacements for the chapter row's settings/scenes emoji — same
 * sketched-single-stroke style as QUICKSTART_ICONS (QuickstartCards.tsx).
 * Mats: the emoji rendered blurry and an unintended purple on his screen —
 * both are font/OS rendering quirks of color emoji, not something the app's
 * own theme controls, so a plain `currentColor` stroke icon sidesteps both.
 */
const SETTINGS_ICON = (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <circle cx="12" cy="12" r="3" />
    <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
  </svg>
);

const SCENES_ICON = (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M3 8.5l1.3-3.3a1 1 0 0 1 .93-.63H19a1 1 0 0 1 1 1V8.5" />
    <path d="M3 8.5h18V18a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V8.5z" />
    <path d="M7 4.9L8.6 8.5M12 4.6l1.6 3.9M16.8 4.6l1.7 3.9" />
  </svg>
);

const TRASH_ICON = (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M4 7h16" />
    <path d="M9 7V4.5A1.5 1.5 0 0 1 10.5 3h3A1.5 1.5 0 0 1 15 4.5V7" />
    <path d="M6 7l1 12.5A1.5 1.5 0 0 0 8.5 21h7a1.5 1.5 0 0 0 1.5-1.5L18 7" />
    <path d="M10 11v6M14 11v6" />
  </svg>
);

function craftCue(book: CraftFields, chapter: ChapterCraft, m: Messages): string {
  if (!hasCraftOverride(chapter)) return "";
  const resolved = resolveCraft(book, chapter);
  if (chapter.viewpoint !== undefined) {
    return chapter.viewpoint.trim() || m.craft.modes[resolved.pov];
  }
  if (chapter.pov !== undefined && needsViewpoint(resolved.pov) && resolved.viewpoint.trim()) {
    return `${m.craft.modes[resolved.pov]} · ${resolved.viewpoint.trim()}`;
  }
  if (chapter.pov !== undefined) return m.craft.modes[resolved.pov];
  if (chapter.tense !== undefined) return m.craft.tenses[resolved.tense];
  return "";
}

function continuesCue(chapters: Chapter[], chapter: Chapter, m: Messages): string {
  if (!chapter.continues_from) return "";
  if (chapter.continues_from === CONTINUES_NONE) return m.editor.newStrand;
  const from = chapters.find((item) => item.id === chapter.continues_from);
  if (!from || from.sequence_index >= chapter.sequence_index) return "";
  return `← ${from.sequence_index + 1}`;
}

function indexAnchor(stack: HTMLElement, chapterId: string): HTMLElement | null {
  const row = stack.querySelector(`[data-chapter-id="${CSS.escape(chapterId)}"]`);
  if (!(row instanceof HTMLElement)) return null;
  const index = row.querySelector(".chapter-index");
  return index instanceof HTMLElement ? index : row;
}

function ChapterStrandOverlay({
  chapters,
  selectedId,
  layoutKey,
  children
}: {
  chapters: Chapter[];
  selectedId: string | null;
  layoutKey: string;
  children: React.ReactNode;
}) {
  const stackRef = useRef<HTMLDivElement>(null);
  const [lines, setLines] = useState<{ y1: number; y2: number }[]>([]);
  const linkKey = selectedId
    ? strandLinksForChapter(chapters, selectedId)
        .map((link) => `${link.sourceId}:${link.continuerId}`)
        .join("|")
    : "";

  useLayoutEffect(() => {
    const stack = stackRef.current;
    const links = selectedId ? strandLinksForChapter(chapters, selectedId) : [];
    if (!stack || links.length === 0) {
      setLines((prev) => (prev.length === 0 ? prev : []));
      return;
    }

    function measure() {
      if (!stack) return;
      const stackBox = stack.getBoundingClientRect();
      const next: { y1: number; y2: number }[] = [];
      for (const link of links) {
        const source = indexAnchor(stack, link.sourceId);
        const continuer = indexAnchor(stack, link.continuerId);
        if (!source || !continuer) continue;
        const a = source.getBoundingClientRect();
        const b = continuer.getBoundingClientRect();
        next.push({
          y1: a.top + a.height / 2 - stackBox.top,
          y2: b.top + b.height / 2 - stackBox.top
        });
      }
      setLines((prev) =>
        prev.length === next.length && prev.every((line, i) => line.y1 === next[i]?.y1 && line.y2 === next[i]?.y2)
          ? prev
          : next
      );
    }

    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(stack);
    for (const item of Array.from(stack.querySelectorAll("li"))) observer.observe(item);
    return () => observer.disconnect();
  }, [chapters, layoutKey, linkKey, selectedId]);

  return (
    <div className="chapter-list-scroll">
      <div className="chapter-list-stack" ref={stackRef}>
        {children}
        {lines.length > 0 ? (
          <svg className="chapter-strands" aria-hidden="true">
            {lines.map((line, index) => (
              <g key={index}>
                <line x1="6" y1={line.y1} x2="6" y2={line.y2} />
                <circle cx="6" cy={line.y1} r="2.25" />
                <circle cx="6" cy={line.y2} r="2.25" />
              </g>
            ))}
          </svg>
        ) : null}
      </div>
    </div>
  );
}

function choiceLabel(chapter: Chapter, untitled: string): string {
  return `${chapter.sequence_index + 1} · ${chapter.title.trim() || untitled}`;
}

/**
 * The word count plus the Rare/Clichés/Story Bible Names toggles — quiet,
 * always-visible readouts, not actions you'd reach for the way Draft or
 * Analyze are. Opening the Stats panel itself used to live here too, as
 * a fourth button styled the same muted way — easy to mistake for more
 * readout text instead of the thing that opens a whole panel. Pulled out
 * into its own real button (see StatsButton) sitting with the other
 * actions instead.
 */
function StatsTrigger({
  words,
  highlighting,
  onToggleHighlight,
  rareUnavailable = false,
  ticsHighlighting,
  onToggleTics,
  factsHighlighting,
  onToggleFacts
}: {
  words: number;
  highlighting: boolean;
  onToggleHighlight: () => void;
  /** The manuscript's language has no word list for "uncommon words" — the toggle is off and says why. */
  rareUnavailable?: boolean;
  ticsHighlighting: boolean;
  onToggleTics: () => void;
  factsHighlighting?: boolean;
  onToggleFacts?: () => void;
}) {
  const { messages: m } = useLocale();
  return (
    <span className="stats-cluster">
      <span className="word-count">{count(words, m.stats.wordsShort)}</span>
      <button
        type="button"
        className={highlighting ? "stats-trigger is-on" : "stats-trigger"}
        onClick={onToggleHighlight}
        aria-pressed={highlighting}
        disabled={rareUnavailable}
        title={rareUnavailable ? m.stats.rareUnavailableTitle : highlighting ? m.stats.rareOnTitle : m.stats.rareOffTitle}
      >
        <span className="stats-trigger-label">{highlighting ? m.stats.rareOn : m.stats.rareOff}</span>
      </button>
      <button
        type="button"
        className={ticsHighlighting ? "stats-trigger is-on" : "stats-trigger"}
        onClick={onToggleTics}
        aria-pressed={ticsHighlighting}
        title={ticsHighlighting ? m.stats.ticsOnTitle : m.stats.ticsOffTitle}
      >
        <span className="stats-trigger-label">{ticsHighlighting ? m.stats.ticsOn : m.stats.ticsOff}</span>
      </button>
      {onToggleFacts ? (
        <button
          type="button"
          className={factsHighlighting ? "stats-trigger is-on" : "stats-trigger"}
          onClick={onToggleFacts}
          aria-pressed={factsHighlighting === true}
          title={factsHighlighting ? m.stats.factsOnTitle : m.stats.factsOffTitle}
        >
          <span className="stats-trigger-label">{factsHighlighting ? m.stats.factsOn : m.stats.factsOff}</span>
        </button>
      ) : null}
    </span>
  );
}

/** Opens the Stats panel — a real action button among Draft/Extract facts/Analyze, not the quiet readout style StatsTrigger's toggles use. Mats: "STATS har blivit en liten text bland andra. Den förtjänar en knapp bredvid Analyse." */
function StatsButton({ onOpen }: { onOpen: () => void }) {
  const { messages: m } = useLocale();
  return (
    <button type="button" onClick={onOpen}>
      {m.stats.label}
    </button>
  );
}

/** Rounded square with an outward-pointing arrow — "enter focus mode". */
function MaximizeIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path
        opacity="0.5"
        d="M2 12C2 7.28595 2 4.92893 3.46447 3.46447C4.92893 2 7.28595 2 12 2C16.714 2 19.0711 2 20.5355 3.46447C22 4.92893 22 7.28595 22 12C22 16.714 22 19.0711 20.5355 20.5355C19.0711 22 16.714 22 12 22C7.28595 22 4.92893 22 3.46447 20.5355C2 19.0711 2 16.714 2 12Z"
        fill="currentColor"
      />
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M12.5 7C12.5 6.58579 12.8358 6.25 13.25 6.25H17C17.4142 6.25 17.75 6.58579 17.75 7V10.75C17.75 11.1642 17.4142 11.5 17 11.5C16.5858 11.5 16.25 11.1642 16.25 10.75V8.81066L12.5303 12.5303C12.2374 12.8232 11.7626 12.8232 11.4697 12.5303C11.1768 12.2374 11.1768 11.7626 11.4697 11.4697L15.1893 7.75H13.25C12.8358 7.75 12.5 7.41421 12.5 7Z"
        fill="currentColor"
      />
      <path
        d="M2 17.5C2 15.3787 2 14.318 2.65901 13.659C3.31802 13 4.37868 13 6.5 13C8.62132 13 9.68198 13 10.341 13.659C11 14.318 11 15.3787 11 17.5C11 19.6213 11 20.682 10.341 21.341C9.68198 22 8.62132 22 6.5 22C4.37868 22 3.31802 22 2.65901 21.341C2 20.682 2 19.6213 2 17.5Z"
        fill="currentColor"
      />
    </svg>
  );
}

/** Two overlapping panes — "leave focus mode, restore the rest of the editor". */
function RestoreIcon() {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true" focusable="false">
      <path
        d="M5.08496 4H9.99961C11.1042 4 11.9996 4.89543 11.9996 6V10.9146C12.5822 10.7087 12.9996 10.1531 12.9996 9.5V6C12.9996 4.34315 11.6565 3 9.99961 3H6.49961C5.8465 3 5.29088 3.4174 5.08496 4Z"
        fill="currentColor"
      />
      <path
        d="M4.5 5C3.67157 5 3 5.67157 3 6.5V11.5C3 12.3284 3.67157 13 4.5 13H9.5C10.3284 13 11 12.3284 11 11.5V6.5C11 5.67157 10.3284 5 9.5 5H4.5Z"
        fill="currentColor"
      />
    </svg>
  );
}

function MaximizeButton({
  maximized,
  onToggle
}: {
  maximized: boolean;
  onToggle: () => void;
}) {
  const { messages: m } = useLocale();
  return (
    <button
      type="button"
      className="icon-button maximize-icon-button"
      onClick={onToggle}
      aria-pressed={maximized}
      aria-label={maximized ? m.editor.restore : m.editor.maximize}
      title={maximized ? m.editor.restoreTitle : m.editor.maximizeTitle}
    >
      {maximized ? <RestoreIcon /> : <MaximizeIcon />}
    </button>
  );
}

function selectedFindNeedle(): string {
  const line = window.getSelection()?.toString().split(/\r?\n/)[0]?.trim() ?? "";
  return line.slice(0, 120);
}

function rewriteWhoFrom(craft: CraftFields): string {
  return needsViewpoint(craft.pov) ? craft.viewpoint.trim() : "";
}

function ModelAsideCallout({ asides, onDismiss }: { asides: string[]; onDismiss: () => void }) {
  const { messages: m } = useLocale();
  if (asides.length === 0) return null;
  return (
    <aside className="model-aside" role="status">
      <div className="model-aside-copy">
        <p className="aside-kicker">{m.canvas.modelAside}</p>
        {asides.map((text, index) => (
          <p key={index} className="aside-body">
            {text}
          </p>
        ))}
      </div>
      <button type="button" className="text-button" onClick={onDismiss}>
        {m.common.close}
      </button>
    </aside>
  );
}

/** A "File"/"Tools"-style dropdown for the manuscript top bar — same click-outside/Escape pattern as AppTopBar's own "Manuscripts" menu, reusing its CSS classes. */
function TopMenu({ label, children }: { label: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    function onPointer(event: MouseEvent) {
      if (ref.current?.contains(event.target as Node)) return;
      setOpen(false);
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    window.addEventListener("mousedown", onPointer);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("mousedown", onPointer);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div className="app-top-menu" ref={ref}>
      <button
        type="button"
        className={open ? "text-button theme-toggle app-top-menu-trigger is-on" : "text-button theme-toggle app-top-menu-trigger"}
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        {label}
      </button>
      {open ? (
        <div className="app-top-menu-panel app-top-menu-panel--end" role="menu" onClick={() => setOpen(false)}>
          {children}
        </div>
      ) : null}
    </div>
  );
}

// Matches the rails' own old fixed widths (15rem/28rem at the default 16px
// root) as the default, with a comfortable drag range either side.
const RAIL_LEFT_WIDTH_DEFAULT = 240;
const RAIL_LEFT_WIDTH_MIN = 180;
const RAIL_LEFT_WIDTH_MAX = 420;
const RAIL_RIGHT_WIDTH_DEFAULT = 448;
const RAIL_RIGHT_WIDTH_MIN = 280;
const RAIL_RIGHT_WIDTH_MAX = 620;

/**
 * Drags a rail's width from a pointerdown on its own resize handle.
 * `direction` is `1` for the left rail (dragging right makes it wider) and
 * `-1` for the right rail (dragging right makes it narrower, since that
 * rail is anchored to the right edge of the screen). Tracked on `window`,
 * not the handle itself, so the drag keeps working once a fast drag moves
 * the pointer off the handle's own thin strip.
 */
function startRailResize(
  event: React.PointerEvent,
  startWidth: number,
  setWidth: (width: number) => void,
  setDragging: (dragging: boolean) => void,
  min: number,
  max: number,
  direction: 1 | -1
): void {
  event.preventDefault();
  const startX = event.clientX;
  const previousUserSelect = document.body.style.userSelect;
  document.body.style.userSelect = "none";
  setDragging(true);
  function onMove(moveEvent: PointerEvent) {
    const delta = (moveEvent.clientX - startX) * direction;
    setWidth(Math.min(max, Math.max(min, Math.round(startWidth + delta))));
  }
  function onUp() {
    document.body.style.userSelect = previousUserSelect;
    setDragging(false);
    window.removeEventListener("pointermove", onMove);
    window.removeEventListener("pointerup", onUp);
  }
  window.addEventListener("pointermove", onMove);
  window.addEventListener("pointerup", onUp);
}

/**
 * Inline style for `.manuscript`'s decorative backdrop (BookSchema's
 * editor_background) — undefined for "none" so the element falls back to
 * its plain CSS background instead of an explicit override.
 */
function manuscriptBackgroundStyle(background: Book["editor_background"]): React.CSSProperties | undefined {
  if (background === "none") return undefined;
  if (EDITOR_BACKGROUND_TILED[background]) {
    return {
      backgroundImage: `url(${EDITOR_BACKGROUND_URLS[background]})`,
      backgroundRepeat: "repeat"
    };
  }
  return {
    backgroundImage: `url(${EDITOR_BACKGROUND_URLS[background]})`,
    backgroundSize: "cover",
    backgroundPosition: "center",
    backgroundRepeat: "no-repeat"
  };
}

/**
 * Extra class for `.manuscript` so the chapter title and (on the Synopsis
 * panel) the lede can switch to a light ink — they sit directly on this
 * backdrop with no paper surface of their own, see EDITOR_BACKGROUND_DARK.
 */
function manuscriptBackgroundClassName(background: Book["editor_background"]): string {
  return background !== "none" && EDITOR_BACKGROUND_DARK[background] ? " manuscript-dark-bg" : "";
}

/**
 * Busy kinds with no visible output of their own while they run — a single
 * non-streaming `chat()` call, or a result deliberately held back for
 * review (Polish) rather than written live. Everything else (Extend/
 * Elaborate/Instruct/Beat, Recast, Translate, the brainstorm/interview
 * chats, Proofread, Developmental) either streams straight into something
 * already on screen or has its own dedicated progress UI, so BusyDialog
 * would only get in the way there. Draft is handled separately — see
 * `draftAwaiting`'s own comment in BookStore.tsx — it only joins this set
 * for the dead stretch before its own first token arrives.
 */
const SILENT_BUSY = new Set<Busy>([
  "extract",
  "extract-interview",
  "extract-brainstorm",
  "extract-synopsis",
  "extract-brief",
  "analyze",
  "polish",
  "illustrate",
  "ask-manuscript",
  "ask-passage",
  "develop",
  "import-lore",
  "summarize"
]);

function silentBusyCopy(
  busy: Busy,
  m: Messages,
  importLoreProgress: { current: number; total: number } | null,
  draftAwaiting: boolean
): { title: string; status: string } | null {
  if (busy === "draft") return draftAwaiting ? { title: m.busy.title, status: m.busy.drafting } : null;
  if (!busy || !SILENT_BUSY.has(busy)) return null;
  const title = m.busy.title;
  switch (busy) {
    case "extract":
    case "extract-synopsis":
    case "extract-brief":
      return { title, status: m.editor.extracting };
    case "extract-interview":
      return { title, status: m.interview.extracting };
    case "extract-brainstorm":
      return { title, status: m.editor.extracting };
    case "analyze":
      return { title, status: m.busy.analyzing };
    case "polish":
      return { title, status: m.busy.polishing };
    case "illustrate":
      return { title, status: m.busy.illustrating };
    case "ask-manuscript":
      return { title, status: m.askManuscript.asking };
    case "ask-passage":
      return { title, status: m.askPassage.asking };
    case "develop":
      return { title, status: m.busy.developing };
    case "import-lore":
      return {
        title,
        status: importLoreProgress
          ? format(m.busy.importing, { current: importLoreProgress.current, total: importLoreProgress.total })
          : title
      };
    case "summarize":
      return { title, status: m.editor.summarizing };
    default:
      return null;
  }
}

export function Editor() {
  const store = useBookStore();
  const { messages: m } = useLocale();
  const { book, chapterId, surface, busy, error, ollamaError, chapterFeedback, criticFeedback, modelAsides, connection } = store;
  if (!book) return null;

  const chapters = sortedChapters(book);
  const discarded = discardedChapters(book);
  const currentWords = manuscriptWordCount(book);
  const goalPace = book.goal ? computeGoalPace(book, book.goal) : null;
  const chapter = chapters.find((item) => item.id === chapterId) ?? chapters[0];
  if (!chapter) return null;
  const silentBusy = silentBusyCopy(busy, m, store.importLoreProgress, store.draftAwaiting);
  const onBrainstorm = surface === "brainstorm";
  const onSynopsis = surface === "synopsis";
  const onTimeline = surface === "timeline";
  const onPlotlines = surface === "plotlines";
  const onMethod = surface === "method";
  const onGuide = surface === "guide";
  /**
   * "handbook" is a legal EditorSurface (BookSchema.ts) purely for backward
   * compatibility — a blank book's openingSurface() still returns it, and
   * an old saved "last position" can still carry it from before the
   * Handbook became a modal (Mats, 2026-11-05: match kaampi Explore's own
   * Guide). Landing on it now just opens the modal and redirects the
   * underlying surface to the chapter editor, same as any other surface
   * swap — never renders inline here.
   */
  const onHandbook = surface === "handbook";
  useEffect(() => {
    if (!onHandbook) return;
    store.openHandbook();
    store.setChapterId(chapter.id);
  }, [onHandbook, chapter.id]);
  const [guideAnchor, setGuideAnchor] = useState<GuideSectionId | null>(null);
  const openGuide = (anchor?: GuideSectionId) => {
    setGuideAnchor(anchor ?? null);
    store.showGuide();
  };
  const [boardOpen, setBoardOpen] = useState(false);
  const onBoard = boardOpen;
  const [brainstormChatOpen, setBrainstormChatOpen] = useState(false);
  const [maximized, setMaximized] = useState(false);
  const [leftRailPinned, setLeftRailPinned] = useState(true);
  const [rightRailPinned, setRightRailPinned] = useState(true);
  const [leftRailHovering, setLeftRailHovering] = useState(false);
  const [rightRailHovering, setRightRailHovering] = useState(false);
  const [leftRailWidth, setLeftRailWidth] = useState(RAIL_LEFT_WIDTH_DEFAULT);
  const [rightRailWidth, setRightRailWidth] = useState(RAIL_RIGHT_WIDTH_DEFAULT);
  const [leftRailResizing, setLeftRailResizing] = useState(false);
  const [rightRailResizing, setRightRailResizing] = useState(false);
  const leftRailLeaveTimer = useRef<number | null>(null);
  const rightRailLeaveTimer = useRef<number | null>(null);
  function railHoverHandlers(leaveTimer: { current: number | null }, setHovering: (value: boolean) => void) {
    return {
      onMouseEnter: () => {
        if (leaveTimer.current !== null) {
          window.clearTimeout(leaveTimer.current);
          leaveTimer.current = null;
        }
        setHovering(true);
      },
      onMouseLeave: () => {
        leaveTimer.current = window.setTimeout(() => setHovering(false), 220);
      }
    };
  }
  const leftRailExpanded = leftRailPinned || leftRailHovering;
  const rightRailExpanded = rightRailPinned || rightRailHovering;
  const [statsOpen, setStatsOpen] = useState(false);
  const [statsManuscript, setStatsManuscript] = useState(false);
  const [statsReportView, setStatsReportView] = useState<ManuscriptStatsView>("dialogue");
  const [statsCharacterRef, setStatsCharacterRef] = useState("");
  const [notesOpen, setNotesOpen] = useState(false);
  const [criticsSetupOpen, setCriticsSetupOpen] = useState(false);
  const [criticNotesOpen, setCriticNotesOpen] = useState(false);
  const [askPassageOpen, setAskPassageOpen] = useState(false);
  const [activePlaceholderId, setActivePlaceholderId] = useState<string | undefined>(undefined);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [progressOpen, setProgressOpen] = useState(false);
  const [illustrationLibraryOpen, setIllustrationLibraryOpen] = useState(false);
  const [illustrateOpen, setIllustrateOpen] = useState(false);
  const [illustratePrompt, setIllustratePrompt] = useState<string | null>(null);
  const [illustrateCopied, setIllustrateCopied] = useState(false);
  const illustrationStyles = useIllustrationStyles();
  const [backupOpen, setBackupOpen] = useState(false);
  const [backupNote, setBackupNote] = useState("");
  const [backupFilename, setBackupFilename] = useState("");
  const [backupSaving, setBackupSaving] = useState(false);
  const [backupError, setBackupError] = useState(false);
  const [coreSendState, setCoreSendState] = useState<"idle" | "sending" | "done" | "error">("idle");
  const [publishOpen, setPublishOpen] = useState(false);
  const [publishSaving, setPublishSaving] = useState(false);
  const [publishError, setPublishError] = useState(false);
  const [publishFilename, setPublishFilename] = useState("");
  const [publishFormat, setPublishFormat] = useState<"md" | "txt" | "rtf" | "odt" | "html" | "epub" | "pdf" | "idml">("md");
  const [publishParagraphStyle, setPublishParagraphStyle] = useState<ParagraphStyle>("spaced");
  const [findOpen, setFindOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [seriesImportOpen, setSeriesImportOpen] = useState(false);
  const [markerConvertOpen, setMarkerConvertOpen] = useState(false);
  const [proofreadOpen, setProofreadOpen] = useState(false);
  const [proofreadSetupOpen, setProofreadSetupOpen] = useState(false);
  const [developmentalOpen, setDevelopmentalOpen] = useState(false);
  const [developmentalSetupOpen, setDevelopmentalSetupOpen] = useState(false);
  const harperOn = useHarperPreference() && englishManuscript(book.prose_language);
  const harperDialect = harperDialectFor(book.prose_language);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [aiContextOpen, setAiContextOpen] = useState(false);
  const [askManuscriptOpen, setAskManuscriptOpen] = useState(false);
  const [findLaunch, setFindLaunch] = useState<FindLaunch>({});
  const [findKey, setFindKey] = useState(0);
  const [findHighlight, setFindHighlight] = useState<FindHighlight | null>(null);
  const [statsPassage, setStatsPassage] = useState<ManuscriptPassage>();
  const [lastJsonBackupAt, setLastJsonBackupAt] = useState(() => readLastJsonBackup(book.id));
  const [aiFree, setAiFree] = useState(readAiFreeMode);
  useEffect(() => subscribeAiFreeMode(setAiFree), []);
  const [highlightRare, setHighlightRare] = useState(false);
  const rareSupported = rareWordsSupported(book.prose_language);
  const rareActive = highlightRare && rareSupported;
  const [highlightTics, setHighlightTics] = useState(false);
  const [highlightFacts, setHighlightFacts] = useState(false);
  const [dragChapterId, setDragChapterId] = useState<string | null>(null);
  const [dropTarget, setDropTarget] = useState<{ id: string; after: boolean } | "end" | null>(null);
  const [continuesNotice, setContinuesNotice] = useState<string | null>(null);
  const [expandedBriefs, setExpandedBriefs] = useState<string[]>(() =>
    surface === "chapter" && chapterId ? [chapterId] : []
  );
  /**
   * Chapter settings and Scenes (the settings/scenes icon buttons on each row in the Chapters rail) used
   * to live inline above the prose, pushing it down whenever opened — Mats
   * wanted something that "lägger sig ovanpå manuskriptet" (lays on top of
   * the manuscript) instead, so both now open as a floating popover anchored
   * to the clicked icon's own position. The underlying Recast/Draft/Analyze
   * actions are bound to whichever chapter is "active" in the store
   * (chapterRef, not a parameter), so opening either popover for a row other
   * than the one currently open also switches to it — same chapter-open
   * behavior clicking the row itself already has, not a new side effect.
   */
  const [chapterPopover, setChapterPopover] = useState<
    { chapterId: string; kind: "settings" | "scenes"; x: number; y: number; maxHeight: number } | null
  >(null);
  const chapterPopoverRef = useRef<HTMLDivElement>(null);
  /**
   * A chapter whose summary was already written (by hand or a previous
   * Summarize) gets its new AI summary held here instead of saved outright
   * — Mats didn't want Summarize silently overwriting existing text. An
   * empty summary has nothing to lose, so that case still saves directly.
   */
  const [pendingSummaries, setPendingSummaries] = useState<Record<string, string>>({});
  useEffect(() => {
    if (!chapterPopover) return;
    function onPointer(event: MouseEvent) {
      if (chapterPopoverRef.current?.contains(event.target as Node)) return;
      setChapterPopover(null);
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setChapterPopover(null);
    }
    window.addEventListener("mousedown", onPointer);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("mousedown", onPointer);
      window.removeEventListener("keydown", onKey);
    };
  }, [chapterPopover]);
  function openChapterPopover(event: React.MouseEvent<HTMLButtonElement>, targetChapterId: string, kind: "settings" | "scenes") {
    const rect = event.currentTarget.getBoundingClientRect();
    if (onBoard) store.selectChapter(targetChapterId);
    else store.setChapterId(targetChapterId);
    // Anchoring at the clicked icon's own top can place the popover close
    // enough to the bottom of the viewport that a tall one (many scenes, a
    // start-image banner) has nowhere to grow — CSS's own max-height cap
    // (calc(100vh - 2rem)) doesn't know the popover's top offset, so it
    // can't shrink to match. Pull the top up to leave a minimum of room
    // below it, and cap the height to whatever's actually left at that
    // top, so the popover always ends up fully on screen and scrollable
    // within itself rather than running off the bottom edge.
    const margin = 16;
    const minBodyRoom = 200;
    const y = Math.min(rect.top, Math.max(margin, window.innerHeight - minBodyRoom - margin));
    const maxHeight = window.innerHeight - y - margin;
    setChapterPopover({ chapterId: targetChapterId, kind, x: rect.right + 10, y, maxHeight });
  }
  const dragChapterIdRef = useRef<string | null>(null);
  const names = entityLabels(book.facts, book.entity_kinds);
  const nameLinks = entityRefsAndLabels(book.facts, book.entity_kinds);
  const [openEntitySignal, setOpenEntitySignal] = useState<{ ref: string } | null>(null);
  const interviewPicture = store.interviewEntity ? picturesFor(book.media, store.interviewEntity.ref)[0] : undefined;
  const interviewThumb = interviewPicture?.thumbDataUrl;
  const interviewImage = interviewPicture?.imageDataUrl;
  // Story-time order, not manuscript order, so picking top-to-bottom follows
  // the plot's own chronology — matters for choosing where a fact from an
  // Interview actually becomes true (see setInterviewExtractPosition in
  // BookStore). Scenes are only listed for a chapter actually split into
  // 2+ of them — a plain chapter still renders as one flat option.
  const interviewExtractChapters = store.interviewEntity
    ? timelineEntries(book).map((entry) => {
        const chapter = book.chapters.find((c) => c.id === entry.chapterId);
        const scenes = chapter ? chapterScenes(chapter) : [];
        return {
          id: entry.chapterId,
          title: entry.chapterTitle.trim() || m.editor.untitled,
          scenes:
            scenes.length > 1
              ? scenes.map((scene, index) => ({
                  id: scene.id,
                  title: scene.title?.trim() || format(m.interview.extractSceneFallback, { index: index + 1 })
                }))
              : []
        };
      })
    : [];
  const pageText =
    onTimeline || onPlotlines || onMethod
      ? ""
      : onBrainstorm
        ? book.brainstorm
        : onSynopsis
          ? book.synopsis
          : chapter.prose;
  const notes = chapterFeedback?.chapterId === chapter.id ? chapterFeedback : null;
  const criticNotes = criticFeedback?.chapterId === chapter.id ? criticFeedback : null;
  const activeReaderAge =
    onBrainstorm || onSynopsis || onTimeline || onPlotlines || onMethod
      ? book.reader_age
      : resolveReader(book, chapter);
  const readerExtra = readerTuning(activeReaderAge).extraSyllables;
  const findCanvas =
    findHighlight && findHighlight.needle.trim()
      ? {
          findNeedle: findHighlight.needle,
          findFlags: findHighlight.flags,
          ...(findHighlight.activeStart !== undefined ? { findActiveStart: findHighlight.activeStart } : {})
        }
      : !findOpen && !onBrainstorm && !onSynopsis && statsPassage?.chapterId === chapter.id
        ? {
            findNeedle: statsPassage.text,
            findFlags: { matchCase: true, wholeWord: true },
            findActiveStart: statsPassage.start
          }
        : {};

  const partnerBusy = busy === "extend" || busy === "elaborate" || busy === "instruct" || busy === "brainstorm-chat";
  const jsonBackupDue = manuscriptNeedsJsonBackup(book.updated_at, lastJsonBackupAt);
  const canReorder = chapters.length > 1;

  function draggingChapterId(event?: React.DragEvent): string | null {
    const fromData = event?.dataTransfer.getData("text/plain") ?? "";
    return fromData || dragChapterIdRef.current || dragChapterId;
  }

  function stopChapterDrag() {
    dragChapterIdRef.current = null;
    setDragChapterId(null);
    setDropTarget(null);
  }

  function applyChapterMove(chapterIdToMove: string, toIndex: number) {
    if (!book) return;
    const { book: next, cleared } = moveChapter(book, chapterIdToMove, toIndex);
    if (next === book) return;
    void store.patchBook((current) => moveChapter(current, chapterIdToMove, toIndex).book);
    noteClearedContinues(cleared);
  }

  async function saveExport(kind: "md" | "txt" | "rtf" | "odt" | "html" | "epub" | "pdf" | "idml") {
    if (!book || publishSaving) return;
    const types = {
      md: "text/markdown", txt: "text/plain", rtf: "application/rtf",
      odt: "application/vnd.oasis.opendocument.text", html: "text/html",
      epub: "application/epub+zip", pdf: "application/pdf",
      idml: "application/vnd.adobe.indesign-idml-package"
    };
    setPublishSaving(true);
    setPublishError(false);
    try {
      const result = await downloadGeneratedBlob(ensureDownloadFilename(publishFilename, kind), types[kind], async () => {
        const packed = packManuscriptBackup(book);
        const doc = buildManuscriptExport(book, packed.note, packed.exportedAt);
        const fontOption = publishFontById(book.body_font);
        const plain = kind === "md" || kind === "txt";
        const embed = plain ? undefined : await loadPublishFontEmbed(book.body_font);
        const font = plain ? undefined : { name: fontOption.name, stack: fontOption.stack, ...(embed ? { embed } : {}) };
        let data: string | Uint8Array;
        if (kind === "md") data = formatManuscriptMarkdown(packed);
        else if (kind === "txt") data = formatExportPlainText(doc, publishParagraphStyle);
        else if (kind === "rtf") data = formatExportRtf(doc, font, publishParagraphStyle, book.body_font_weight, book.body_color_light);
        else if (kind === "odt") data = packOdt(doc, font, publishParagraphStyle, book.body_font_weight, book.body_color_light);
        else if (kind === "html") data = formatExportHtml(doc, font, publishParagraphStyle, book.body_font_weight, book.body_color_light);
        else if (kind === "epub") data = packEpub(doc, font, publishParagraphStyle, book.body_font_weight, book.body_color_light);
        else if (kind === "pdf") data = await packPdf(doc, font, publishParagraphStyle, book.body_font_weight, book.body_color_light);
        else data = await packIdml(doc, font, publishParagraphStyle, book.body_font_weight);
        return typeof data === "string"
          ? new Blob([data], { type: `${types[kind]};charset=utf-8` })
          : new Blob([new Uint8Array(data).buffer], { type: types[kind] });
      });
      if (result !== "cancelled") setPublishOpen(false);
    } catch {
      setPublishError(true);
    } finally {
      setPublishSaving(false);
    }
  }

  function openPublish() {
    if (!book) return;
    setBackupOpen(false);
    setProgressOpen(false);
    setFindOpen(false);
    setFindHighlight(null);
    setIllustrationLibraryOpen(false);
    setIllustrateOpen(false);
    setPublishFilename(manuscriptExportBasename(book));
    setPublishError(false);
    setPublishOpen(true);
    // Pre-warm for speed; the save picker no longer depends on this finishing.
    void loadPublishFontEmbed(book.body_font).catch(() => {});
  }

  function openProgress() {
    setBackupOpen(false);
    setPublishOpen(false);
    setFindOpen(false);
    setFindHighlight(null);
    setIllustrationLibraryOpen(false);
    setIllustrateOpen(false);
    setProgressOpen(true);
  }

  function openAiContext() {
    setBackupOpen(false);
    setPublishOpen(false);
    setFindOpen(false);
    setFindHighlight(null);
    setIllustrationLibraryOpen(false);
    setIllustrateOpen(false);
    setProgressOpen(false);
    setAiContextOpen(true);
  }

  function openAskManuscript() {
    setBackupOpen(false);
    setPublishOpen(false);
    setFindOpen(false);
    setFindHighlight(null);
    setIllustrationLibraryOpen(false);
    setIllustrateOpen(false);
    setProgressOpen(false);
    setAskManuscriptOpen(true);
  }

  function openFind() {
    setBackupOpen(false);
    setPublishOpen(false);
    setProgressOpen(false);
    setBrainstormChatOpen(false);
    store.closeBrainstormChat();
    setStatsOpen(false);
    setNotesOpen(false);
    setIllustrationLibraryOpen(false);
    setIllustrateOpen(false);
    if (findOpen) {
      setFindOpen(false);
      setFindHighlight(null);
      return;
    }
    setFindLaunch({ needle: selectedFindNeedle() });
    setFindKey((n) => n + 1);
    setFindOpen(true);
  }

  function openProofread() {
    setBackupOpen(false);
    setPublishOpen(false);
    setProgressOpen(false);
    setBrainstormChatOpen(false);
    store.closeBrainstormChat();
    setStatsOpen(false);
    setNotesOpen(false);
    setFindOpen(false);
    setFindHighlight(null);
    setBoardOpen(false);
    dismissDevelopmental();
    setProofreadOpen(true);
    if (!book?.proofread) setProofreadSetupOpen(true);
  }

  function dismissProofread() {
    if (busy === "proofread") return;
    setProofreadOpen(false);
    setProofreadSetupOpen(false);
  }

  function openDevelopmental() {
    setBackupOpen(false);
    setPublishOpen(false);
    setProgressOpen(false);
    setBrainstormChatOpen(false);
    store.closeBrainstormChat();
    setStatsOpen(false);
    setNotesOpen(false);
    setFindOpen(false);
    setFindHighlight(null);
    setBoardOpen(false);
    dismissProofread();
    setDevelopmentalOpen(true);
    if (!book?.developmental) setDevelopmentalSetupOpen(true);
  }

  function dismissDevelopmental() {
    if (busy === "developmental") return;
    setDevelopmentalOpen(false);
    setDevelopmentalSetupOpen(false);
  }

  function openSettings() {
    dismissProofread();
    setBoardOpen(false);
    setSettingsOpen(true);
  }

  function findPhrase(phrase: string) {
    const trimmed = phrase.trim();
    if (!trimmed) return;
    setBackupOpen(false);
    setPublishOpen(false);
    setProgressOpen(false);
    setBrainstormChatOpen(false);
    store.closeBrainstormChat();
    setNotesOpen(false);
    setStatsOpen(false);
    setFindLaunch({
      needle: trimmed,
      here: true,
      wholeWord: !/\s/.test(trimmed)
    });
    setFindKey((n) => n + 1);
    setFindOpen(true);
  }

  const onFindHighlight = useCallback((query: FindHighlight | null) => {
    setFindHighlight(query);
  }, []);

  function revealFind(occurrence: FindOccurrence) {
    setBoardOpen(false);
    if (occurrence.field === "brainstorm") store.showBrainstorm();
    else if (occurrence.field === "synopsis") store.showSynopsis();
    else if (occurrence.chapterId) store.setChapterId(occurrence.chapterId);
  }

  function openBoard() {
    setBoardOpen(true);
    if (!chapterId && chapters[0]) store.selectChapter(chapters[0].id);
  }

  function openChapterFromBoard(id: string) {
    setBoardOpen(false);
    store.setChapterId(id);
  }

  function noteClearedContinues(cleared: { title: string; fromTitle: string }[]) {
    if (cleared.length === 0) {
      setContinuesNotice(null);
      return;
    }
    setContinuesNotice(
      cleared
        .map((item) =>
          format(m.editor.continuesCleared, {
            title: item.title.trim() || m.editor.untitled,
            from: item.fromTitle.trim() || m.editor.untitled
          })
        )
        .join(" ")
    );
  }

  useEffect(() => {
    if (!maximized) return;
    function onKey(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      if (document.querySelector(".edit-overlay")) return;
      setMaximized(false);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [maximized]);

  useEffect(() => {
    if (busy === "proofread") setProofreadOpen(true);
  }, [busy]);

  useEffect(() => {
    // Only barge in front of whatever surface you land on when a pass is actually mid-flight.
    // A merely paused one stays closed until you reopen it yourself from the rail button.
    setProofreadOpen(book.proofread?.status === "running");
  }, [book.id]);

  useEffect(() => {
    if (!backupOpen && !publishOpen && !findOpen && !illustrateOpen && !importOpen && !seriesImportOpen && !markerConvertOpen) return;
    function onKey(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      setBackupOpen(false);
      setPublishOpen(false);
      setFindOpen(false);
      setFindHighlight(null);
      setIllustrateOpen(false);
      setImportOpen(false);
      setSeriesImportOpen(false);
      setMarkerConvertOpen(false);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [backupOpen, publishOpen, findOpen, illustrateOpen, importOpen, seriesImportOpen, markerConvertOpen]);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (!(event.ctrlKey || event.metaKey) || !event.shiftKey) return;
      if (event.key !== "f" && event.key !== "F") return;
      event.preventDefault();
      openFind();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [findOpen]);

  useEffect(() => {
    setLastJsonBackupAt(readLastJsonBackup(book.id));
  }, [book.id]);

  useEffect(() => {
    setNotesOpen(false);
  }, [chapter.id]);

  return (
    <div className={maximized ? "editor is-maximized" : "editor"}>
      <header className="editor-top">
        <input
          className="title-input"
          value={book.title}
          onChange={(event) => void store.patchBook((current) => ({ ...current, title: event.target.value }))}
          aria-label={m.editor.manuscriptTitle}
        />
        <LanguageSwitcher
          book={book}
          summaries={store.summaries}
          busy={busy !== null}
          onOpenBook={(id) => void store.openBook(id)}
          onCreate={(language) => void store.newLanguageVersion(language)}
        />
        <div className="editor-top-divider" />
        <div className="editor-top-tabs">
          <button
            type="button"
            className={onBrainstorm && !onBoard ? "editor-top-tab is-active" : "editor-top-tab"}
            onClick={() => {
              dismissProofread();
              setBoardOpen(false);
              store.showBrainstorm();
            }}
          >
            {m.editor.brainstorm}
          </button>
          <button
            type="button"
            className={onSynopsis && !onBoard ? "editor-top-tab is-active" : "editor-top-tab"}
            onClick={() => {
              dismissProofread();
              setBoardOpen(false);
              store.showSynopsis();
            }}
          >
            {m.editor.synopsis}
          </button>
          <button
            type="button"
            className={onMethod && !onBoard ? "editor-top-tab is-active" : "editor-top-tab"}
            onClick={() => {
              dismissProofread();
              setBoardOpen(false);
              store.showMethod();
            }}
          >
            {m.method.nav}
          </button>
          <button
            type="button"
            className={onBoard ? "editor-top-tab is-active" : "editor-top-tab"}
            onClick={() => {
              dismissProofread();
              openBoard();
            }}
          >
            {m.editor.briefs}
          </button>
          <button
            type="button"
            className={(onTimeline || onPlotlines) && !onBoard ? "editor-top-tab is-active" : "editor-top-tab"}
            onClick={() => {
              dismissProofread();
              setBoardOpen(false);
              store.showTimeline();
            }}
          >
            {m.timeline.nav}
          </button>
        </div>
        <div className="model-fields">
          <TopMenu label={m.editor.archiveNav}>
            <button
              type="button"
              role="menuitem"
              className={jsonBackupDue ? "app-top-menu-item backup-cue is-due" : "app-top-menu-item backup-cue"}
              title={jsonBackupDue ? m.editor.backupDueTitle : m.editor.backupTitle}
              onClick={() => {
                setPublishOpen(false);
                setProgressOpen(false);
                setFindOpen(false);
                setFindHighlight(null);
                setBackupNote("");
                setBackupFilename(manuscriptBackupBasename(book));
                setBackupError(false);
                setCoreSendState("idle");
                setBackupOpen(true);
              }}
            >
              {jsonBackupDue ? m.editor.backupDue : m.editor.backup}
            </button>
            <button
              type="button"
              role="menuitem"
              className="app-top-menu-item"
              title={m.editor.appExportTitle}
              onClick={async () => {
                try {
                  const packed = packManuscriptExport(book, undefined, store.seriesFacts);
                  await downloadJson(manuscriptAppExportFilename(book, packed.exportedAt), packed);
                } catch {
                  window.alert(m.common.fileSaveError);
                }
              }}
            >
              {m.editor.appExport}
            </button>
            <button
              type="button"
              role="menuitem"
              className="app-top-menu-item"
              onClick={() => {
                setPublishOpen(false);
                setFindOpen(false);
                setFindHighlight(null);
                setImportOpen(true);
              }}
            >
              {m.bible.importLoreNav}
            </button>
            <button
              type="button"
              role="menuitem"
              className="app-top-menu-item"
              onClick={() => {
                setPublishOpen(false);
                setFindOpen(false);
                setFindHighlight(null);
                setSeriesImportOpen(true);
              }}
            >
              {m.bible.importSeriesNav}
            </button>
            <div className="app-top-menu-divider" />
            <button
              type="button"
              role="menuitem"
              className={publishOpen ? "app-top-menu-item is-on" : "app-top-menu-item"}
              onClick={openPublish}
            >
              {m.editor.publish}
            </button>
          </TopMenu>
          <TopMenu label={m.editor.toolsNav}>
            <button
              type="button"
              role="menuitem"
              className="app-top-menu-item"
              onClick={() => {
                setPublishOpen(false);
                setFindOpen(false);
                setFindHighlight(null);
                setMarkerConvertOpen(true);
              }}
            >
              {m.markerConvert.nav}
            </button>
            <button
              type="button"
              role="menuitem"
              className={askManuscriptOpen ? "app-top-menu-item is-on" : "app-top-menu-item"}
              onClick={openAskManuscript}
              disabled={aiFree}
              title={aiFree ? m.editor.aiFreeModeDisabledHint : undefined}
            >
              {m.askManuscript.nav}
            </button>
            <button
              type="button"
              role="menuitem"
              className={proofreadOpen || busy === "proofread" ? "app-top-menu-item is-on" : "app-top-menu-item"}
              onClick={openProofread}
              disabled={(busy !== null && busy !== "proofread") || aiFree}
              title={aiFree ? m.editor.aiFreeModeDisabledHint : undefined}
            >
              {m.editor.proofread}
            </button>
            <button
              type="button"
              role="menuitem"
              className={developmentalOpen || busy === "developmental" ? "app-top-menu-item is-on" : "app-top-menu-item"}
              onClick={openDevelopmental}
              disabled={(busy !== null && busy !== "developmental") || aiFree}
              title={aiFree ? m.editor.aiFreeModeDisabledHint : undefined}
            >
              {m.developmental.action}
            </button>
            <button
              type="button"
              role="menuitem"
              className={aiContextOpen ? "app-top-menu-item is-on" : "app-top-menu-item"}
              onClick={openAiContext}
            >
              {m.aiContext.trigger}
            </button>
          </TopMenu>
          <button
            type="button"
            className={settingsOpen ? "text-button theme-toggle is-on" : "text-button theme-toggle"}
            onClick={openSettings}
          >
            {m.editor.settings}
          </button>
          <div className="find-anchor">
            <button
              type="button"
              className={findOpen ? "text-button theme-toggle is-on" : "text-button theme-toggle"}
              aria-expanded={findOpen}
              aria-controls="find-panel"
              onClick={openFind}
            >
              {m.find.action}
            </button>
            {findOpen ? (
              <FindReplaceCard
                key={findKey}
                book={book}
                surface={surface}
                chapterId={chapterId}
                pageText={pageText}
                names={names}
                launch={findLaunch}
                disabled={busy !== null}
                onHighlight={onFindHighlight}
                onReveal={revealFind}
                onReplace={(mutate) => void store.patchBook(mutate)}
                onClose={() => {
                  setFindOpen(false);
                  setFindHighlight(null);
                }}
              />
            ) : null}
          </div>
        </div>
      </header>

      {!error && !ollamaError && !aiFree && (connection.kind === "unreachable" || connection.kind === "no-models") ? (
        <p className="banner banner-notice" role="status">
          <span>{connection.kind === "no-models" ? m.editor.noModelsNotice : m.editor.noLocalAiNotice}</span>
          <button type="button" className="text-button" onClick={() => void store.checkConnection()}>
            {m.editor.connectionCheckAgain}
          </button>
          <button type="button" className="text-button" onClick={() => openGuide("no-model")}>
            {m.guide.fromErrorLink}
          </button>
        </p>
      ) : null}
      {(error || (ollamaError && !aiFree)) && (
        <p className="banner" role="status">
          {translateError(error ?? ollamaError ?? "", m)}
          {([STORE_ERROR.noModel, STORE_ERROR.ollamaOrigins, STORE_ERROR.serverUrlMissing] as string[]).includes(
            error ?? ollamaError ?? ""
          ) ? (
            <button type="button" className="text-button" onClick={() => openGuide("no-model")}>
              {m.guide.fromErrorLink}
            </button>
          ) : null}
        </p>
      )}
      {continuesNotice ? (
        <p className="banner banner-notice" role="status">
          <span>{continuesNotice}</span>
          <button type="button" className="text-button" onClick={() => setContinuesNotice(null)}>
            {m.common.close}
          </button>
        </p>
      ) : null}

      <div
        className={[
          "editor-body",
          leftRailExpanded ? "" : "is-left-collapsed",
          rightRailExpanded ? "" : "is-right-collapsed"
        ]
          .filter(Boolean)
          .join(" ")}
        style={{ "--rail-left-w": `${leftRailWidth}px`, "--rail-right-w": `${rightRailWidth}px` } as React.CSSProperties}
      >
        <aside
          className={[
            "rail",
            "rail-left",
            leftRailExpanded ? "" : "is-collapsed",
            !leftRailPinned && leftRailHovering ? "is-floating" : ""
          ]
            .filter(Boolean)
            .join(" ")}
          {...railHoverHandlers(leftRailLeaveTimer, setLeftRailHovering)}
        >
          <button
            type="button"
            className="icon-button rail-pin"
            title={leftRailPinned ? m.editor.unpinPanel : m.editor.pinPanel}
            aria-label={leftRailPinned ? m.editor.unpinPanel : m.editor.pinPanel}
            aria-pressed={leftRailPinned}
            onClick={() => setLeftRailPinned((on) => !on)}
          >
            {leftRailPinned ? "📌" : "📍"}
          </button>
          {leftRailPinned ? (
            <div
              className={["rail-resize-handle", leftRailResizing ? "is-dragging" : ""]
                .filter(Boolean)
                .join(" ")}
              onPointerDown={(event) =>
                startRailResize(
                  event,
                  leftRailWidth,
                  setLeftRailWidth,
                  setLeftRailResizing,
                  RAIL_LEFT_WIDTH_MIN,
                  RAIL_LEFT_WIDTH_MAX,
                  1
                )
              }
              role="separator"
              aria-orientation="vertical"
              aria-label={m.editor.resizePanel}
            />
          ) : null}
          <div className="rail-head">
            <span className="rail-head-title">
              <h2>{m.editor.chapters}</h2>
              <GuideHelpButton
                anchor="chapters"
                ariaLabel={format(m.guide.helpFor, { topic: m.editor.chapters })}
              />
            </span>
            <button type="button" className="text-button" onClick={() => void store.patchBook(addChapter)}>
              {m.editor.add}
            </button>
          </div>
          <ChapterStrandOverlay
            chapters={chapters}
            selectedId={surface === "chapter" || onBoard ? chapterId : null}
            layoutKey={`${expandedBriefs.join(",")}:${chapters
              .map((item) => `${item.id}:${item.continues_from ?? ""}:${item.sequence_index}`)
              .join("|")}`}
          >
          <ol
            className="chapter-list"
            aria-label={m.editor.reorderChapters}
            onDragOver={(event) => {
              if (!canReorder || !dragChapterIdRef.current) return;
              event.preventDefault();
              event.dataTransfer.dropEffect = "move";
              if (event.target === event.currentTarget && dropTarget !== "end") setDropTarget("end");
            }}
            onDrop={(event) => {
              event.preventDefault();
              const fromId = draggingChapterId(event);
              stopChapterDrag();
              if (!fromId) return;
              applyChapterMove(fromId, chapters.length - 1);
            }}
          >
            {chapters.map((item, index) => {
              const cue = craftCue(book, item, m);
              const continues = continuesCue(chapters, item, m);
              const selected = item.id === chapterId && (surface === "chapter" || onBoard);
              const briefOpen = expandedBriefs.includes(item.id);
              const briefId = `chapter-brief-${item.id}`;
              const dropAfterEnd = dropTarget === "end" && index === chapters.length - 1;
              const rowDrop =
                dropTarget && dropTarget !== "end" && dropTarget.id === item.id && dragChapterId !== item.id
                  ? dropTarget
                  : null;
              const rowClass = [
                briefOpen ? "is-open" : "",
                dragChapterId === item.id ? "is-dragging" : "",
                dropAfterEnd || rowDrop?.after ? "is-drop-after" : "",
                rowDrop && !rowDrop.after ? "is-drop-before" : ""
              ]
                .filter(Boolean)
                .join(" ");
              const briefTitle = item.title.trim() || m.editor.untitled;
              return (
              <li
                key={item.id}
                {...(rowClass ? { className: rowClass } : {})}
                onDragOver={(event) => {
                  if (!canReorder || !dragChapterIdRef.current) return;
                  event.preventDefault();
                  event.stopPropagation();
                  event.dataTransfer.dropEffect = "move";
                  const rect = event.currentTarget.getBoundingClientRect();
                  const after = event.clientY > rect.top + rect.height / 2;
                  if (
                    dropTarget === "end" ||
                    dropTarget?.id !== item.id ||
                    dropTarget.after !== after
                  ) {
                    setDropTarget({ id: item.id, after });
                  }
                }}
                onDragLeave={(event) => {
                  if (event.currentTarget.contains(event.relatedTarget as Node | null)) return;
                  if (dropTarget !== "end" && dropTarget?.id === item.id) setDropTarget(null);
                }}
                onDrop={(event) => {
                  event.preventDefault();
                  event.stopPropagation();
                  const fromId = draggingChapterId(event);
                  const rect = event.currentTarget.getBoundingClientRect();
                  const after = event.clientY > rect.top + rect.height / 2;
                  const fromIndex = chapters.findIndex((chapter) => chapter.id === fromId);
                  stopChapterDrag();
                  if (!fromId || fromIndex < 0) return;
                  applyChapterMove(fromId, reorderDropIndex(fromIndex, index, after));
                }}
              >
                <button
                  type="button"
                  className={selected ? "chapter-item is-active" : "chapter-item"}
                  data-chapter-id={item.id}
                  {...(canReorder ? { draggable: true } : {})}
                  onDragStart={(event) => {
                    if (!canReorder) return;
                    event.dataTransfer.setData("text/plain", item.id);
                    event.dataTransfer.effectAllowed = "move";
                    dragChapterIdRef.current = item.id;
                    setDragChapterId(item.id);
                  }}
                  onDragEnd={() => {
                    stopChapterDrag();
                  }}
                  onKeyDown={(event) => {
                    if (!canReorder || (!event.altKey && !event.metaKey)) return;
                    if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
                    event.preventDefault();
                    const toIndex = event.key === "ArrowUp" ? index - 1 : index + 1;
                    if (toIndex < 0 || toIndex >= chapters.length) return;
                    applyChapterMove(item.id, toIndex);
                  }}
                  onClick={() => {
                    dismissProofread();
                    if (onBoard) store.selectChapter(item.id);
                    else store.setChapterId(item.id);
                    setExpandedBriefs((ids) => (ids.includes(item.id) ? ids : [...ids, item.id]));
                  }}
                >
                  <span className="chapter-index">{item.sequence_index + 1}</span>
                  <span className="chapter-name">
                    <span className="chapter-name-text">{item.title.trim() || m.editor.untitled}</span>
                    {cue ||
                    (item.voice !== undefined && item.voice.trim()) ||
                    item.reader_age !== undefined ||
                    continues ||
                    (item.placeholders?.length ?? 0) > 0 ? (
                      <span className="chapter-cues">
                        {cue ? <span className="chapter-cue">{cue}</span> : null}
                        {item.voice !== undefined && item.voice.trim() ? <span className="chapter-cue">{m.editor.voiceCue}</span> : null}
                        {item.reader_age !== undefined ? <span className="chapter-cue">{m.editor.readerCue}</span> : null}
                        {continues ? <span className="chapter-cue">{continues}</span> : null}
                        {(item.placeholders?.length ?? 0) > 0 ? (
                          <span className="chapter-cue-dot" title={m.editor.placeholdersCue} aria-label={m.editor.placeholdersCue} />
                        ) : null}
                      </span>
                    ) : null}
                  </span>
                </button>
                <div className="chapter-row-tools">
                  <button
                    type="button"
                    className="icon-button chapter-brief-toggle"
                    aria-expanded={briefOpen}
                    aria-controls={briefId}
                    aria-label={format(briefOpen ? m.editor.hideBrief : m.editor.showBrief, { title: briefTitle })}
                    onClick={() =>
                      setExpandedBriefs((ids) =>
                        ids.includes(item.id) ? ids.filter((id) => id !== item.id) : [...ids, item.id]
                      )
                    }
                  >
                    <span className="chevron" aria-hidden="true">
                      ▾
                    </span>
                  </button>
                  <button
                    type="button"
                    className="icon-button"
                    aria-label={format(m.editor.chapterSettingsFor, { title: briefTitle })}
                    aria-haspopup="dialog"
                    aria-expanded={chapterPopover?.chapterId === item.id && chapterPopover.kind === "settings"}
                    onClick={(event) => openChapterPopover(event, item.id, "settings")}
                  >
                    {SETTINGS_ICON}
                  </button>
                  <button
                    type="button"
                    className="icon-button"
                    aria-label={format(m.editor.scenesFor, { title: briefTitle })}
                    aria-haspopup="dialog"
                    aria-expanded={chapterPopover?.chapterId === item.id && chapterPopover.kind === "scenes"}
                    onClick={(event) => openChapterPopover(event, item.id, "scenes")}
                  >
                    {SCENES_ICON}
                  </button>
                  {chapters.length > 1 ? (
                    <button
                      type="button"
                      className="icon-button"
                      aria-label={format(m.editor.removeChapter, {
                        title: item.title || m.editor.removeChapterFallback
                      })}
                      onClick={() => {
                        const title = item.title.trim() || m.editor.untitled;
                        const relatedFacts = lockedFactsFromChapter(book.facts, item.id).length;
                        const message =
                          relatedFacts > 0
                            ? `${format(m.editor.discardChapterConfirm, { title })}\n\n${count(relatedFacts, m.editor.chapterFactsNote)}`
                            : format(m.editor.discardChapterConfirm, { title });
                        if (!window.confirm(message)) return;
                        const remaining = chapters.filter((entry) => entry.id !== item.id);
                        const fallback = remaining[0]?.id;
                        void store.patchBook((current) => discardChapter(current, item.id)).then(() => {
                          if (item.id === chapterId && fallback) store.setChapterId(fallback);
                        });
                      }}
                    >
                      {TRASH_ICON}
                    </button>
                  ) : null}
                </div>
                {briefOpen ? (
                  <div className="chapter-brief">
                    <ChapterBriefCopy
                      id={briefId}
                      value={item.brief}
                      placeholder={m.editor.briefPlaceholder}
                      label={m.editor.chapterBrief}
                      onCommit={(brief) =>
                        void store.patchBook((current) => updateChapter(current, item.id, { brief }))
                      }
                    />
                    <ChapterBriefCopy
                      id={`chapter-summary-${item.id}`}
                      value={item.summary}
                      placeholder={m.editor.summaryPlaceholder}
                      label={m.editor.chapterSummary}
                      onCommit={(summary) => {
                        void store.patchBook((current) => updateChapter(current, item.id, { summary }));
                        setPendingSummaries((pending) => {
                          const { [item.id]: _discard, ...rest } = pending;
                          return rest;
                        });
                      }}
                    />
                    <div className="chapter-brief-actions">
                      <button
                        type="button"
                        className="chapter-brief-action"
                        title={aiFree ? m.editor.aiFreeModeDisabledHint : m.editor.extractBriefFactsHint}
                        disabled={busy !== null || !item.brief.trim() || aiFree}
                        onClick={() => void store.extractBrief(item.id)}
                      >
                        {busy === "extract-brief" ? m.editor.extracting : m.editor.extractBriefFacts}
                      </button>
                      <button
                        type="button"
                        className="chapter-brief-action"
                        title={aiFree ? m.editor.aiFreeModeDisabledHint : m.editor.summarizeChapterHint}
                        disabled={busy !== null || !item.prose.trim() || aiFree}
                        onClick={async () => {
                          const suggestion = await store.summarizeChapter(item.id);
                          if (suggestion === undefined) return;
                          setPendingSummaries((pending) => ({ ...pending, [item.id]: suggestion }));
                        }}
                      >
                        {busy === "summarize" ? m.editor.summarizing : m.editor.summarizeChapterAction}
                      </button>
                    </div>
                    {pendingSummaries[item.id] !== undefined ? (
                      <div className="chapter-summary-suggestion">
                        <p className="quiet chapter-summary-suggestion-label">{m.editor.summarizeSuggestionLabel}</p>
                        <p className="chapter-summary-suggestion-text">{pendingSummaries[item.id]}</p>
                        <div className="chapter-brief-actions">
                          <button
                            type="button"
                            className="chapter-brief-action"
                            onClick={() => {
                              const suggestion = pendingSummaries[item.id]!;
                              void store.patchBook((current) => updateChapter(current, item.id, { summary: suggestion }));
                              setPendingSummaries((pending) => {
                                const { [item.id]: _discard, ...rest } = pending;
                                return rest;
                              });
                            }}
                          >
                            {m.editor.applySummarySuggestion}
                          </button>
                          <button
                            type="button"
                            className="chapter-brief-action"
                            onClick={() =>
                              setPendingSummaries((pending) => {
                                const { [item.id]: _discard, ...rest } = pending;
                                return rest;
                              })
                            }
                          >
                            {m.editor.rejectSummarySuggestion}
                          </button>
                        </div>
                      </div>
                    ) : null}
                  </div>
                ) : null}
              </li>
              );
            })}
          </ol>
          </ChapterStrandOverlay>
          {discarded.length > 0 ? (
            <>
              <div className="rail-head">
                <h2>{m.editor.discardedChapters}</h2>
              </div>
              <ul className="chapter-list discarded-list">
                {discarded.map((item) => {
                  const title = item.title.trim() || m.editor.untitled;
                  return (
                    <li key={item.id}>
                      <span className="discarded-name">{title}</span>
                      <div className="chapter-row-tools">
                        <button
                          type="button"
                          className="text-button"
                          aria-label={format(m.editor.restoreChapter, { title })}
                          onClick={() => void store.patchBook((current) => restoreChapter(current, item.id))}
                        >
                          {m.editor.restoreDiscarded}
                        </button>
                        <button
                          type="button"
                          className="icon-button"
                          aria-label={format(m.editor.throwAwayChapter, { title })}
                          onClick={() => {
                            const relatedFacts = lockedFactsFromChapter(book.facts, item.id).length;
                            const message =
                              relatedFacts > 0
                                ? `${format(m.editor.throwAwayConfirm, { title })}\n\n${count(relatedFacts, m.editor.chapterFactsNote)}`
                                : format(m.editor.throwAwayConfirm, { title });
                            if (!window.confirm(message)) return;
                            void store.patchBook((current) => removeChapter(current, item.id));
                          }}
                        >
                          ×
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </>
          ) : null}
          <button type="button" className="text-button theme-toggle progress-footer" onClick={openProgress}>
            {goalPace
              ? format(m.progress.percentComplete, { percent: goalPace.percent })
              : `${count(currentWords, m.stats.wordsShort)} · ${m.progress.setGoal}`}
          </button>
        </aside>

        {onBoard ? (
          <DispositionBoard
            book={book}
            chapters={chapters}
            chapterId={chapterId}
            footActions={<MaximizeButton maximized={maximized} onToggle={() => setMaximized((on) => !on)} />}
            onSelect={store.selectChapter}
            onOpen={openChapterFromBoard}
            onMoved={noteClearedContinues}
            onPatch={(mutate) => void store.patchBook(mutate)}
          />
        ) : onBrainstorm ? (
          <BrainstormBoard
            book={book}
            busy={busy !== null}
            footActions={
              <>
                <StatsTrigger
                  words={countWords(book.brainstorm)}
                  highlighting={rareActive}
                  rareUnavailable={!rareSupported}
                  onToggleHighlight={() => {
                    setHighlightRare((on) => !on);
                    setHighlightTics(false);
                  }}
                  ticsHighlighting={highlightTics}
                  onToggleTics={() => {
                    setHighlightTics((on) => !on);
                    setHighlightRare(false);
                  }}
                />
                <MaximizeButton maximized={maximized} onToggle={() => setMaximized((on) => !on)} />
              </>
            }
            extraActions={
              <>
                <StatsButton onOpen={() => setStatsOpen(true)} />
                {partnerBusy ? (
                  <button type="button" onClick={store.stopDraft}>
                    {m.common.stop}
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setBrainstormChatOpen(true);
                        store.startBrainstormChat();
                      }}
                      disabled={busy !== null || aiFree}
                      title={aiFree ? m.editor.aiFreeModeDisabledHint : undefined}
                    >
                      {m.editor.brainstormChat}
                    </button>
                    <button type="button" onClick={store.showSynopsis} disabled={busy !== null}>
                      {m.editor.openSynopsis}
                    </button>
                  </>
                )}
              </>
            }
            onPatch={(mutate) => void store.patchBook(mutate)}
            onSend={() => void store.sendBrainstormToSynopsis()}
            onExtractFacts={(noteId) => void store.extractBrainstormNote(noteId)}
          >
            {brainstormChatOpen ? (
              <BrainstormChatCard
                history={store.brainstormChatHistory}
                busy={busy === "brainstorm-chat"}
                blocked={(busy !== null && busy !== "brainstorm-chat") || aiFree}
                error={busy === "brainstorm-chat" ? null : error ? translateError(error, m) : ollamaError ? translateError(ollamaError, m) : null}
                onAsk={(message) => void store.askBrainstormChat(message)}
                onAddToNotes={(text) => void store.patchBook((current) => addBrainstormNote(current, { text }))}
                onClose={() => {
                  setBrainstormChatOpen(false);
                  store.closeBrainstormChat();
                }}
              />
            ) : null}
          </BrainstormBoard>
        ) : onTimeline || onPlotlines ? (
          <TimelineBoardPanel
            columns={timelineBoardColumns(book)}
            plotlines={book.plotlines}
            onSetStoryTime={(chapterIdToPatch, text) =>
              void store.patchBook((current) =>
                updateChapter(current, chapterIdToPatch, { story_time: text.trim() === "" ? undefined : text })
              )
            }
            onMove={(chapterIdToMove, direction) =>
              void store.patchBook((current) => moveStoryTimeOrder(current, chapterIdToMove, direction))
            }
            onToggle={(chapterIdToMark, plotlineId) =>
              void store.patchBook((current) => toggleChapterPlotline(current, chapterIdToMark, plotlineId))
            }
            onAddPlotline={(title) => void store.patchBook((current) => addPlotline(current, title))}
            onUpdatePlotline={(plotlineId, patch) =>
              void store.patchBook((current) => updatePlotline(current, plotlineId, patch))
            }
            onRemovePlotline={(plotlineId) => void store.patchBook((current) => removePlotline(current, plotlineId))}
            onJumpToChapter={store.setChapterId}
          />
        ) : onMethod ? (
          <DevelopmentMethodPanel
            developmentMethod={book.development_method}
            busy={busy === "develop" || aiFree}
            suggestion={store.developSuggestion}
            onUseMethod={(id) => void store.setDevelopmentMethod(id)}
            onNoMethod={() => void store.setDevelopmentMethod(null)}
            onAssist={(step, draft) => void store.developExpand(step, draft)}
            onDismissSuggestion={store.dismissDevelopSuggestion}
            onSendToSynopsis={(text) => void store.liftToSynopsis(text)}
            onOpenPlotlines={() => {
              setBoardOpen(false);
              store.showPlotlines();
            }}
          />
        ) : onGuide ? (
          <GuidePanel scrollTo={guideAnchor} />
        ) : onSynopsis ? (
          <main
            className={`manuscript manuscript-inset${manuscriptBackgroundClassName(book.editor_background)}`}
            style={manuscriptBackgroundStyle(book.editor_background)}
          >
            <h1 className="chapter-title">{m.editor.synopsis}</h1>
            <p className="synopsis-lede">{m.editor.synopsisLede}</p>
            <ProseCanvas
              proofDocument={harperOn ? JSON.stringify([book.id, "synopsis"]) : undefined}
              proofDialect={harperDialect}
              value={book.synopsis}
              onChange={(next) => void store.patchBook((current) => ({ ...current, synopsis: next }))}
              formatting={book.synopsis_formatting ?? []}
              onFormatChange={(next) => void store.patchBook((current) => ({ ...current, synopsis_formatting: next }))}
              onToggleFormat={(span, style) =>
                void store.patchBook((current) => ({
                  ...current,
                  synopsis_formatting: toggleFormatting(current.synopsis_formatting ?? [], span, style)
                }))
              }
              placeholder={m.editor.synopsisPlaceholder}
              disabled={busy !== null}
              highlightRare={rareActive}
              highlightTics={highlightTics}
              highlightFacts={highlightFacts}
              names={names}
              nameLinks={nameLinks}
              onJumpToEntity={(ref) => setOpenEntitySignal({ ref })}
              {...(readerExtra !== undefined ? { extraSyllables: readerExtra } : {})}
              {...findCanvas}
              onSuggestAlternatives={(args) => store.suggestAlternatives(args)}
              onExtend={(span) => void store.rewriteSpan({ target: "synopsis", mode: "extend", span })}
              onElaborate={(span) => void store.rewriteSpan({ target: "synopsis", mode: "elaborate", span })}
              onInstruct={(span, instruction) =>
                void store.rewriteSpan({ target: "synopsis", mode: "instruct", span, instruction })
              }
              rewriteWho={rewriteWhoFrom(book)}
              aside={<ModelAsideCallout asides={modelAsides} onDismiss={store.dismissModelAside} />}
            />
            <footer className="manuscript-foot">
              <div className="manuscript-foot-inner">
                <StatsTrigger
                  words={countWords(book.synopsis)}
                  highlighting={rareActive}
                  rareUnavailable={!rareSupported}
                  onToggleHighlight={() => {
                    setHighlightRare((on) => !on);
                    setHighlightTics(false);
                    setHighlightFacts(false);
                  }}
                  ticsHighlighting={highlightTics}
                  onToggleTics={() => {
                    setHighlightTics((on) => !on);
                    setHighlightRare(false);
                    setHighlightFacts(false);
                  }}
                  factsHighlighting={highlightFacts}
                  onToggleFacts={() => {
                    setHighlightFacts((on) => !on);
                    setHighlightRare(false);
                    setHighlightTics(false);
                  }}
                />
                <div className="actions">
                  <MaximizeButton maximized={maximized} onToggle={() => setMaximized((on) => !on)} />
                  <StatsButton onOpen={() => setStatsOpen(true)} />
                  {busy === "extend" || busy === "elaborate" || busy === "instruct" ? (
                    <button type="button" onClick={store.stopDraft}>
                      {m.common.stop}
                    </button>
                  ) : (
                    <>
                      <button
                        type="button"
                        title={m.editor.extractSynopsisFactsHint}
                        disabled={busy !== null || !book.synopsis.trim()}
                        onClick={() => void store.extractSynopsis()}
                      >
                        {busy === "extract-synopsis" ? m.editor.extracting : m.editor.extractSynopsisFacts}
                      </button>
                      <button type="button" className="primary" onClick={() => store.setChapterId(chapter.id)} disabled={busy !== null}>
                        {format(m.editor.startChapter, { n: chapter.sequence_index + 1 })}
                      </button>
                    </>
                  )}
                </div>
              </div>
            </footer>
          </main>
        ) : (
          <main
            className={`manuscript${manuscriptBackgroundClassName(book.editor_background)}`}
            style={manuscriptBackgroundStyle(book.editor_background)}
          >
            <div className="chapter-head">
              {/* Chapter settings and Scenes now live in the settings/scenes popover rendered below, not inline here — see chapterPopover's own comment. */}
              <div className="chapter-head-inner">
                <div className="chapter-head-row">
                  <input
                    className="chapter-title"
                    value={chapter.title}
                    onChange={(event) =>
                      void store.patchBook((current) => updateChapter(current, chapter.id, { title: event.target.value }))
                    }
                    aria-label={m.editor.chapterTitle}
                  />
                  <MaximizeButton maximized={maximized} onToggle={() => setMaximized((on) => !on)} />
                </div>
                {plotlinesForChapter(book, chapter).length > 0 ? (
                  <div className="chapter-threads">
                    <span className="chapter-threads-label">{m.plotlines.chapterThreadsLabel}</span>
                    {plotlinesForChapter(book, chapter).map((plotline) => (
                      <span
                        key={plotline.id}
                        className={`chapter-thread-chip is-${plotline.color}`}
                        title={plotline.description || undefined}
                      >
                        {plotline.title}
                      </span>
                    ))}
                  </div>
                ) : null}
              </div>
            </div>
            <ProseCanvas
              proofDocument={harperOn ? JSON.stringify([book.id, "chapter", chapter.id]) : undefined}
              proofDialect={harperDialect}
              value={chapter.prose}
              onChange={(next) => {
                setStatsPassage(undefined);
                void store.patchBook((current) => updateChapter(current, chapter.id, { prose: next }));
              }}
              formatting={chapter.formatting ?? []}
              onFormatChange={(next) => void store.patchBook((current) => updateChapter(current, chapter.id, { formatting: next }))}
              onToggleFormat={(span, style) =>
                void store.patchBook((current) => {
                  const target = current.chapters.find((item) => item.id === chapter.id);
                  if (!target) return current;
                  return updateChapter(current, chapter.id, { formatting: toggleFormatting(target.formatting ?? [], span, style) });
                })
              }
              placeholders={chapter.placeholders ?? []}
              onPlaceholdersChange={(next) => void store.patchBook((current) => updateChapter(current, chapter.id, { placeholders: next }))}
              {...(activePlaceholderId !== undefined ? { activePlaceholderId } : {})}
              darlings={chapter.darlings ?? []}
              onDarlingsChange={(next) => void store.patchBook((current) => updateChapter(current, chapter.id, { darlings: next }))}
              onCutToDarling={(span) => void store.cutChapterDarling(span)}
              onCreateScene={(span) =>
                void store.patchBook((current) => updateChapter(current, chapter.id, { scenes: createSceneFromSpan(chapter, span) }))
              }
              dropCapLines={book.drop_cap_lines}
              sceneBreakStyle={book.scene_break_style}
              sceneBreakWidth={book.scene_break_width}
              sceneBreakSpacing={book.scene_break_spacing}
              pageSize={book.page_size}
              pageMargin={book.page_margin}
              bodyFontStack={publishFontById(book.body_font).stack}
              bodyFontWeight={book.body_font_weight}
              bodyColorDark={book.body_color_dark}
              bodyColorLight={book.body_color_light}
              placeholder={chapter.brief.trim() || m.editor.chapterPlaceholder}
              disabled={busy !== null}
              highlightRare={rareActive}
              highlightTics={highlightTics}
              highlightFacts={highlightFacts}
              names={names}
              nameLinks={nameLinks}
              onJumpToEntity={(ref) => setOpenEntitySignal({ ref })}
              {...(readerExtra !== undefined ? { extraSyllables: readerExtra } : {})}
              {...findCanvas}
              onSuggestAlternatives={(args) => store.suggestAlternatives(args)}
              onExtend={(span) => void store.rewriteSpan({ target: "prose", mode: "extend", span })}
              onElaborate={(span) => void store.rewriteSpan({ target: "prose", mode: "elaborate", span })}
              onInstruct={(span, instruction) =>
                void store.rewriteSpan({ target: "prose", mode: "instruct", span, instruction })
              }
              onBeat={(span, instruction) => void store.rewriteSpan({ target: "prose", mode: "beat", span, instruction })}
              onAskAboutPassage={(span, question) => {
                void store.askAboutPassage({ span, question }).then((ok) => {
                  if (ok) setAskPassageOpen(true);
                });
              }}
              onIllustrate={(span) => {
                setIllustratePrompt(null);
                setIllustrateOpen(true);
                void store.generateIllustrationPrompt(selectedText(chapter.prose, span)).then((prompt) => setIllustratePrompt(prompt));
              }}
              rewriteWho={rewriteWhoFrom(resolveCraft(book, chapter))}
              chapterImage={
                <ChapterStartImageBanner
                  image={chapter.startImage}
                  onSet={(picture) => void store.patchBook((current) => updateChapter(current, chapter.id, { startImage: picture }))}
                  onRemove={() => void store.patchBook((current) => updateChapter(current, chapter.id, { startImage: undefined }))}
                />
              }
              aside={
                <>
                  <ContinuityWarning leaks={knowledgeLeaksForChapter(book, chapter.id)} onJumpToChapter={store.setChapterId} />
                  <PlaceholdersPanel
                    items={collectPlaceholders(chapters)}
                    onJump={(jumpChapterId, placeholderId) => {
                      store.setChapterId(jumpChapterId);
                      setActivePlaceholderId(placeholderId);
                    }}
                  />
                  <DarlingsPanel
                    items={collectDarlings(chapters)}
                    onRestore={(jumpChapterId, darlingId) => void store.restoreChapterDarling(jumpChapterId, darlingId)}
                    onDiscard={(jumpChapterId, darlingId) => void store.discardChapterDarling(jumpChapterId, darlingId)}
                  />
                  <ModelAsideCallout asides={modelAsides} onDismiss={store.dismissModelAside} />
                </>
              }
            />
            <footer className="manuscript-foot">
              <div className="manuscript-foot-inner">
                <StatsTrigger
                  words={countWords(chapter.prose)}
                  highlighting={rareActive}
                  rareUnavailable={!rareSupported}
                  onToggleHighlight={() => {
                    setHighlightRare((on) => !on);
                    setHighlightTics(false);
                    setHighlightFacts(false);
                  }}
                  ticsHighlighting={highlightTics}
                  onToggleTics={() => {
                    setHighlightTics((on) => !on);
                    setHighlightRare(false);
                    setHighlightFacts(false);
                  }}
                  factsHighlighting={highlightFacts}
                  onToggleFacts={() => {
                    setHighlightFacts((on) => !on);
                    setHighlightRare(false);
                    setHighlightTics(false);
                  }}
                />
                <div className="actions">
                  {busy === "draft" || busy === "extend" || busy === "elaborate" || busy === "instruct" || busy === "recast" ? (
                    <button type="button" onClick={store.stopDraft}>
                      {m.common.stop}
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="primary"
                      onClick={() => void store.draftChapter()}
                      disabled={busy !== null || aiFree}
                      title={aiFree ? m.editor.aiFreeModeDisabledHint : undefined}
                    >
                      {m.editor.draft}
                    </button>
                  )}
                  {chapter.translated_from_chapter_id ? (
                    busy === "translate" ? (
                      <button type="button" onClick={store.stopDraft}>
                        {m.common.stop}
                      </button>
                    ) : (
                      <TranslationStatus
                        book={book}
                        chapter={chapter}
                        busy={busy !== null || aiFree}
                        loadBook={store.loadBook}
                        onTranslate={() => void store.translateChapter()}
                      />
                    )
                  ) : null}
                  {busy === "polish" ? (
                    <button type="button" onClick={store.stopDraft}>
                      {m.common.stop}
                    </button>
                  ) : (
                    <button
                      type="button"
                      title={aiFree ? m.editor.aiFreeModeDisabledHint : m.editor.polishTitle}
                      onClick={() => void store.polishChapter()}
                      disabled={busy !== null || !chapter.prose.trim() || aiFree}
                    >
                      {m.editor.polish}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => void store.extractChapter()}
                    disabled={busy !== null || aiFree}
                    title={aiFree ? m.editor.aiFreeModeDisabledHint : undefined}
                  >
                    {busy === "extract" ? m.editor.extracting : m.editor.extract}
                  </button>
                  <StatsButton onOpen={() => setStatsOpen(true)} />
                  {busy === "analyze" ? (
                    <button type="button" onClick={store.stopDraft}>
                      {m.common.stop}
                    </button>
                  ) : (
                    <button
                      type="button"
                      title={aiFree ? m.editor.aiFreeModeDisabledHint : m.notes.intro}
                      onClick={() => {
                        void store.analyzeChapter().then((ok) => {
                          if (ok) setNotesOpen(true);
                        });
                      }}
                      disabled={busy !== null || !chapter.prose.trim() || aiFree}
                    >
                      {m.editor.analyze}
                    </button>
                  )}
                  {busy === "critics" ? (
                    <button type="button" onClick={store.stopDraft}>
                      {m.common.stop}
                    </button>
                  ) : (
                    <button
                      type="button"
                      title={aiFree ? m.editor.aiFreeModeDisabledHint : m.critics.setupLede}
                      onClick={() => setCriticsSetupOpen(true)}
                      disabled={busy !== null || !chapter.prose.trim() || aiFree}
                    >
                      {m.editor.critics}
                    </button>
                  )}
                  {busy === "ask-passage" ? (
                    <button type="button" onClick={store.stopDraft}>
                      {m.common.stop}
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setAskPassageOpen(true)}
                      disabled={busy !== null || !chapter.prose.trim() || aiFree}
                      title={aiFree ? m.editor.aiFreeModeDisabledHint : undefined}
                    >
                      {m.editor.askPassage}
                    </button>
                  )}
                  {notes ? (
                    <button type="button" onClick={() => setNotesOpen(true)} disabled={busy !== null}>
                      {m.editor.notes}
                    </button>
                  ) : null}
                  <button
                    type="button"
                    title={m.history.intro}
                    onClick={() => setHistoryOpen(true)}
                    disabled={busy !== null || chapter.revisions.length === 0}
                  >
                    {m.editor.history}
                  </button>
                </div>
              </div>
            </footer>
          </main>
        )}

        {silentBusy ? (
          <BusyDialog
            title={silentBusy.title}
            status={silentBusy.status}
            help={m.busy.help}
            timeoutLabel={
              store.timeoutCountdown !== null ? format(m.busy.timeoutCountdown, { seconds: store.timeoutCountdown }) : null
            }
            cancelLabel={m.common.cancel}
            onCancel={store.stopDraft}
          />
        ) : null}

        {chapterPopover && chapterPopover.chapterId === chapter.id ? (
          <div
            ref={chapterPopoverRef}
            className="chapter-popover"
            style={{ left: chapterPopover.x, top: chapterPopover.y, maxHeight: chapterPopover.maxHeight }}
            role="dialog"
            aria-modal="true"
            aria-label={
              chapterPopover.kind === "settings"
                ? format(m.editor.chapterSettingsFor, { title: chapter.title.trim() || m.editor.untitled })
                : format(m.editor.scenesFor, { title: chapter.title.trim() || m.editor.untitled })
            }
          >
            <div className="chapter-popover-head">
              <strong>{chapterPopover.kind === "settings" ? m.editor.chapterSettingsToggle : m.editor.scenesPopoverTitle}</strong>
              <CloseIconButton onClick={() => setChapterPopover(null)} label={m.common.close} />
            </div>
            {chapterPopover.kind === "settings" ? (
              <ChapterSettingsSection
                key={chapter.id}
                book={book}
                chapter={chapter}
                chapters={chapters}
                people={peopleLabels(book.facts, book.entity_kinds)}
                recasting={busy === "recast"}
                recastDisabled={busy !== null || !chapter.prose.trim()}
                onRecast={() => void store.recastChapter()}
                onPatch={(patch) => void store.patchBook((current) => updateChapter(current, chapter.id, patch))}
              />
            ) : (
              <ScenesPanel
                chapter={chapter}
                onPatch={(scenes) => void store.patchBook((current) => updateChapter(current, chapter.id, { scenes }))}
                onMergeWithNext={(sceneId) => store.mergeScene(sceneId)}
                busy={busy !== null || aiFree}
                onDraftScene={(sceneId) => void store.draftScene(sceneId)}
                onRecastScene={(sceneId) => void store.recastScene(sceneId)}
                onAnalyzeScene={(sceneId) => {
                  void store.analyzeScene(sceneId).then((ok) => {
                    if (ok) setNotesOpen(true);
                  });
                }}
                onExtractBrief={(sceneId) => void store.extractBrief(chapter.id, sceneId)}
                extractingBrief={busy === "extract-brief"}
              />
            )}
          </div>
        ) : null}

        <BiblePanel
          onInterview={(entityRef, entityLabel, kind) => store.startInterview(entityRef, entityLabel, kind)}
          openEntitySignal={openEntitySignal}
          pinned={rightRailPinned}
          onTogglePinned={() => setRightRailPinned((on) => !on)}
          railClassName={[
            "rail",
            "rail-right",
            rightRailExpanded ? "" : "is-collapsed",
            !rightRailPinned && rightRailHovering ? "is-floating" : ""
          ]
            .filter(Boolean)
            .join(" ")}
          {...railHoverHandlers(rightRailLeaveTimer, setRightRailHovering)}
          onResizeHandleDown={(event) =>
            startRailResize(
              event,
              rightRailWidth,
              setRightRailWidth,
              setRightRailResizing,
              RAIL_RIGHT_WIDTH_MIN,
              RAIL_RIGHT_WIDTH_MAX,
              -1
            )
          }
          resizing={rightRailResizing}
        />
      </div>
      {statsOpen ? (
        <ProseStatsCard
          text={pageText}
          names={names}
          highlighting={rareActive}
          onHighlight={() => setHighlightRare(true)}
          onSuggestSplit={(sentence, signal) => store.suggestSentenceSplit(sentence, signal)}
          onSuggestBreak={(paragraph, signal) => store.suggestParagraphBreak(paragraph, signal)}
          onFindPhrase={findPhrase}
          book={book}
          characterRef={statsCharacterRef}
          onSelectCharacter={setStatsCharacterRef}
          showManuscript={statsManuscript}
          onChangeView={setStatsManuscript}
          reportView={statsReportView}
          onChangeReportView={setStatsReportView}
          onOpenChapter={(id, passage) => {
            setStatsOpen(false);
            setFindOpen(false);
            setFindHighlight(null);
            setStatsPassage(passage);
            setBoardOpen(false);
            store.setChapterId(id);
          }}
          {...(onBrainstorm || onSynopsis ? {} : { craft: resolveCraft(book, chapter) })}
          {...(activeReaderAge !== undefined ? { readerAge: activeReaderAge } : {})}
          cast={characterCast(book.facts, book.entity_kinds, book.profiles)}
          onApplySplit={(sentence, split) => {
            const current = onBrainstorm ? book.brainstorm : onSynopsis ? book.synopsis : chapter.prose;
            const next = replaceCollapsedSentence(current, sentence, split);
            if (!next) return false;
            if (onBrainstorm) {
              void store.patchBook((item) =>
                replaceInBrainstormNotes(item, (text) => replaceCollapsedSentence(text, sentence, split) ?? text)
              );
            } else if (onSynopsis) void store.patchBook((item) => ({ ...item, synopsis: next }));
            else void store.patchBook((item) => updateChapter(item, chapter.id, { prose: next }));
            return true;
          }}
          onClose={() => setStatsOpen(false)}
        />
      ) : null}
      {proofreadOpen && proofreadSetupOpen ? (
        <ProofreadSetupCard
          chapter={{ id: chapter.id, title: chapter.title.trim() || m.editor.untitled }}
          chapters={chapters}
          onStart={(options) => {
            setProofreadSetupOpen(false);
            void store.startProofread({ restart: true, ...options });
          }}
          onClose={() => {
            setProofreadSetupOpen(false);
            if (!book.proofread) setProofreadOpen(false);
          }}
        />
      ) : proofreadOpen && book.proofread ? (
        <ProofreadCard
          book={book}
          job={book.proofread}
          running={busy === "proofread"}
          onClose={() => setProofreadOpen(false)}
          onStop={store.stopDraft}
          onContinue={() => void store.startProofread()}
          onRunAgain={() => setProofreadSetupOpen(true)}
          onOpenChapter={(id) => {
            setProofreadOpen(false);
            store.setChapterId(id);
          }}
        />
      ) : null}
      {developmentalOpen && developmentalSetupOpen ? (
        <DevelopmentalSetupCard
          book={book}
          onStart={() => {
            setDevelopmentalSetupOpen(false);
            void store.startDevelopmentalAnalysis({ restart: true });
          }}
          onClose={() => {
            setDevelopmentalSetupOpen(false);
            if (!book.developmental) setDevelopmentalOpen(false);
          }}
        />
      ) : developmentalOpen && book.developmental ? (
        <DevelopmentalCard
          book={book}
          job={book.developmental}
          running={busy === "developmental"}
          onClose={() => setDevelopmentalOpen(false)}
          onStop={store.stopDraft}
          onContinue={() => void store.startDevelopmentalAnalysis()}
          onRunAgain={() => setDevelopmentalSetupOpen(true)}
          onOpenChapter={(id) => {
            setDevelopmentalOpen(false);
            store.setChapterId(id);
          }}
        />
      ) : null}
      {store.interviewEntity ? (
        <CharacterInterviewCard
          entity={store.interviewEntity}
          {...(interviewThumb !== undefined ? { characterThumb: interviewThumb } : {})}
          {...(interviewImage !== undefined ? { characterImage: interviewImage } : {})}
          history={store.interviewHistory}
          busy={busy === "interview"}
          extracting={busy === "extract-interview"}
          blocked={(busy !== null && busy !== "interview" && busy !== "extract-interview") || aiFree}
          error={busy === "interview" ? null : error ? translateError(error, m) : ollamaError ? translateError(ollamaError, m) : null}
          personalityDraft={store.interviewPersonalityDraft}
          savedPersonality={profileFor(book.profiles, store.interviewEntity.ref).personality}
          onPersonalityDraftChange={store.setInterviewPersonalityDraft}
          onSavePersonality={store.saveInterviewPersonality}
          onAsk={(question) => void store.askCharacter(question)}
          onExtractFacts={() => void store.extractInterview()}
          extractChapters={interviewExtractChapters}
          extractChapterId={store.interviewExtractChapterId}
          extractSceneId={store.interviewExtractSceneId}
          onExtractPositionChange={store.setInterviewExtractPosition}
          onClose={store.closeInterview}
        />
      ) : null}
      {notesOpen && notes ? (
        <ChapterFeedbackCard
          items={notes.items}
          {...(activeReaderAge !== undefined ? { readerAge: activeReaderAge } : {})}
          onClose={() => setNotesOpen(false)}
        />
      ) : null}
      {criticsSetupOpen ? (
        <CriticsSetupCard
          onStart={(personas) => {
            setCriticsSetupOpen(false);
            void store.runCritics(personas).then((ok) => {
              if (ok) setCriticNotesOpen(true);
            });
          }}
          onClose={() => setCriticsSetupOpen(false)}
        />
      ) : null}
      {criticNotesOpen && criticNotes ? (
        <CriticFeedbackCard
          items={criticNotes.items}
          onClose={() => {
            setCriticNotesOpen(false);
            store.dismissCriticFeedback();
          }}
        />
      ) : null}
      {askPassageOpen ? (
        <AskAboutPassageCard
          answer={store.askPassageAnswer}
          busy={busy === "ask-passage" || aiFree}
          onAsk={(question) => void store.askAboutPassage({ question })}
          onClose={() => setAskPassageOpen(false)}
        />
      ) : null}
      {historyOpen ? (
        <ChapterHistoryCard
          revisions={chapter.revisions}
          liveProse={chapter.prose}
          onRestore={(revisionId) => void store.restoreChapterProse(revisionId)}
          onClose={() => setHistoryOpen(false)}
        />
      ) : null}
      {store.polishDraft && store.polishDraft.chapterId === chapter.id ? (
        <PolishReviewCard
          original={store.polishDraft.original}
          candidate={store.polishDraft.candidate}
          busy={busy !== null}
          onAccept={() => void store.acceptPolish()}
          onDiscard={store.discardPolish}
        />
      ) : null}
      {settingsOpen ? (
        <SettingsPanel
          book={book}
          illustrationStyles={illustrationStyles.styles}
          onPatch={(mutate) => void store.patchBook(mutate)}
          onBrowseIllustrationLibrary={() => setIllustrationLibraryOpen(true)}
          onClose={() => setSettingsOpen(false)}
        />
      ) : null}
      {aiContextOpen ? <PromptInspectorCard entry={store.lastPrompt} onClose={() => setAiContextOpen(false)} /> : null}
      {askManuscriptOpen ? (
        <AskManuscriptPanel
          answer={store.askManuscriptAnswer}
          busy={busy === "ask-manuscript" || aiFree}
          onAsk={(question) => void store.askManuscript(question)}
          onJumpToChapter={(chapterId) => {
            store.setChapterId(chapterId);
            setAskManuscriptOpen(false);
          }}
          onClose={() => setAskManuscriptOpen(false)}
        />
      ) : null}
      {progressOpen ? (
        <ProgressCard
          book={book}
          onSetGoal={(goal: WritingGoal) => void store.patchBook((current) => setWritingGoal(current, goal))}
          onClearGoal={() => void store.patchBook((current) => clearWritingGoal(current))}
          onClose={() => setProgressOpen(false)}
        />
      ) : null}
      {illustrationLibraryOpen ? (
        <IllustrationStyleLibraryCard
          styles={illustrationStyles.styles}
          currentStyleText={book.illustration_style}
          onSelect={(style) => {
            void store.patchBook((current) => ({ ...current, illustration_style: style.promptText }));
            setIllustrationLibraryOpen(false);
          }}
          onReapplyIfCurrent={(style) => {
            void store.patchBook((current) => ({ ...current, illustration_style: style.promptText }));
          }}
          onSave={illustrationStyles.saveStyle}
          onDelete={illustrationStyles.deleteStyle}
          onClose={() => setIllustrationLibraryOpen(false)}
        />
      ) : null}
      {illustrateOpen ? (
        <div
          className="edit-overlay"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setIllustrateOpen(false);
          }}
        >
          <div className="edit-card" role="dialog" aria-modal="true" aria-labelledby="illustrate-title">
            <h2 id="illustrate-title">{m.illustration.promptTitle}</h2>
            <p className="quiet">{m.illustration.promptHint}</p>
            {busy === "illustrate" ? (
              <p className="quiet">{m.illustration.generating}</p>
            ) : illustratePrompt === null ? (
              <p className="quiet">{store.error ? translateError(store.error, m) : m.illustration.generateError}</p>
            ) : (
              <p className="marked-passage">{illustratePrompt}</p>
            )}
            <div className="edit-actions">
              <button type="button" className="text-button" onClick={() => setIllustrateOpen(false)}>
                {m.common.close}
              </button>
              {illustratePrompt ? (
                <button
                  type="button"
                  className="primary"
                  onClick={() => {
                    void navigator.clipboard.writeText(illustratePrompt).then(() => {
                      setIllustrateCopied(true);
                      window.setTimeout(() => setIllustrateCopied(false), 1500);
                    });
                  }}
                >
                  {illustrateCopied ? m.common.copied : m.common.copy}
                </button>
              ) : null}
            </div>
          </div>
        </div>
      ) : null}
      {backupOpen ? (
        <div className="edit-overlay" role="presentation" onClick={() => setBackupOpen(false)}>
          <form
            className="edit-card backup-card"
            action="#"
            onClick={(event) => event.stopPropagation()}
            onSubmit={async (event) => {
              event.preventDefault();
              if (backupSaving) return;
              setBackupSaving(true);
              setBackupError(false);
              try {
                const packed = packManuscriptBackup(book, backupNote);
                const result = await downloadJson(ensureDownloadFilename(backupFilename, "json"), packed);
                if (result === "cancelled") return;
                recordLastJsonBackup(book.id, packed.exportedAt);
                setLastJsonBackupAt(packed.exportedAt);
                setBackupOpen(false);
              } catch {
                setBackupError(true);
              } finally {
                setBackupSaving(false);
              }
            }}
            aria-labelledby="backup-title"
          >
            <h2 id="backup-title">{m.backup.title}</h2>
            <p className="quiet">{m.backup.body}</p>
            <p className="quiet">{m.backup.downloadHint}</p>
            {backupError ? <p role="alert">{m.backup.saveError}</p> : null}
            <label className="field-label" htmlFor="backup-note">
              {m.backup.whatHappened}
            </label>
            <textarea
              id="backup-note"
              rows={2}
              value={backupNote}
              onChange={(event) => setBackupNote(event.target.value)}
              placeholder={m.backup.whatHappenedPlaceholder}
            />
            <label className="field-label" htmlFor="backup-filename">
              {m.backup.documentName}
            </label>
            <input
              id="backup-filename"
              type="text"
              value={backupFilename}
              onChange={(event) => setBackupFilename(event.target.value)}
              autoComplete="off"
              spellCheck={false}
            />
            {isTauri() ? (
              <>
                <p className="quiet">{m.backup.sendToCoreHint}</p>
                {coreSendState === "done" ? <p role="status">{m.backup.sendToCoreDone}</p> : null}
                {coreSendState === "error" ? <p role="alert">{m.backup.sendToCoreError}</p> : null}
              </>
            ) : null}
            <div className="edit-actions">
              <button type="button" className="text-button" onClick={() => setBackupOpen(false)}>
                {m.common.cancel}
              </button>
              {isTauri() ? (
                <button
                  type="button"
                  disabled={coreSendState === "sending"}
                  onClick={() =>
                    void (async () => {
                      setCoreSendState("sending");
                      try {
                        await store.checkpointBook();
                        await flushCoreSnapshots();
                        setCoreSendState("done");
                      } catch {
                        setCoreSendState("error");
                      }
                    })()
                  }
                >
                  {coreSendState === "sending" ? m.backup.sendToCoreSending : m.backup.sendToCore}
                </button>
              ) : null}
              <button type="submit" className="primary" disabled={backupSaving}>
                {m.backup.action}
              </button>
            </div>
          </form>
        </div>
      ) : null}
      {importOpen ? (
        <LoreImportCard
          busy={busy === "import-lore" || aiFree}
          progress={store.importLoreProgress}
          onImport={(articles) => void store.importLoreArticles(articles)}
          onClose={() => setImportOpen(false)}
        />
      ) : null}
      {seriesImportOpen ? (
        <SeriesImportCard
          busy={busy === "import-lore"}
          progress={store.importLoreProgress}
          onImportFacts={store.importSeriesFacts}
          onImportText={(text) => store.importLoreArticles([{ title: "", text }], "series")}
          onClose={() => setSeriesImportOpen(false)}
        />
      ) : null}
      {markerConvertOpen ? (
        <MarkerConversionCard
          book={book}
          onPatch={store.patchBook}
          onConvertMarkers={store.convertMarkersToFormatting}
          onSmartenQuotes={store.smartenManuscriptQuotes}
          onClose={() => setMarkerConvertOpen(false)}
        />
      ) : null}
      {publishOpen ? (
        <div className="edit-overlay" role="presentation" onClick={() => setPublishOpen(false)}>
          <form
            className="edit-card backup-card"
            action="#"
            onClick={(event) => event.stopPropagation()}
            onSubmit={(event) => {
              event.preventDefault();
              void saveExport(publishFormat);
            }}
            aria-labelledby="publish-title"
          >
            <h2 id="publish-title">{m.publish.title}</h2>
            <p className="quiet">{m.publish.body}</p>
            <p className="quiet">{m.backup.downloadHint}</p>
            {publishError ? <p role="alert">{m.common.fileSaveError}</p> : null}
            <label className="field-label" htmlFor="publish-filename">
              {m.publish.documentName}
            </label>
            <input
              id="publish-filename"
              type="text"
              value={publishFilename}
              onChange={(event) => setPublishFilename(event.target.value)}
              autoComplete="off"
              spellCheck={false}
            />
            <label className="field-label" htmlFor="publish-format">
              {m.publish.format}
            </label>
            <select
              id="publish-format"
              value={publishFormat}
              onChange={(event) => setPublishFormat(event.target.value as typeof publishFormat)}
            >
              <option value="md">{m.publish.markdown}</option>
              <option value="txt">{m.publish.txt}</option>
              <option value="rtf">{m.publish.rtf}</option>
              <option value="odt">{m.publish.odt}</option>
              <option value="html">{m.publish.html}</option>
              <option value="epub">{m.publish.epub}</option>
              <option value="pdf">{m.publish.pdf}</option>
              <option value="idml">{m.publish.idml}</option>
            </select>
            <span className="field-label">{m.publish.font}</span>
            <p className="quiet">
              {publishFontById(book.body_font).id === "system" ? m.publish.systemFont : publishFontById(book.body_font).label}
              {" — "}
              {m.publish.fontSetInSettings}
            </p>
            <label className="field-label" htmlFor="publish-paragraph-style">
              {m.publish.paragraphStyle}
            </label>
            <select
              id="publish-paragraph-style"
              value={publishParagraphStyle}
              onChange={(event) => setPublishParagraphStyle(event.target.value as ParagraphStyle)}
              disabled={publishFormat === "md"}
            >
              <option value="spaced">{m.publish.paragraphStyleSpaced}</option>
              <option value="indented">{m.publish.paragraphStyleIndented}</option>
            </select>
            <div className="edit-actions">
              <button type="button" className="text-button" onClick={() => setPublishOpen(false)}>
                {m.common.cancel}
              </button>
              <button type="submit" className="primary" disabled={publishSaving}>
                {m.publish.action}
              </button>
            </div>
          </form>
        </div>
      ) : null}
    </div>
  );
}

function PovModeOptions() {
  const { messages: m } = useLocale();
  return (
    <>
      <optgroup label={m.craft.usual}>
        {PRIMARY_POV_MODES.map((mode) => (
          <option key={mode} value={mode}>
            {m.craft.modes[mode]}
          </option>
        ))}
      </optgroup>
      <optgroup label={m.craft.more}>
        {ADVANCED_POV_MODES.map((mode) => (
          <option key={mode} value={mode}>
            {m.craft.modes[mode]}
          </option>
        ))}
      </optgroup>
    </>
  );
}

type ChapterSettingsPatch = {
  voice?: string | undefined;
  reader_age?: number | undefined;
  pov?: PovMode | undefined;
  tense?: Tense | undefined;
  viewpoint?: string | undefined;
  continues_from?: string | undefined;
};

function ChapterSettingsSection({
  book,
  chapter,
  chapters,
  people,
  recasting,
  recastDisabled,
  onRecast,
  onPatch
}: {
  book: Book;
  chapter: Chapter;
  chapters: Chapter[];
  people: string[];
  recasting: boolean;
  recastDisabled: boolean;
  onRecast: () => void;
  onPatch: (patch: ChapterSettingsPatch) => void;
}) {
  const { messages: m } = useLocale();

  return (
    <div className="chapter-settings-body">
      <div className="chapter-head-top">
        <div className="craft-field">
          <span>{m.editor.voice}</span>
          {chapter.voice !== undefined ? (
            <button type="button" className="text-button chapter-voice-reset" onClick={() => onPatch({ voice: undefined })}>
              {m.editor.manuscript}
            </button>
          ) : null}
          <textarea
            value={chapter.voice ?? ""}
            onChange={(event) => {
              const next = event.target.value;
              onPatch({ voice: next.trim() === "" ? undefined : next });
            }}
            placeholder={book.voice.trim() ? m.editor.chapterVoiceInherit : m.editor.voicePlaceholder}
            rows={1}
            aria-label={m.editor.chapterVoice}
          />
        </div>
        <div className="craft-field reader-head-field">
          <span>{m.editor.reader}</span>
          <select
            value={chapter.reader_age === undefined ? "inherit" : readerCategory(chapter.reader_age)}
            title={m.editor.readerTitle}
            aria-label={m.editor.chapterReader}
            onChange={(event) => {
              const choice = event.target.value;
              const age = choice === "inherit" ? undefined : READER_TIER_AGE[choice as ReaderCategory];
              onPatch({ reader_age: age });
            }}
          >
            <option value="inherit">
              {format(m.editor.chapterReaderInheritOption, {
                category: m.editor.readerCategories[readerCategory(book.reader_age)]
              })}
            </option>
            {READER_CATEGORIES.map((category) => (
              <option key={category} value={category}>
                {m.editor.readerCategories[category]}
              </option>
            ))}
          </select>
          {readerCategory(resolveReader(book, chapter)) !== "adult" ? (
            <p className="reader-hint">{m.editor.readerTierHint}</p>
          ) : null}
        </div>
      </div>
      <ChapterCraftFields
        bookPov={book.pov}
        bookTense={book.tense}
        bookViewpoint={book.viewpoint}
        chapter={chapter}
        chapters={chapters}
        people={people}
        recasting={recasting}
        recastDisabled={recastDisabled}
        onRecast={onRecast}
        onPatch={onPatch}
      />
    </div>
  );
}

/**
 * Draft/Recast's manually-pinned extra context (roadmap-ideas.md #44) —
 * pick an earlier chapter, optionally just one of its scenes, and its full
 * prose gets sent alongside the Story Bible and "Story so far" summary.
 * Hidden entirely once there's nothing to offer AND nothing already pinned
 * (chapter 1, or a manuscript with no earlier written chapter yet) — same
 * reasoning `continues_from`'s own picker already hides past that point.
 */
function AttachedContextField({
  chapter,
  chapters,
  onPatch
}: {
  chapter: Chapter;
  chapters: Chapter[];
  onPatch: (patch: { context_refs: ChapterContextRef[] }) => void;
}) {
  const { messages: m } = useLocale();
  const [pickChapterId, setPickChapterId] = useState("");
  const [pickSceneId, setPickSceneId] = useState("");

  const resolved = resolveContextRefs(chapters, chapter);
  const options = attachableChapters(chapters, chapter);
  const pickedChapter = options.find((item) => item.id === pickChapterId);
  const sceneOptions = pickedChapter ? attachableScenes(pickedChapter) : [];

  if (options.length === 0 && resolved.length === 0) return null;

  function sceneLabel(scene: { title?: string; sequence_index: number }): string {
    return scene.title ?? format(m.craft.attachedContextSceneFallback, { index: scene.sequence_index + 1 });
  }

  function attach() {
    if (!pickChapterId) return;
    const next = addContextRef(chapter.context_refs, {
      chapter_id: pickChapterId,
      ...(pickSceneId ? { scene_id: pickSceneId } : {})
    });
    onPatch({ context_refs: next });
    setPickChapterId("");
    setPickSceneId("");
  }

  return (
    <div className="craft-field chapter-attached-context">
      <span className="field-label-row">
        {m.craft.attachedContextLabel}
        <HelpTip
          body={m.craft.attachedContextLede}
          ariaLabel={format(m.common.infoAbout, { field: m.craft.attachedContextLabel })}
        />
      </span>
      {resolved.length > 0 ? (
        <ul className="attached-context-list">
          {resolved.map((item) => {
            const label = item.scene
              ? `${choiceLabel(item.chapter, m.editor.untitled)} — ${sceneLabel(item.scene)}`
              : choiceLabel(item.chapter, m.editor.untitled);
            return (
              <li key={`${item.ref.chapter_id}:${item.ref.scene_id ?? ""}`}>
                <span>{label}</span>
                <button
                  type="button"
                  className="icon-button"
                  aria-label={format(m.craft.attachedContextRemove, { label })}
                  onClick={() => onPatch({ context_refs: removeContextRef(chapter.context_refs, item.ref) })}
                >
                  ×
                </button>
              </li>
            );
          })}
        </ul>
      ) : null}
      {options.length > 0 ? (
        <div className="attached-context-picker">
          <select
            value={pickChapterId}
            onChange={(event) => {
              setPickChapterId(event.target.value);
              setPickSceneId("");
            }}
            aria-label={m.craft.attachedContextPickChapter}
          >
            <option value="">{m.craft.attachedContextPickChapter}</option>
            {options.map((item) => (
              <option key={item.id} value={item.id}>
                {choiceLabel(item, m.editor.untitled)}
              </option>
            ))}
          </select>
          {pickedChapter && sceneOptions.length > 1 ? (
            <select
              value={pickSceneId}
              onChange={(event) => setPickSceneId(event.target.value)}
              aria-label={m.craft.attachedContextWholeChapter}
            >
              <option value="">{m.craft.attachedContextWholeChapter}</option>
              {sceneOptions.map((scene) => (
                <option key={scene.id} value={scene.id}>
                  {sceneLabel(scene)}
                </option>
              ))}
            </select>
          ) : null}
          <button type="button" className="text-button" disabled={!pickChapterId} onClick={attach}>
            {m.craft.attachedContextAdd}
          </button>
        </div>
      ) : null}
      {resolved.length > 0 ? (
        <p className="attached-context-cost">
          {format(m.craft.attachedContextCost, {
            n: estimateTokens(resolved.map((item) => item.prose).join("\n\n"))
          })}
        </p>
      ) : null}
    </div>
  );
}

function ChapterCraftFields({
  bookPov,
  bookTense,
  bookViewpoint,
  chapter,
  chapters,
  people,
  recasting,
  recastDisabled,
  onRecast,
  onPatch
}: {
  bookPov: PovMode;
  bookTense: Tense;
  bookViewpoint: string;
  chapter: Chapter;
  chapters: Chapter[];
  people: string[];
  recasting: boolean;
  recastDisabled: boolean;
  onRecast: () => void;
  onPatch: (patch: {
    pov?: PovMode | undefined;
    tense?: Tense | undefined;
    viewpoint?: string | undefined;
    continues_from?: string | undefined;
    context_refs?: ChapterContextRef[];
  }) => void;
}) {
  const { messages: m } = useLocale();
  const resolved = resolveCraft({ pov: bookPov, tense: bookTense, viewpoint: bookViewpoint }, chapter);
  const showViewpoint = needsViewpoint(resolved.pov);
  const inheritedViewpoint = bookViewpoint.trim();
  const previous = defaultPredecessor(chapters, chapter);
  const strandOptions = earlierChapters(chapters, chapter).filter((item) => item.id !== previous?.id);
  const continuesValue =
    chapter.continues_from === CONTINUES_NONE || strandOptions.some((item) => item.id === chapter.continues_from)
      ? (chapter.continues_from ?? "")
      : "";

  return (
    <div className="chapter-craft">
      <div className="chapter-craft-grid">
        <label className="craft-field">
          <span>{m.craft.pov}</span>
          <select
            value={chapter.pov ?? ""}
            onChange={(event) => onPatch({ pov: parseOptionalPov(event.target.value) })}
            aria-label={m.craft.chapterPov}
          >
            <option value="">{format(m.craft.inheritPov, { label: m.craft.modes[bookPov] })}</option>
            <PovModeOptions />
          </select>
        </label>
        <label className="craft-field">
          <span>{m.craft.tense}</span>
          <select
            value={chapter.tense ?? ""}
            onChange={(event) => onPatch({ tense: parseOptionalTense(event.target.value) })}
            aria-label={m.craft.chapterTense}
          >
            <option value="">{format(m.craft.inheritTense, { label: m.craft.tenses[bookTense] })}</option>
            {TENSES.map((mode) => (
              <option key={mode} value={mode}>
                {m.craft.tenses[mode]}
              </option>
            ))}
          </select>
        </label>
        {showViewpoint ? (
          <label className="craft-field">
            <span>{m.craft.viewpoint}</span>
            <span className="chapter-viewpoint-row">
              <input
                list="chapter-viewpoint-people"
                value={chapter.viewpoint ?? ""}
                onChange={(event) => {
                  const next = event.target.value;
                  onPatch({ viewpoint: next === "" ? undefined : next });
                }}
                placeholder={
                  inheritedViewpoint
                    ? format(m.craft.viewpointInherit, { name: inheritedViewpoint })
                    : m.craft.viewpointPlaceholder
                }
                aria-label={m.craft.chapterViewpoint}
              />
              {chapter.viewpoint !== undefined ? (
                <button type="button" className="text-button" onClick={() => onPatch({ viewpoint: undefined })}>
                  {m.editor.manuscript}
                </button>
              ) : null}
            </span>
            {people.length > 0 ? (
              <datalist id="chapter-viewpoint-people">
                {people.map((name) => (
                  <option key={name} value={name} />
                ))}
              </datalist>
            ) : null}
          </label>
        ) : null}
        {chapter.sequence_index > 0 ? (
          <label className="craft-field chapter-continues">
            <span>{m.craft.continuesFrom}</span>
            <select
              value={continuesValue}
              onChange={(event) => onPatch({ continues_from: parseContinuesFrom(event.target.value) })}
              aria-label={m.craft.continuesFrom}
            >
              <option value="">
                {previous
                  ? format(m.craft.previousChapterNamed, { label: choiceLabel(previous, m.editor.untitled) })
                  : m.craft.previousChapter}
              </option>
              <option value={CONTINUES_NONE}>{m.craft.noneStrand}</option>
              {strandOptions.map((item) => (
                <option key={item.id} value={item.id}>
                  {choiceLabel(item, m.editor.untitled)}
                </option>
              ))}
            </select>
          </label>
        ) : null}
      </div>
      <AttachedContextField key={chapter.id} chapter={chapter} chapters={chapters} onPatch={onPatch} />
      <div className="chapter-craft-actions">
        <button
          type="button"
          onClick={onRecast}
          disabled={recastDisabled}
          title={m.editor.recastTitle}
        >
          {recasting ? m.editor.recasting : m.editor.recast}
        </button>
      </div>
    </div>
  );
}
