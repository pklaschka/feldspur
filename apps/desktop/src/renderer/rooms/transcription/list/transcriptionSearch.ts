/**
 * The search of the room “Transkription” (“Im Transkript suchen”): finds the words typed in the lines of all
 * recordings, in the texts of the diary entries, in the descriptions of the photos, in the context items and in the notes on files. Computed in the
 * renderer from the session's view; pure, tested in `apps/desktop/test/room-transcription-search.test.ts`.
 *
 * It walks everything once per query. Measured at 5 000 lines (test “stays fast”): a few milliseconds; the list reads
 * the query through `useDeferredValue`, so typing never waits for it.
 */
import type { SessionView } from "../../../../shared/api.ts";
import { normalizeForComparing, splitNormalizedWords } from "../../../platform/index.ts";
import { getPhotoImagePlaces, hasImageDescription } from "../photo/photoDescriptionOrder.ts";
import type { TranscriptionHighlight } from "../store.ts";
import type { TranscriptionSubjectSearch } from "../subject.ts";
import { getContextLabel, getContextSubjectSearch } from "../subject.ts";

/** From how many characters on the field searches; below, the list shows its sections. */
const MIN_SEARCH_TEXT_LENGTH = 2;

/** How many hits the list shows at most; beyond that it asks to type more exactly. */
export const MAX_SEARCH_HIT_COUNT = 200;

/** One place the search found. */
export interface TranscriptionSearchHit {
  /** Unique among the hits. */
  id: string;
  /**
   * Short label of what was found in: the recording (“V-02”), the diary entry (“T-02 · 2”), the photo (“F-003”), the
   * context item (“K 1”).
   */
  label: string;
  /** Where the hit lies on the time axis; `null` without a time (context, a recording without a place). */
  plainDateTimeMs: number | null;
  /** For a line or a note with a span: the point in the recording, in ms from the start of the file; else `null`. */
  atMediaMs: number | null;
  /** Speaker label of a line (“B1”); empty otherwise. */
  speaker: string;
  /** The sentence found, shown with the words marked. */
  text: string;
  /** Where the hit opens, as values of the room's address. */
  subjectSearch: TranscriptionSubjectSearch;
  /** What the room points out after the jump; `null` for nothing. */
  highlight: TranscriptionHighlight | null;
}

/** What a search came to. */
export interface TranscriptionSearchResult {
  /** The hits to show, by time; those without a time last. At most `MAX_SEARCH_HIT_COUNT`. */
  hits: TranscriptionSearchHit[];
  /** How many places matched in all. */
  hitCount: number;
}

/** Whether a text of the field is long enough to search for. */
export const isSearching = (listSearchText: string) => listSearchText.trim().length >= MIN_SEARCH_TEXT_LENGTH;

/** Something that can be found: the hit it would be, and the text the words are looked for in. */
interface SearchCandidate {
  hit: TranscriptionSearchHit;
  searchedText: string;
}

type SearchedSessionView = Pick<
  SessionView,
  "sources" | "transcriptLines" | "diaryEntries" | "context" | "sourceNotes"
>;

/** The transcript lines of all recordings; a line is found by its text and its speaker label. */
function getTranscriptLineCandidates(
  sessionView: SearchedSessionView,
  labelBySourceId: Map<string, string>,
): SearchCandidate[] {
  return sessionView.transcriptLines.map((transcriptLine) => ({
    hit: {
      id: `transcriptLine:${transcriptLine.id}`,
      label: labelBySourceId.get(transcriptLine.sourceId) ?? "",
      plainDateTimeMs: transcriptLine.plainDateTimeMs,
      atMediaMs: transcriptLine.atMediaMs,
      speaker: transcriptLine.speaker,
      text: transcriptLine.text,
      subjectSearch: { source: transcriptLine.sourceId, at: transcriptLine.atMediaMs },
      highlight: { kind: "transcriptLine", transcriptLineId: transcriptLine.id },
    },
    searchedText: `${transcriptLine.speaker} ${transcriptLine.text}`,
  }));
}

/** The notes on files; one with a span of time lies at its start, one on the whole file has no time. */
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
      hit: {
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
        highlight: { kind: "sourceNote", sourceNoteId: sourceNote.id },
      },
      searchedText: sourceNote.text,
    };
  });
}

