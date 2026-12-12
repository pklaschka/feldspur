/**
 * Episodes: periods in which at least one recording is running and something
 * can actually be heard or seen. Idle gaps (long silence, see audio analysis)
 * do not count. Between them lie intervals, which appear in the export as cards with
 * time of day and diary note.
 *
 * Whether UI and export show episodes is decided by the session (`FieldSession.episodes`, switched on under
 * “Durchsehen” (review)); this file only computes, namely from positions (`packages/core/src/resolve.ts`), idle gaps
 * from the audio analysis (`AudioAnalysis.idle`) and manual adjustments (`EpisodeEdit`). Nothing is stored. Called by
 * `sessionEpisodes` in `packages/media/src/analyze.ts`, which fetches the data from the project file. It continues in
 * `packages/core/src/montage.ts`.
 */
import type { EpisodeEdit, Id, Interval, Source } from "./model.ts";
import type { ResolveResult } from "./resolve.ts";
import type { LocalMs } from "./time.ts";

/** An episode on the timeline (times of day of the session). */
export interface Episode {
  /** Running number from 1, in chronological order. */
  index: number;
  startMs: LocalMs;
  endMs: LocalMs;
  /** Recordings that contribute something to the episode. */
  sourceIds: Id[];
}

/**
 * An interval: the time before, between or after episodes. Before the first and after the last episode it exists only
 * if something lies there; it then begins or ends at the outermost item.
 */
export interface Gap {
  startMs: LocalMs;
  endMs: LocalMs;
  /** Photos and diary entries that fall into the interval (entries by their noted-at time). */
  sourceIds: Id[];
  diaryEntryIds: Id[];
}

/** Tuning knobs of episode building; the defaults are in `computeEpisodes`. */
export interface EpisodeOptions {
  /** Activity with a shorter gap belongs to the same episode. Concept: 5 minutes. */
  mergeGapMs?: number;
  /** Padding before and after each activity. */
  padMs?: number;
  /** Manual adjustments, in the order they were made. They apply after the padding. */
  edits?: Pick<EpisodeEdit, "sourceId" | "fromMs" | "toMs" | "mode">[];
}

export interface EpisodeResult {
  episodes: Episode[];
  gaps: Gap[];
}

interface Span extends Interval {
  sourceId: Id;
}

/** Interval minus idle ranges (all on the same timeline). */
function subtract(iv: Interval, holes: Interval[]): Interval[] {
  let parts: Interval[] = [iv];
  for (const h of holes) {
    parts = parts.flatMap((p) => {
      if (h.endMs <= p.startMs || h.startMs >= p.endMs) return [p];
      const out: Interval[] = [];
      if (h.startMs > p.startMs) out.push({ startMs: p.startMs, endMs: h.startMs });
      if (h.endMs < p.endMs) out.push({ startMs: h.endMs, endMs: p.endMs });
      return out;
    });
  }
  return parts;
}

/** Sort intervals and merge overlaps. */
function normalize(list: Interval[]): Interval[] {
  const out: Interval[] = [];
  for (const iv of [...list].filter((i) => i.endMs > i.startMs).sort((a, b) => a.startMs - b.startMs)) {
    const last = out.at(-1);
    if (last && iv.startMs <= last.endMs) last.endMs = Math.max(last.endMs, iv.endMs);
    else out.push({ ...iv });
  }
  return out;
}

/**
 * Compute a session's episodes and intervals: subtract the idle gaps per recording, add padding, apply manual
 * adjustments, then join everything closer than `mergeGapMs` into one episode. Recordings without a position do not
 * count.
 */
export function computeEpisodes(
  sources: Source[],
  resolvedTimeline: ResolveResult,
  /** Idle gaps per source, in ms from the start of the file. */
  idleBySource: Map<Id, Interval[]>,
  options: EpisodeOptions = {},
): EpisodeResult {
  const mergeGap = options.mergeGapMs ?? 5 * 60_000;
  const pad = options.padMs ?? 10_000;

  const spans: Span[] = [];
  for (const s of sources) {
    if (s.kind !== "audio" && s.kind !== "video") continue;
    const p = resolvedTimeline.placements.get(s.id);
    if (!p || p.endMs <= p.startMs) continue;
    const holes = (idleBySource.get(s.id) ?? []).map((h) => ({
      startMs: p.startMs + h.startMs,
      endMs: p.startMs + h.endMs,
    }));
    // Padding only inwards into the recording, never beyond its bounds.
    let parts = subtract({ startMs: p.startMs, endMs: p.endMs }, holes).map((part) => ({
      startMs: Math.max(p.startMs, part.startMs - pad),
      endMs: Math.min(p.endMs, part.endMs + pad),
    }));
    for (const e of options.edits ?? []) {
      if (e.sourceId !== s.id) continue;
      // The adjustment names positions in the recording; here it is converted to the time of day and clamped to the
      // recording.
      const iv = { startMs: Math.max(p.startMs, p.startMs + e.fromMs), endMs: Math.min(p.endMs, p.startMs + e.toMs) };
      if (iv.endMs <= iv.startMs) continue;
      parts = e.mode === "include" ? normalize([...parts, iv]) : normalize(parts).flatMap((x) => subtract(x, [iv]));
    }
    for (const part of normalize(parts)) spans.push({ sourceId: s.id, ...part });
  }
  spans.sort((a, b) => a.startMs - b.startMs);

  const episodes: Episode[] = [];
  for (const sp of spans) {
    const last = episodes.at(-1);
    if (last && sp.startMs - last.endMs < mergeGap) {
      last.endMs = Math.max(last.endMs, sp.endMs);
      if (!last.sourceIds.includes(sp.sourceId)) last.sourceIds.push(sp.sourceId);
    } else {
      episodes.push({ index: episodes.length + 1, startMs: sp.startMs, endMs: sp.endMs, sourceIds: [sp.sourceId] });
    }
  }

  // Intervals: before the first, between and after the last episode, where something lies there.
  const points = [
    ...sources
      .filter((s) => s.kind !== "audio" && s.kind !== "video")
      .map((s) => ({ id: s.id, diary: false, t: resolvedTimeline.placements.get(s.id)?.startMs })),
    ...[...resolvedTimeline.diary.values()].map((d) => ({ id: d.entryId, diary: true, t: d.notedAtMs })),
  ].filter((x): x is { id: Id; diary: boolean; t: number } => x.t !== undefined);
  const inEpisode = (t: number) => episodes.some((e) => t >= e.startMs && t <= e.endMs);
  const outside = points.filter((p) => !inEpisode(p.t)).sort((a, b) => a.t - b.t);

  // Read in pairs: (−∞, start 1), (end 1, start 2), …, (end n, +∞) are the gaps between the episodes.
  const bounds = [-Infinity, ...episodes.flatMap((e) => [e.startMs, e.endMs]), Infinity];
  const gaps: Gap[] = [];
  for (let i = 0; i < bounds.length; i += 2) {
    const from = bounds[i]!;
    const to = bounds[i + 1]!;
    const inside = outside.filter((p) => p.t >= from && p.t <= to);
    const hasBoth = Number.isFinite(from) && Number.isFinite(to);
    if (!inside.length && !hasBoth) continue;
    gaps.push({
      startMs: Number.isFinite(from) ? from : inside[0]!.t,
      endMs: Number.isFinite(to) ? to : inside.at(-1)!.t,
      sourceIds: inside.filter((p) => !p.diary).map((p) => p.id),
      diaryEntryIds: inside.filter((p) => p.diary).map((p) => p.id),
    });
  }
  return { episodes, gaps };
}
