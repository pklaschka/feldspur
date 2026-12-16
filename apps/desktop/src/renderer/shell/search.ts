/**
 * The search itself, without React: what of a session can be found (transcript, notes, diary, sources, episodes) and
 * which of it matches a query. Everything is already in the session's view, so nothing asks the main process.
 * Searching ignores case and accents; several words must all occur. The dialog is `Search.tsx`.
 */
import { toPlainTimeString, type PlainDateTimeMs } from "@feldspur/core/time";
import type { SessionView } from "../../shared/api.ts";
import type { SpotKind, SpotSearch } from "./spot.ts";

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

/** Per kind of spot, what a hit of that kind points at. A new kind in `ROOM_OF` does not compile without its entry. */
interface PointsAt {
  /** The source of the line and the point in it, in ms from the start of the file. */
  line: { source: string; atMediaMs: number };
  /** The source of the note and, for a note at a point, that point in ms from the start of the file. */
  note: { source: string; atMediaMs?: number };
  /** The diary entry itself, so that its page and its text can be found. */
  diary: { entry: string };
  /** The source as a whole. */
  source: { source: string };
  /** The number of the episode. */
  episode: { episode: number };
}

/** Something that can be found, and at the same time a hit: what all hits have, and what its kind points at. */
export type Hit = { [K in SpotKind]: HitBase & { kind: K } & PointsAt[K] }[SpotKind];

/** A hit of one kind. */
type HitOf<K extends SpotKind> = Extract<Hit, { kind: K }>;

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
  /** Short name of a diary entry whose page is unknown. */
  diary: string;
}

/** Form for comparing: without accents, lower case, ß as ss. */
const foldForComparing = (text: string) =>
  text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/ß/g, "ss");
const splitFoldedWords = (query: string) => foldForComparing(query).split(/\s+/).filter(Boolean);

/** A findable entry together with what a query is compared against. */
interface SearchEntry {
  hit: Hit;
  /** Label, speaker and text in the form for comparing, folded once when the index is built. */
  foldedText: string;
  /**
   * Time of day the entry covers, as “hh:mm:ss” (compares like the time itself); `null` without a place on the
   * timeline. An episode covers its whole stretch, everything else one moment (both are equal). Compared as text,
   * so a stretch past midnight is found only up to midnight.
   */
  startPlainTimeString: string | null;
  endPlainTimeString: string | null;
}

/**
 * Everything in a session that can be found, in the order of the time of day; entries without one come last.
 * Built by `indexSession`, searched by `search`.
 */
export type SearchIndex = readonly SearchEntry[];

/** What the finders share: the sources' short names and start times by id, and the words in the UI language. */
interface Lookup {
  labelBySourceId: ReadonlyMap<string, string>;
  startBySourceId: ReadonlyMap<string, PlainDateTimeMs | null>;
  searchWords: SearchWords;
}

