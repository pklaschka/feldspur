/**
 * The search of the room “Transkription” (“Im Transkript suchen”): finds the words typed in the lines of all
 * recordings, in the texts of the diary entries, in the descriptions of the photos, in the context items and in the
 * notes on files. Computed in the renderer from the session's view; pure, tested in
 * `apps/desktop/test/renderer/rooms/transcription/room-transcription-search.test.ts`.
 *
 * It walks everything once per query. Measured at 5 000 lines (test “stays fast”): a few milliseconds; the list reads
 * the query through `useDeferredValue`, so typing never waits for it.
 */
import type { ContextView, SessionView } from "../../../../../shared/api/index.ts";
import { countSearchedWordsSideBySide, normalizeForComparing, splitNormalizedWords } from "../../../../model/index.ts";
import { getContextLabel, getContextSubjectSearch, type TranscriptionSubjectSearch } from "../subject.ts";
import { getPhotoSubjects, hasImageDescription } from "../photoSubjectOrder.ts";
import type { TranscriptionPlace } from "../transcriptionPlace.ts";
import { formatDurationDigits } from "../../../../i18n/index.ts";
import { toPlainTimeString } from "@feldspur/core/time";

/** One place the search found. */
export interface TranscriptionSearchHit {
  /** Unique among the hits. */
  id: string;
  /**
   * Short label of what was found in: the recording (“V-02”), the diary entry (“T-02 · 2”), the photo (“F-003”), the
   * context item (“K 1”).
   */
  label: string;
  /** Where the hit is on the time axis; `null` without a time (context, a recording without a place). */
  plainDateTimeMs: number | null;
  /** For a line or a note with a range: the point in the recording, in ms from the start of the file; else `null`. */
  atMediaMs: number | null;
  /** Speaker label of a line (“B1”); empty otherwise. */
  speaker: string;
  /** The sentence found, shown with the words marked. */
  text: string;
  /** Where the hit opens, as values of the room's address. */
  subjectSearch: TranscriptionSubjectSearch;
  /** What the room points out after the jump. */
  foundIn: TranscriptionPlace;
}

/** What a search came to. */
export interface TranscriptionSearchResult {
  /** The hits to show, by time; those without a time last. At most `MAX_SEARCH_HIT_COUNT`. */
  hits: TranscriptionSearchHit[];
  /** How many places matched in all. */
  hitCount: number;
}

/** Something that can be found. */
interface SearchCandidate {
  /** The text the words are looked for in. */
  textToSearch: string;
  /** The hit it is, once the words are found: which of its texts shows them best is worth finding out only then. */
  createHit: () => TranscriptionSearchHit;
}

type SearchedSessionView = Pick<
  SessionView,
  "sources" | "transcriptLines" | "diaryEntries" | "context" | "sourceNotes"
>;

/** From how many characters on the field searches; below, the list shows its sections. */
const MIN_SEARCH_QUERY_LENGTH = 2;

/** How many hits the list shows at most; beyond that it asks to type more exactly. */
export const MAX_SEARCH_HIT_COUNT = 200;

/**
 * The time a hit shows behind its label: the time of day with seconds for what is on the time axis, the point in the
 * recording (“8:22”) for a line of a recording without a place, nothing for a diary entry or context item (their label
 * says which).
 */
export function getHitTimeText(hit: TranscriptionSearchHit): string | null {
  if (hit.atMediaMs === null) return null;
  return hit.plainDateTimeMs === null ? formatDurationDigits(hit.atMediaMs) : toPlainTimeString(hit.plainDateTimeMs);
}

/**
 * Searches the session for a text. Every word typed must occur (anywhere in a line with its speaker label, in the
 * short form or full text of an entry, in title or text of a context item, in a note); accents and case do not count,
 * as in the search of the header.
 *
 * @param searchQuery The text in the field; shorter than `MIN_SEARCH_QUERY_LENGTH` finds nothing.
 */
