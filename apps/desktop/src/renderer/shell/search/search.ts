/**
 * The search itself, without React: what of a session can be found (transcript, notes, diary, sources, episodes) and
 * which of it matches a query. Everything is already in the session's view, so nothing asks the main process.
 * Searching ignores case, accents, quotation marks and punctuation around the words typed; several words must all
 * occur. The dialog is `Search.tsx`.
 */
import { toPlainTimeString, type PlainDateTimeMs } from "@feldspur/core/time";
import type { SessionView } from "../../../shared/api/index.ts";
import { normalizeForComparing, splitNormalizedWords } from "../../platform/index.ts";
import type { TranscriptionSearchMark } from "../../rooms/transcription/index.ts";
import { parsePlainTimeStringRange } from "./searchQuery.ts";
import type { JumpTargetKind, JumpTargetSearch } from "./jumpTarget.ts";

/** Something that can be found, and at the same time a hit: what all hits have, and what its kind points at. */
export type Hit = { [K in JumpTargetKind]: HitBase & { kind: K } & PointsAt[K] }[JumpTargetKind];

/** The few words the entries need in the UI language; the dialog passes them from the catalog. */
export interface SearchWords {
  /** The language these words are in; the index is rebuilt when it changes. */
  language: string;
  /** In place of the text of a diary entry that has none yet. */
  untyped: string;
  /** Appended to a work note that is ticked off. */
  done: string;
  /** Short name of an episode. */
  episode: (episodeNumber: number) => string;
}

/**
 * Everything in a session that can be found, in the order of the time of day; entries without one come last.
 * Built by `indexSession`, searched by `search`.
 */
export type SearchIndex = readonly SearchEntry[];

/** The hits of one session. */
export interface HitGroup {
  sessionId: string;
  hits: Hit[];
  /** All matches in this session, also those beyond the limit. */
  total: number;
}

/** What every hit has, whatever it points at. */
interface HitBase {
  /**
   * Point on the timeline for sorting and display (`PlainDateTimeMs`, date and time at the session's place); `null`
   * without a place there.
   */
  plainDateTimeMs: PlainDateTimeMs | null;
  /** End of the range on the timeline, for what lasts (episodes); a time of day inside it finds the hit too. */
  endPlainDateTimeMs?: PlainDateTimeMs;
  /** Short name in front of the hit: “V-02”, “T-02 · 2”, “Episode 3”. */
  label: string;
  /** Who speaks (transcript lines only); searched and shown in front of the text. */
  speaker?: string;
  text: string;
}

/**
 * Per kind of jump target, what a hit of that kind points at. A new kind in `ROOM_PLACE_BY_JUMP_TARGET_KIND`
 * (`jumpTarget.ts`) does not compile without its entry.
 */
interface PointsAt {
  /** The line, its source and the point in it, in ms from the start of the file. */
  transcriptLine: { transcriptLineId: string; source: string; atMediaMs: number };
  /** The note, its source and, for a note at a point, that point in ms from the start of the file. */
  note: { sourceNoteId: string; source: string; atMediaMs?: number };
  /** The diary entry itself, so that its page and its text can be found. */
  diaryEntry: { diaryEntry: string };
  /** The source as a whole. */
  source: { source: string };
  /** The image the description belongs to. */
  imageDescription: { source: string };
  /** The number of the episode. */
  episode: { episode: number };
}

/** A hit of one kind. */
type HitOf<K extends JumpTargetKind> = Extract<Hit, { kind: K }>;

/** A findable entry together with what a query is compared against. */
interface SearchEntry {
  hit: Hit;
  /** Label, speaker and text in the form for comparing, normalized once when the index is built. */
  normalizedText: string;
  /**
   * Time of day the entry covers, as “hh:mm:ss” (compares like the time itself); `null` without a place on the
   * timeline. An episode covers its whole stretch, everything else one moment (both are equal). Compared as text,
   * so a stretch past midnight is found only up to midnight.
   */
  startPlainTimeString: string | null;
  endPlainTimeString: string | null;
}

/** What the finders share: the sources' short names and start times by id, and the words in the UI language. */
interface Lookup {
  labelBySourceId: ReadonlyMap<string, string>;
  startBySourceId: ReadonlyMap<string, PlainDateTimeMs | null>;
  searchWords: SearchWords;
}

