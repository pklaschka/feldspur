/**
 * The search itself, without React: what of a session can be found (transcript, notes, diary, sources, episodes) and
 * which of it matches a query. Everything is already in the session's view, so nothing asks the main process.
 * Searching ignores case and accents; several words must all occur. The dialog is `Search.tsx`.
 */
import { formatClock } from "@feldspur/core/time";
import type { SessionView } from "../../shared/api.ts";
import type { SpotKind, SpotSearch } from "./spot.ts";

/** Something that can be found, and at the same time a hit. */
export interface Hit {
  kind: SpotKind;
  /** What the hit points at: a source (line, note, source), a diary entry or the number of an episode. */
  target: string;
  /** Point in the recording (transcript line, note at a point), in ms from the start of the file. */
  atMs?: number;
  /** Time of day for sorting and display (session's local time, ms); `null` without a place on the timeline. */
  clockMs: number | null;
  /** Short name in front of the hit: “V-02”, “T-02 · 2”, “Episode 3”. */
  label: string;
  /** Who speaks (transcript lines only); searched and shown in front of the text. */
  speaker?: string;
  text: string;
}

/** The few words the entries need in the UI language; the dialog passes them from the catalog. */
export interface SearchWords {
  /** In place of the text of a diary entry that has none yet. */
  untyped: string;
  /** Appended to a work note that is ticked off. */
  done: string;
  /** Short name of an episode. */
  episode: (index: number) => string;
  /** Short name of a diary entry whose page is unknown. */
  diary: string;
}

/** Form for comparing: without accents, lower case, ß as ss. */
const fold = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/ß/g, "ss");
const words = (query: string) => fold(query).split(/\s+/).filter(Boolean);

/** A findable entry together with what a query is compared against. */
interface Entry {
  hit: Hit;
  /** Label, speaker, text and time of day in the form for comparing, folded once when the index is built. */
  hay: string;
}

/**
 * Everything in a session that can be found, in the order of the time of day; entries without one come last.
 * Built by `indexSession`, searched by `search`.
 */
export type SearchIndex = readonly Entry[];

/** What the finders share: the sources' short names and start times by id, and the words in the UI language. */
interface Lookup {
  label: ReadonlyMap<string, string>;
  start: ReadonlyMap<string, number | null>;
  words: SearchWords;
}

/** Per kind, how its entries are read out of a session's view. A new kind of spot needs its finder here. */
const FIND: { [K in SpotKind]: (view: SessionView, lookup: Lookup) => Hit[] } = {
  line: (view, { label }) =>
    view.transcript.map((line) => ({
      kind: "line",
      target: line.sourceId,
      atMs: line.atMs,
      clockMs: line.clockMs,
      label: label.get(line.sourceId) ?? "?",
      speaker: line.speaker || undefined,
      text: line.text,
    })),
  note: (view, { label, start, words: w }) =>
    view.notes.map((note) => {
      const from = start.get(note.sourceId);
      return {
        kind: "note",
        target: note.sourceId,
        atMs: note.fromMs ?? undefined,
        clockMs: from == null ? null : from + (note.fromMs ?? 0),
        label: label.get(note.sourceId) ?? "?",
        text: note.done ? `${note.text} · ${w.done}` : note.text,
      };
    }),
  diary: (view, { label, words: w }) =>
    view.diary.map((entry) => {
      const page = entry.regions[0];
      return {
        kind: "diary",
        target: entry.id,
        clockMs: entry.window?.toMs ?? null,
        label: `${(page && label.get(page.sourceId)) ?? w.diary} · ${entry.number}`,
        text: [entry.shortText, entry.fullText].filter(Boolean).join(" · ") || w.untyped,
      };
    }),
  source: (view) =>
    view.rows.map((row) => ({
      kind: "source",
      target: row.id,
      clockMs: row.startMs,
      label: row.label,
      text: [row.fileName, row.deviceLabel, row.personName, row.basis].filter(Boolean).join(" · "),
    })),
  episode: (view, { words: w }) =>
    (view.episodes ?? []).map((episode) => ({
      kind: "episode",
      target: String(episode.index),
      clockMs: episode.startMs,
      label: w.episode(episode.index),
      text: `${formatClock(episode.startMs)}–${formatClock(episode.endMs)} · ${episode.sourceLabels.join(", ")}`,
    })),
};