export function searchTranscription(sessionView: SearchedSessionView, searchQuery: string): TranscriptionSearchResult {
  const searchedWords = splitNormalizedWords(searchQuery);
  if (!isSearching(searchQuery) || searchedWords.length === 0) return { hits: [], hitCount: 0 };
  const matchingHits = getSearchCandidates(sessionView, searchedWords)
    .filter(({ textToSearch }) => {
      const normalizedText = normalizeForComparing(textToSearch);
      return searchedWords.every((searchedWord) => normalizedText.includes(searchedWord));
    })
    .map(({ createHit }) => createHit());
  // Stable: hits at the same time, and all without one, keep the order lines, notes, entries, photos, context.
  const sortedHits = matchingHits.toSorted(
    (a, b) => (a.plainDateTimeMs ?? Number.POSITIVE_INFINITY) - (b.plainDateTimeMs ?? Number.POSITIVE_INFINITY),
  );
  return { hits: sortedHits.slice(0, MAX_SEARCH_HIT_COUNT), hitCount: sortedHits.length };
}

/** Whether a text of the field is long enough to search for. */
export function isSearching(searchQuery: string) {
  return searchQuery.trim().length >= MIN_SEARCH_QUERY_LENGTH;
}

/** Everything of the session that can be found: lines, notes, diary entries, photos, context items, in this order. */
function getSearchCandidates(sessionView: SearchedSessionView, searchedWords: readonly string[]): SearchCandidate[] {
  const labelBySourceId = new Map(sessionView.sources.map((source) => [source.id, source.label]));
  return [
    ...getTranscriptLineCandidates(sessionView, labelBySourceId),
    ...getSourceNoteCandidates(sessionView, labelBySourceId),
    ...getDiaryEntryCandidates(sessionView, searchedWords),
    ...getPhotoCandidates(sessionView),
    ...getContextCandidates(sessionView, searchedWords),
  ];
}

/** The transcript lines of all recordings; a line is found by its text and its speaker label. */
function getTranscriptLineCandidates(
  sessionView: SearchedSessionView,
  labelBySourceId: Map<string, string>,
): SearchCandidate[] {
  return sessionView.transcriptLines.map((transcriptLine) => ({
    createHit: () => ({
      id: `transcriptLine:${transcriptLine.id}`,
      label: labelBySourceId.get(transcriptLine.sourceId) ?? "",
      plainDateTimeMs: transcriptLine.plainDateTimeMs,
      atMediaMs: transcriptLine.atMediaMs,
      speaker: transcriptLine.speaker,
      text: transcriptLine.text,
      subjectSearch: { source: transcriptLine.sourceId, at: transcriptLine.atMediaMs },
      foundIn: { kind: "transcriptLine", transcriptLineId: transcriptLine.id },
    }),
    textToSearch: `${transcriptLine.speaker} ${transcriptLine.text}`,
  }));
}

/**
 * The notes on files; one with a time range is placed at the start of that range, one on the whole file has no time.
 */
function getSourceNoteCandidates(
  sessionView: SearchedSessionView,
  labelBySourceId: Map<string, string>,
): SearchCandidate[] {
  const startPlainDateTimeMsBySourceId = new Map(
    sessionView.sources.map((source) => [source.id, source.startPlainDateTimeMs]),
  );
  return sessionView.sourceNotes.map((sourceNote) => {
    const sourceStartPlainDateTimeMs = startPlainDateTimeMsBySourceId.get(sourceNote.sourceId) ?? null;
    const hasPlainDateTime = sourceStartPlainDateTimeMs !== null && sourceNote.fromMediaMs !== null;
    return {
      createHit: () => ({
        id: `sourceNote:${sourceNote.id}`,
        label: labelBySourceId.get(sourceNote.sourceId) ?? "",
        plainDateTimeMs: hasPlainDateTime ? sourceStartPlainDateTimeMs + sourceNote.fromMediaMs! : null,
        atMediaMs: sourceNote.fromMediaMs,
        speaker: "",
        text: sourceNote.text,
        subjectSearch: {
          source: sourceNote.sourceId,
          ...(sourceNote.fromMediaMs === null ? undefined : { at: sourceNote.fromMediaMs }),
        },
        foundIn: { kind: "sourceNote", sourceNoteId: sourceNote.id },
      }),
      textToSearch: sourceNote.text,
    };
  });
}