/** Per kind, how its entries are read out of a session's view. A new kind of jump target needs its finder here. */
const HIT_FINDERS: { [K in JumpTargetKind]: (sessionView: SessionView, lookup: Lookup) => HitOf<K>[] } = {
  transcriptLine: (sessionView, { labelBySourceId }) =>
    sessionView.transcriptLines.map((transcriptLine) => ({
      kind: "transcriptLine",
      transcriptLineId: transcriptLine.id,
      source: transcriptLine.sourceId,
      atMediaMs: transcriptLine.atMediaMs,
      plainDateTimeMs: transcriptLine.plainDateTimeMs,
      label: labelBySourceId.get(transcriptLine.sourceId) ?? "?",
      speaker: transcriptLine.speaker || undefined,
      text: transcriptLine.text,
    })),
  note: (sessionView, { labelBySourceId, startBySourceId, searchWords }) =>
    sessionView.sourceNotes.map((note) => {
      const sourceStartPlainDateTimeMs = startBySourceId.get(note.sourceId);
      return {
        kind: "note",
        sourceNoteId: note.id,
        source: note.sourceId,
        atMediaMs: note.fromMediaMs ?? undefined,
        plainDateTimeMs:
          sourceStartPlainDateTimeMs == null ? null : sourceStartPlainDateTimeMs + (note.fromMediaMs ?? 0),
        label: labelBySourceId.get(note.sourceId) ?? "?",
        text: note.done ? `${note.text} · ${searchWords.done}` : note.text,
      };
    }),
  // The label is the entry's own, as on the axis and in the task “Tagebuch” (“T-02 · 2”, “K 2”, “T · 3”).
  diaryEntry: (sessionView, { searchWords }) =>
    sessionView.diaryEntries.map((diaryEntry) => ({
      kind: "diaryEntry",
      diaryEntry: diaryEntry.id,
      plainDateTimeMs: diaryEntry.lookbackRange?.endPlainDateTimeMs ?? null,
      label: diaryEntry.label,
      text: [diaryEntry.shortText, diaryEntry.fullText].filter(Boolean).join(" · ") || searchWords.untyped,
    })),
  // What a position rests on is not searched: it arrives as a kind (`placementBasisKind`), and its sentence differs per
  // language.
  source: (sessionView) =>
    sessionView.sources.map((source) => ({
      kind: "source",
      source: source.id,
      plainDateTimeMs: source.startPlainDateTimeMs,
      label: source.label,
      text: [source.fileName, source.deviceLabel, source.personName].filter(Boolean).join(" · "),
    })),
  imageDescription: (sessionView) =>
    sessionView.sources
      .filter((source) => source.imageDescription !== "" && isDescribable(sessionView, source))
      .map((source) => ({
        kind: "imageDescription",
        source: source.id,
        plainDateTimeMs: source.startPlainDateTimeMs,
        label: source.label,
        text: source.imageDescription,
      })),
  episode: (sessionView, { searchWords }) =>
    (sessionView.episodes ?? []).map((episode) => ({
      kind: "episode",
      episode: episode.index,
      plainDateTimeMs: episode.startPlainDateTimeMs,
      endPlainDateTimeMs: episode.endPlainDateTimeMs,
      label: searchWords.episode(episode.index),
      text: `${toPlainTimeString(episode.startPlainDateTimeMs)}–${toPlainTimeString(episode.endPlainDateTimeMs)} · ${episode.sourceLabels.join(", ")}`,
    })),
};

/** The index last built for a view, with the words it was built with; gone as soon as the view is. */
const BUILT_SEARCH_INDICES = new WeakMap<SessionView, { language: string; index: SearchIndex }>();

/**
 * The entries that match a query. A time of day such as “10:15” also finds everything in that minute.
 *
 * @param limit At most this many hits are returned; `total` still counts all.
 */
export function search(searchIndex: SearchIndex, query: string, limit: number): { hits: Hit[]; total: number } {
  const queryTerms = splitNormalizedWords(query);
  if (!queryTerms.length) return { hits: [], total: 0 };
  const hits: Hit[] = [];
  let total = 0;
  for (const searchEntry of searchIndex) {
    if (!queryTerms.every((term) => matches(searchEntry, term))) continue;
    total++;
    if (hits.length < limit) hits.push(searchEntry.hit);
  }
  return { hits, total };
}

/**
 * The index of one session: every findable entry with its text normalized for comparing.
 *
 * Why a plain list in the renderer, searched from front to back: the session's view already holds every text there
 * is to find, so searching needs no round trip to the main process and no second copy of the data that could go
 * stale. Building costs one pass over the view and one sort, a keystroke then only compares strings; at the sizes
 * projects have (a long session has a few thousand entries) that stays well below a frame. The index is kept per
 * view, so it is built once when a session's data changes, not on every render or keystroke.
 *
 * Where this ends: the search over all sessions needs every session's view in the renderer. Should projects grow
 * beyond some ten thousand entries, the place for the index is the database (SQLite FTS5 in the main process, kept up
 * to date on write), with this module reduced to asking it.
 *
 * @param searchWords The words in the UI language; the index of a view is kept until its `language` changes.
 */
