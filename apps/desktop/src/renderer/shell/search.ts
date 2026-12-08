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

/** Everything in a session that can be found, in the order of the time of day; entries without one come last. */
// long-function: one loop per kind of entry, each a plain mapping; apart they would be five functions with one caller
export function searchItems(view: SessionView, w: SearchWords): Hit[] {
  const label = new Map(view.rows.map((row) => [row.id, row.label]));
  const start = new Map(view.rows.map((row) => [row.id, row.startMs]));
  const items: Hit[] = [];
  for (const line of view.transcript) {
    items.push({
      kind: "line",
      target: line.sourceId,
      atMs: line.atMs,
      clockMs: line.clockMs,
      label: label.get(line.sourceId) ?? "?",
      speaker: line.speaker || undefined,
      text: line.text,
    });
  }
  for (const note of view.notes) {
    const from = start.get(note.sourceId);
    items.push({
      kind: "note",
      target: note.sourceId,
      atMs: note.fromMs ?? undefined,
      clockMs: from == null ? null : from + (note.fromMs ?? 0),
      label: label.get(note.sourceId) ?? "?",
      text: note.done ? `${note.text} · ${w.done}` : note.text,
    });
  }
  for (const entry of view.diary) {
    const page = entry.regions[0];
    items.push({
      kind: "diary",
      target: entry.id,
      clockMs: entry.window?.toMs ?? null,
      label: `${(page && label.get(page.sourceId)) ?? w.diary} · ${entry.number}`,
      text: [entry.shortText, entry.fullText].filter(Boolean).join(" · ") || w.untyped,
    });
  }
  for (const row of view.rows) {
    items.push({
      kind: "source",
      target: row.id,
      clockMs: row.startMs,
      label: row.label,
      text: [row.fileName, row.deviceLabel, row.personName, row.basis].filter(Boolean).join(" · "),
    });
  }
  for (const episode of view.episodes ?? []) {
    items.push({
      kind: "episode",
      target: String(episode.index),
      clockMs: episode.startMs,
      label: w.episode(episode.index),
      text: `${formatClock(episode.startMs)}–${formatClock(episode.endMs)} · ${episode.sourceLabels.join(", ")}`,
    });
  }
  return items.sort((a, b) => (a.clockMs ?? Infinity) - (b.clockMs ?? Infinity));
}

/**
 * The entries that match a query. A time of day such as “10:15” also finds everything in that minute.
 *
 * @param limit At most this many hits are returned; `total` still counts all.
 */
export function search(items: readonly Hit[], query: string, limit: number): { hits: Hit[]; total: number } {
  const terms = words(query);
  if (!terms.length) return { hits: [], total: 0 };
  const hits: Hit[] = [];
  let total = 0;
  for (const item of items) {
    const clock = item.clockMs === null ? "" : formatClock(item.clockMs);
    const hay = fold(`${item.label} ${item.speaker ?? ""} ${item.text} ${clock}`);
    if (!terms.every((term) => hay.includes(term))) continue;
    total++;
    if (hits.length < limit) hits.push(item);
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
 * @param sessions Per session its id and its findable entries (`searchItems`); `null` while its view is not there.
 * @param limit At most this many hits in all; the sessions further down get what is left.
 * @returns The sessions with at least one match, and the number of all matches.
 */
export function searchSessions(
  sessions: readonly { id: string; items: readonly Hit[] | null }[],
  query: string,
  limit: number,
): { groups: HitGroup[]; total: number } {
  const groups: HitGroup[] = [];
  let total = 0;
  let left = limit;
  for (const session of sessions) {
    if (!session.items) continue;
    const found = search(session.items, query, left);
    if (!found.total) continue;
    total += found.total;
    left -= found.hits.length;
    groups.push({ sessionId: session.id, hits: found.hits, total: found.total });
  }
  return { groups, total };
}