/**
 * The diary entries, found by short form and full text; shown is the text of the entry mode chosen for the entry, the
 * other one where that is empty or alone holds what was searched for. A context item with an entry is found as context
 * (with its title), not here a second time.
 */
function getDiaryEntryCandidates(
  sessionView: SearchedSessionView,
  searchedWords: readonly string[],
): SearchCandidate[] {
  return sessionView.diaryEntries
    .filter((diaryEntry) => diaryEntry.diaryEntryKind !== "context")
    .map((diaryEntry) => ({
      createHit: () => ({
        id: `diaryEntry:${diaryEntry.id}`,
        label: diaryEntry.label,
        plainDateTimeMs: diaryEntry.lookbackRange?.endPlainDateTimeMs ?? null,
        atMediaMs: null,
        speaker: "",
        text: getFoundEntryText(diaryEntry, searchedWords),
        subjectSearch: { diaryEntry: diaryEntry.id },
        foundIn: { kind: "diaryEntry", diaryEntryId: diaryEntry.id },
      }),
      textToSearch: `${diaryEntry.shortText} ${diaryEntry.fullText}`,
    }));
}

/**
 * The text of an entry to show as a hit: the chosen entry mode, or the other one if more searched words are side by
 * side there.
 */
function getFoundEntryText(
  { diaryEntryMode, shortText, fullText }: SearchedSessionView["diaryEntries"][number],
  searchedWords: readonly string[],
): string {
  const [chosenText, otherText] = diaryEntryMode === "short" ? [shortText, fullText] : [fullText, shortText];
  const isFoundBetterInOtherText =
    countSearchedWordsSideBySide(otherText, searchedWords.join(" ")) >
    countSearchedWordsSideBySide(chosenText, searchedWords.join(" "));
  return isFoundBetterInOtherText ? otherText : chosenText || otherText;
}

/** The photo subjects, found by what the description says of them. */
function getPhotoCandidates(sessionView: SearchedSessionView): SearchCandidate[] {
  return getPhotoSubjects(sessionView)
    .filter(hasImageDescription)
    .map((photoSubject) => ({
      createHit: () => ({
        id: `photo:${photoSubject.id}`,
        label: photoSubject.label,
        plainDateTimeMs: photoSubject.startPlainDateTimeMs,
        atMediaMs: null,
        speaker: "",
        text: photoSubject.imageDescription,
        subjectSearch: { source: photoSubject.id },
        foundIn: { kind: "imageDescription", imageSourceId: photoSubject.id },
      }),
      textToSearch: photoSubject.imageDescription,
    }));
}

/** The context items, found by title and text; they have no time. */
function getContextCandidates(sessionView: SearchedSessionView, searchedWords: readonly string[]): SearchCandidate[] {
  return sessionView.context.map((context) => ({
    createHit: () => ({
      id: `context:${context.key}`,
      label: getContextLabel(context),
      plainDateTimeMs: null,
      atMediaMs: null,
      speaker: "",
      text: [context.title, context.text].filter(Boolean).join(": "),
      subjectSearch: getContextSubjectSearch(context),
      foundIn: getContextFoundIn(context, sessionView, searchedWords),
    }),
    textToSearch: `${context.title} ${context.text}`,
  }));
}

/**
 * What the room points out for a found context item: the text field of its entry, for an image the field
 * “Bildbeschreibung” unless more searched words are side by side in its title, otherwise the file (its title or the
 * text it holds).
 */
function getContextFoundIn(
  context: ContextView,
  sessionView: SearchedSessionView,
  searchedWords: readonly string[],
): TranscriptionPlace {
  if (context.diaryEntryId !== null) return { kind: "diaryEntry", diaryEntryId: context.diaryEntryId };
  const imageDescription = sessionView.sources.find((source) => source.id === context.sourceId)?.imageDescription ?? "";
  const descriptionWordCount = countSearchedWordsSideBySide(imageDescription, searchedWords.join(" "));
  const isFoundInDescription =
    descriptionWordCount > 0 &&
    descriptionWordCount >= countSearchedWordsSideBySide(context.title, searchedWords.join(" "));
  return context.sourceId !== null && isFoundInDescription
    ? { kind: "imageDescription", imageSourceId: context.sourceId }
    : { kind: "context", contextKey: context.key };
}