export function indexSession(sessionView: SessionView, searchWords: SearchWords): SearchIndex {
  const builtSearchIndex = BUILT_SEARCH_INDICES.get(sessionView);
  if (builtSearchIndex?.language === searchWords.language) return builtSearchIndex.index;
  const lookup: Lookup = {
    labelBySourceId: new Map(sessionView.sources.map((source) => [source.id, source.label])),
    startBySourceId: new Map(sessionView.sources.map((source) => [source.id, source.startPlainDateTimeMs])),
    searchWords,
  };
  const searchIndex = Object.values(HIT_FINDERS)
    .flatMap((find): Hit[] => find(sessionView, lookup))
    .sort((a, b) => (a.plainDateTimeMs ?? Infinity) - (b.plainDateTimeMs ?? Infinity))
    .map((hit) => {
      const startPlainTimeString = hit.plainDateTimeMs === null ? null : toPlainTimeString(hit.plainDateTimeMs);
      const endPlainTimeString =
        hit.endPlainDateTimeMs === undefined || startPlainTimeString === null
          ? startPlainTimeString
          : toPlainTimeString(hit.endPlainDateTimeMs);
      return {
        hit,
        normalizedText: normalizeForComparing(`${hit.label} ${hit.speaker ?? ""} ${hit.text}`),
        startPlainTimeString,
        endPlainTimeString,
      };
    });
  BUILT_SEARCH_INDICES.set(sessionView, { language: searchWords.language, index: searchIndex });
  return searchIndex;
}

/** The jump target a hit points at, as the address of its room carries it. */
export function toJumpTargetSearch(hit: Hit): JumpTargetSearch {
  if (hit.kind === "diaryEntry") return { diaryEntry: hit.diaryEntry };
  if (hit.kind === "episode") return { episode: hit.episode };
  const atMediaMs = hit.kind === "source" || hit.kind === "imageDescription" ? undefined : hit.atMediaMs;
  return atMediaMs === undefined ? { source: hit.source } : { source: hit.source, at: atMediaMs };
}

/**
 * What the room “Transkription” points out and marks for a hit that leads there; `undefined` for a hit that leads to
 * another room.
 *
 * @param searchQuery What was typed into the search.
 */
export function toSearchMark(hit: Hit, searchQuery: string): TranscriptionSearchMark | undefined {
  switch (hit.kind) {
    case "transcriptLine":
      return { foundIn: { kind: "transcriptLine", transcriptLineId: hit.transcriptLineId }, searchQuery };
    case "note":
      return { foundIn: { kind: "sourceNote", sourceNoteId: hit.sourceNoteId }, searchQuery };
    case "imageDescription":
      return { foundIn: { kind: "imageDescription", imageSourceId: hit.source }, searchQuery };
    case "diaryEntry":
      return { foundIn: { kind: "diaryEntry", diaryEntryId: hit.diaryEntry }, searchQuery };
    default:
      return undefined;
  }
}

/**
 * The jump target a hit points at in the room “Vorschau”, which knows places only by their session time. A hit without
 * one (a file without a time) names none: the preview then opens where it was last seen.
 */
export function toPreviewSearch({ plainDateTimeMs }: Hit): JumpTargetSearch {
  return plainDateTimeMs === null ? {} : { plainDateTimeMs };
}

/**
 * Searches several sessions and keeps the hits apart by session, in the order given.
 *
 * @param sessions Per session its id and its index (`indexSession`); `null` while its view is not there.
 * @param limit At most this many hits in all; the sessions further down get what is left.
 * @returns The sessions with at least one match, and the number of all matches.
 */
export function searchSessions(
  sessions: readonly { id: string; index: SearchIndex | null }[],
  query: string,
  limit: number,
): { groups: HitGroup[]; total: number } {
  const hitGroups: HitGroup[] = [];
  let total = 0;
  let hitsLeft = limit;
  for (const session of sessions) {
    if (!session.index) continue;
    const sessionHits = search(session.index, query, hitsLeft);
    if (!sessionHits.total) continue;
    total += sessionHits.total;
    hitsLeft -= sessionHits.hits.length;
    hitGroups.push({ sessionId: session.id, hits: sessionHits.hits, total: sessionHits.total });
  }
  return { groups: hitGroups, total };
}

/** Whether “Transkription” has a sheet for the image: a photo, or an image kept as context, but no diary scan. */
function isDescribable(sessionView: SessionView, image: SessionView["sources"][number]) {
  return image.sourceKind === "photo" || sessionView.context.some((context) => context.sourceId === image.id);
}

/**
 * Whether one word of a query fits an entry. A time of day (“10:15”, “9:05:30”) fits everything at that minute or
 * second, and an episode that runs through it; it is also found where it is written in a text.
 */
function matches(searchEntry: SearchEntry, term: string): boolean {
  if (searchEntry.normalizedText.includes(term)) return true;
  const timeRange = parsePlainTimeStringRange(term);
  return (
    timeRange !== null &&
    searchEntry.startPlainTimeString !== null &&
    searchEntry.startPlainTimeString <= timeRange.endPlainTimeString &&
    searchEntry.endPlainTimeString! >= timeRange.startPlainTimeString
  );
}