/** The index last built for a view, with the words it was built with; gone as soon as the view is. */
const BUILT = new WeakMap<SessionView, { words: SearchWords; index: SearchIndex }>();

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
 * @param w The words in the UI language; keep the same object between calls (the index is rebuilt when it changes).
 */
export function indexSession(view: SessionView, w: SearchWords): SearchIndex {
  const built = BUILT.get(view);
  if (built?.words === w) return built.index;
  const lookup: Lookup = {
    label: new Map(view.rows.map((row) => [row.id, row.label])),
    start: new Map(view.rows.map((row) => [row.id, row.startMs])),
    words: w,
  };
  const index = Object.values(FIND)
    .flatMap((find) => find(view, lookup))
    .sort((a, b) => (a.clockMs ?? Infinity) - (b.clockMs ?? Infinity))
    .map((hit) => {
      const clock = hit.clockMs === null ? "" : formatClock(hit.clockMs);
      return { hit, hay: fold(`${hit.label} ${hit.speaker ?? ""} ${hit.text} ${clock}`) };
    });
  BUILT.set(view, { words: w, index });
  return index;
}

/**
 * The entries that match a query. A time of day such as “10:15” also finds everything in that minute.
 *
 * @param limit At most this many hits are returned; `total` still counts all.
 */
export function search(index: SearchIndex, query: string, limit: number): { hits: Hit[]; total: number } {
  const terms = words(query);
  if (!terms.length) return { hits: [], total: 0 };
  const hits: Hit[] = [];
  let total = 0;
  for (const entry of index) {
    if (!terms.every((term) => entry.hay.includes(term))) continue;
    total++;
    if (hits.length < limit) hits.push(entry.hit);
  }
  return { hits, total };
}

/** Splits a text into pieces, those that match the query marked (for display). */
export function highlight(text: string, query: string): { text: string; hit: boolean }[] {
  const terms = words(query);
  if (!terms.length) return [{ text, hit: false }];
  const folded = fold(text);
  // Folding can change the length (ß becomes ss); then the positions no longer fit and nothing is marked.
  if (folded.length !== text.length) return [{ text, hit: false }];
  const mark = Array.from({ length: text.length }, () => false);
  for (const term of terms) {
    for (let i = folded.indexOf(term); i >= 0; i = folded.indexOf(term, i + 1)) mark.fill(true, i, i + term.length);
  }
  const parts: { text: string; hit: boolean }[] = [];
  for (let i = 0; i < text.length; i++) {
    const last = parts.at(-1);
    if (last && last.hit === mark[i]) last.text += text[i];
    else parts.push({ text: text[i]!, hit: mark[i]! });
  }
  return parts;
}

/** Whether the query is a time of day (“10:15”, “9:05:30”); then “nothing found” is worded for a time. */
export function isClockQuery(query: string): boolean {
  return /^\d{1,2}:\d{2}(:\d{2})?$/.test(query.trim());
}

/** The spot a hit points at, as the address of its room carries it. */
export function spotOf(hit: Hit): SpotSearch {
  if (hit.kind === "diary") return { entry: hit.target };
  if (hit.kind === "episode") return { episode: Number(hit.target) };
  return hit.atMs === undefined ? { source: hit.target } : { source: hit.target, at: hit.atMs };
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
  const groups: HitGroup[] = [];
  let total = 0;
  let left = limit;
  for (const session of sessions) {
    if (!session.index) continue;
    const found = search(session.index, query, left);
    if (!found.total) continue;
    total += found.total;
    left -= found.hits.length;
    groups.push({ sessionId: session.id, hits: found.hits, total: found.total });
  }
  return { groups, total };
}