/**
 * The diary entries, found by short form and full text; shown is the text of the form chosen for the entry, the other
 * one where that is empty. A context item with an entry is found as context (with its title), not here a second time.
 */
function getDiaryEntryCandidates(sessionView: SearchedSessionView): SearchCandidate[] {
  return sessionView.diaryEntries
    .filter((diaryEntry) => diaryEntry.kind !== "context")
    .map((diaryEntry) => ({
      hit: {
        id: `diaryEntry:${diaryEntry.id}`,
        label: diaryEntry.label,
        plainDateTimeMs: diaryEntry.lookbackRange?.endPlainDateTimeMs ?? null,
        atMediaMs: null,
        speaker: "",
        text:
          diaryEntry.mode === "short"
            ? diaryEntry.shortText || diaryEntry.fullText
            : diaryEntry.fullText || diaryEntry.shortText,
        subjectSearch: { diaryEntry: diaryEntry.id },
        highlight: null,
      },
      searchedText: `${diaryEntry.shortText} ${diaryEntry.fullText}`,
    }));
}

/** The photos, found by what the description says of them; each further image is a place of its own. */
function getPhotoCandidates(sessionView: SearchedSessionView): SearchCandidate[] {
  return getPhotoImagePlaces(sessionView)
    .filter(({ image }) => hasImageDescription(image))
    .map(({ photo, image }) => ({
      hit: {
        id: `photo:${image.id}`,
        label: image.label,
        plainDateTimeMs: photo.startPlainDateTimeMs,
        atMediaMs: null,
        speaker: "",
        text: image.imageDescription,
        subjectSearch: { source: image.id },
        highlight: null,
      },
      searchedText: image.imageDescription,
    }));
}

/** The context items, found by title and text; they have no time. */
function getContextCandidates(sessionView: SearchedSessionView): SearchCandidate[] {
  return sessionView.context.map((context) => ({
    hit: {
      id: `context:${context.key}`,
      label: getContextLabel(context),
      plainDateTimeMs: null,
      atMediaMs: null,
      speaker: "",
      text: [context.title, context.text].filter(Boolean).join(": "),
      subjectSearch: getContextSubjectSearch(context),
      highlight: null,
    },
    searchedText: `${context.title} ${context.text}`,
  }));
}

/** Everything of the session that can be found: lines, notes, diary entries, photos, context items, in this order. */
function getSearchCandidates(sessionView: SearchedSessionView): SearchCandidate[] {
  const labelBySourceId = new Map(sessionView.sources.map((source) => [source.id, source.label]));
  return [
    ...getTranscriptLineCandidates(sessionView, labelBySourceId),
    ...getSourceNoteCandidates(sessionView, labelBySourceId),
    ...getDiaryEntryCandidates(sessionView),
    ...getPhotoCandidates(sessionView),
    ...getContextCandidates(sessionView),
  ];
}

/**
 * Searches the session for a text. Every word typed must occur (anywhere in a line with its speaker label, in the
 * short form or full text of an entry, in title or text of a context item, in a note); accents and case do not count,
 * as in the search of the header.
 *
 * @param listSearchText What stands in the field; shorter than `MIN_SEARCH_TEXT_LENGTH` finds nothing.
 */
export function searchTranscription(
  sessionView: SearchedSessionView,
  listSearchText: string,
): TranscriptionSearchResult {
  const searchedWords = splitNormalizedWords(listSearchText);
  if (!isSearching(listSearchText) || searchedWords.length === 0) return { hits: [], hitCount: 0 };
  const matchingHits = getSearchCandidates(sessionView)
    .filter(({ searchedText }) => {
      const normalizedText = normalizeForComparing(searchedText);
      return searchedWords.every((searchedWord) => normalizedText.includes(searchedWord));
    })
    .map(({ hit }) => hit);
  // Stable: hits at the same time, and all without one, keep the order lines, notes, entries, photos, context.
  const sortedHits = matchingHits.toSorted(
    (a, b) => (a.plainDateTimeMs ?? Number.POSITIVE_INFINITY) - (b.plainDateTimeMs ?? Number.POSITIVE_INFINITY),
  );
  return { hits: sortedHits.slice(0, MAX_SEARCH_HIT_COUNT), hitCount: sortedHits.length };
}