/** Per kind, how its entries are read out of a session's view. A new kind of spot needs its finder here. */
const HIT_FINDERS: { [K in SpotKind]: (sessionView: SessionView, lookup: Lookup) => HitOf<K>[] } = {
  line: (sessionView, { labelBySourceId }) =>
    sessionView.transcript.map((line) => ({
      kind: "line",
      source: line.sourceId,
      atMediaMs: line.atMediaMs,
      plainDateTimeMs: line.plainDateTimeMs,
      label: labelBySourceId.get(line.sourceId) ?? "?",
      speaker: line.speaker || undefined,
      text: line.text,
    })),
  note: (sessionView, { labelBySourceId, startBySourceId, searchWords }) =>
    sessionView.notes.map((note) => {
      const sourceStartPlainDateTimeMs = startBySourceId.get(note.sourceId);
      return {
        kind: "note",
        source: note.sourceId,
        atMediaMs: note.fromMediaMs ?? undefined,
        plainDateTimeMs:
          sourceStartPlainDateTimeMs == null ? null : sourceStartPlainDateTimeMs + (note.fromMediaMs ?? 0),
        label: labelBySourceId.get(note.sourceId) ?? "?",
        text: note.done ? `${note.text} · ${searchWords.done}` : note.text,
      };
    }),
  diary: (sessionView, { labelBySourceId, searchWords }) =>
    sessionView.diary.map((diaryEntry) => {
      const firstPageRegion = diaryEntry.regions[0];
      return {
        kind: "diary",
        entry: diaryEntry.id,
        plainDateTimeMs: diaryEntry.lookbackRange?.endPlainDateTimeMs ?? null,
        label: `${(firstPageRegion && labelBySourceId.get(firstPageRegion.sourceId)) ?? searchWords.diary} · ${diaryEntry.number}`,
        text: [diaryEntry.shortText, diaryEntry.fullText].filter(Boolean).join(" · ") || searchWords.untyped,
      };
    }),
  // What a position rests on is not searched: it arrives as a kind (`basisKind`), and its sentence differs per
  // language.
  source: (sessionView) =>
    sessionView.sources.map((source) => ({
      kind: "source",
      source: source.id,
      plainDateTimeMs: source.startPlainDateTimeMs,
      label: source.label,
      text: [source.fileName, source.deviceLabel, source.personName].filter(Boolean).join(" · "),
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
const BUILT_SEARCH_INDEXES = new WeakMap<SessionView, { language: string; index: SearchIndex }>();

/**
 * The index of one session: every findable entry with its text folded for comparing.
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
  const builtSearchIndex = BUILT_SEARCH_INDEXES.get(sessionView);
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
        foldedText: foldForComparing(`${hit.label} ${hit.speaker ?? ""} ${hit.text}`),
        startPlainTimeString,
        endPlainTimeString,
      };
    });
  BUILT_SEARCH_INDEXES.set(sessionView, { language: searchWords.language, index: searchIndex });
  return searchIndex;
}

/**
 * The entries that match a query. A time of day such as “10:15” also finds everything in that minute.
 *
 * @param limit At most this many hits are returned; `total` still counts all.
 */
export function search(searchIndex: SearchIndex, query: string, limit: number): { hits: Hit[]; total: number } {
  const queryTerms = splitFoldedWords(query);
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

/** A time of day as people type it: hours with one or two digits, minutes, optionally seconds. */
const PLAIN_TIME_STRING_PATTERN = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/;

/**
 * Whether one word of a query fits an entry. A time of day (“10:15”, “9:05:30”) fits everything at that minute or
 * second, and an episode that runs through it; it is also found where it is written in a text.
 */
function matches(searchEntry: SearchEntry, term: string): boolean {
  if (searchEntry.foldedText.includes(term)) return true;
  const timeRange = parsePlainTimeStringRange(term);
  return (
    timeRange !== null &&
    searchEntry.startPlainTimeString !== null &&
    searchEntry.startPlainTimeString <= timeRange.endPlainTimeString &&
    searchEntry.endPlainTimeString! >= timeRange.startPlainTimeString
  );
}

/** The time of day a word names, as the first and last “hh:mm:ss” it covers; `null` if the word is no time. */
function parsePlainTimeStringRange(term: string): { startPlainTimeString: string; endPlainTimeString: string } | null {
  const plainTimeMatch = PLAIN_TIME_STRING_PATTERN.exec(term);
  if (!plainTimeMatch) return null;
  const [, hours, minutes, seconds] = plainTimeMatch;
  const minuteText = `${hours!.padStart(2, "0")}:${minutes}`;
  return seconds
    ? { startPlainTimeString: `${minuteText}:${seconds}`, endPlainTimeString: `${minuteText}:${seconds}` }
    : { startPlainTimeString: `${minuteText}:00`, endPlainTimeString: `${minuteText}:59` };
}

/** Splits a text into pieces, those that match the query marked (for display). */
export function highlight(text: string, query: string): { text: string; hit: boolean }[] {
  const queryTerms = splitFoldedWords(query);
  if (!queryTerms.length) return [{ text, hit: false }];
  const folded = foldForComparing(text);
  // Folding can change the length (ß becomes ss); then the positions no longer fit and nothing is marked.
  if (folded.length !== text.length) return [{ text, hit: false }];
  const marked = Array.from({ length: text.length }, () => false);
  for (const term of queryTerms) {
    for (let hitIndex = folded.indexOf(term); hitIndex >= 0; hitIndex = folded.indexOf(term, hitIndex + 1))
      marked.fill(true, hitIndex, hitIndex + term.length);
  }
  const highlightedParts: { text: string; hit: boolean }[] = [];
  for (let charIndex = 0; charIndex < text.length; charIndex++) {
    const lastPart = highlightedParts.at(-1);
    if (lastPart && lastPart.hit === marked[charIndex]) lastPart.text += text[charIndex];
    else highlightedParts.push({ text: text[charIndex]!, hit: marked[charIndex]! });
  }
  return highlightedParts;
}

/** Whether the query is a time of day (“10:15”, “9:05:30”); then “nothing found” is worded for a time. */
export function isPlainTimeStringQuery(query: string): boolean {
  return PLAIN_TIME_STRING_PATTERN.test(query.trim());
}

/** The spot a hit points at, as the address of its room carries it. */
export function toSpot(hit: Hit): SpotSearch {
  if (hit.kind === "diary") return { entry: hit.entry };
  if (hit.kind === "episode") return { episode: hit.episode };
  const atMediaMs = hit.kind === "source" ? undefined : hit.atMediaMs;
  return atMediaMs === undefined ? { source: hit.source } : { source: hit.source, at: atMediaMs };
}

/** The hits of one session. */
export interface HitGroup {
  sessionId: string;
  hits: Hit[];
  /** All matches in this session, also those beyond the limit. */
  total: number;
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
