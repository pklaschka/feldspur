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
import { toMilliseconds, type PlainDateTimeMs } from "./time.ts";

/** An episode on the timeline (times of day of the session). */
export interface Episode {
  /** Running number from 1, in chronological order. */
  index: number;
  startPlainDateTimeMs: PlainDateTimeMs;
  endPlainDateTimeMs: PlainDateTimeMs;
  /** Recordings that contribute something to the episode. */
  sourceIds: Id[];
}

/**
 * An interval: the time before, between or after episodes. Before the first and after the last episode it exists only
 * if something lies there; it then begins or ends at the outermost item.
 */
export interface Gap {
  startPlainDateTimeMs: PlainDateTimeMs;
  endPlainDateTimeMs: PlainDateTimeMs;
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
function subtract(interval: Interval, holes: Interval[]): Interval[] {
  let parts: Interval[] = [interval];
  for (const hole of holes) {
    parts = parts.flatMap((remaining) => {
      if (hole.endMs <= remaining.startMs || hole.startMs >= remaining.endMs) return [remaining];
      const out: Interval[] = [];
      if (hole.startMs > remaining.startMs) out.push({ startMs: remaining.startMs, endMs: hole.startMs });
      if (hole.endMs < remaining.endMs) out.push({ startMs: hole.endMs, endMs: remaining.endMs });
      return out;
    });
  }
  return parts;
}

/** Sort intervals and merge overlaps. */
function normalize(list: Interval[]): Interval[] {
  const out: Interval[] = [];
  for (const interval of [...list].filter((i) => i.endMs > i.startMs).sort((a, b) => a.startMs - b.startMs)) {
    const last = out.at(-1);
    if (last && interval.startMs <= last.endMs) last.endMs = Math.max(last.endMs, interval.endMs);
    else out.push({ ...interval });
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
  const mergeGap = options.mergeGapMs ?? toMilliseconds({ minutes: 5 });
  const pad = options.padMs ?? 10_000;

  const recordedParts: Span[] = [];
  for (const source of sources) {
    if (source.kind !== "audio" && source.kind !== "video") continue;
    const placement = resolvedTimeline.placements.get(source.id);
    if (!placement || placement.endPlainDateTimeMs <= placement.startPlainDateTimeMs) continue;
    const holes = (idleBySource.get(source.id) ?? []).map((h) => ({
      startMs: placement.startPlainDateTimeMs + h.startMs,
      endMs: placement.startPlainDateTimeMs + h.endMs,
    }));
    // Padding only inwards into the recording, never beyond its bounds.
    let parts = subtract({ startMs: placement.startPlainDateTimeMs, endMs: placement.endPlainDateTimeMs }, holes).map(
      (part) => ({
        startMs: Math.max(placement.startPlainDateTimeMs, part.startMs - pad),
        endMs: Math.min(placement.endPlainDateTimeMs, part.endMs + pad),
      }),
    );
    for (const episodeEdit of options.edits ?? []) {
      if (episodeEdit.sourceId !== source.id) continue;
      // The adjustment names positions in the recording; here it is converted to the time of day and clamped to the
      // recording.
      const editInterval = {
        startMs: Math.max(placement.startPlainDateTimeMs, placement.startPlainDateTimeMs + episodeEdit.fromMs),
        endMs: Math.min(placement.endPlainDateTimeMs, placement.startPlainDateTimeMs + episodeEdit.toMs),
      };
      if (editInterval.endMs <= editInterval.startMs) continue;
      parts =
        episodeEdit.mode === "include"
          ? normalize([...parts, editInterval])
          : normalize(parts).flatMap((x) => subtract(x, [editInterval]));
    }
    for (const part of normalize(parts)) recordedParts.push({ sourceId: source.id, ...part });
  }
  recordedParts.sort((a, b) => a.startMs - b.startMs);

  const episodes: Episode[] = [];
  for (const recordedPart of recordedParts) {
    const last = episodes.at(-1);
    if (last && recordedPart.startMs - last.endPlainDateTimeMs < mergeGap) {
      last.endPlainDateTimeMs = Math.max(last.endPlainDateTimeMs, recordedPart.endMs);
      if (!last.sourceIds.includes(recordedPart.sourceId)) last.sourceIds.push(recordedPart.sourceId);
    } else {
      episodes.push({
        index: episodes.length + 1,
        startPlainDateTimeMs: recordedPart.startMs,
        endPlainDateTimeMs: recordedPart.endMs,
        sourceIds: [recordedPart.sourceId],
      });
    }
  }

  // Intervals: before the first, between and after the last episode, where something lies there.
  const points = [
    ...sources
      .filter((s) => s.kind !== "audio" && s.kind !== "video")
      .map((s) => ({ id: s.id, diary: false, t: resolvedTimeline.placements.get(s.id)?.startPlainDateTimeMs })),
    ...[...resolvedTimeline.diary.values()].map((d) => ({ id: d.entryId, diary: true, t: d.notedAtPlainDateTimeMs })),
  ].filter((x): x is { id: Id; diary: boolean; t: number } => x.t !== undefined);
  const isInEpisode = (timeMs: number) =>
    episodes.some((e) => timeMs >= e.startPlainDateTimeMs && timeMs <= e.endPlainDateTimeMs);
  const outside = points.filter((p) => !isInEpisode(p.t)).sort((a, b) => a.t - b.t);

  // Read in pairs: (−∞, start 1), (end 1, start 2), …, (end n, +∞) are the gaps between the episodes.
  const bounds = [-Infinity, ...episodes.flatMap((e) => [e.startPlainDateTimeMs, e.endPlainDateTimeMs]), Infinity];
  const gaps: Gap[] = [];
  for (let i = 0; i < bounds.length; i += 2) {
    const from = bounds[i]!;
    const to = bounds[i + 1]!;
    const inside = outside.filter((p) => p.t >= from && p.t <= to);
    const hasBoth = Number.isFinite(from) && Number.isFinite(to);
    if (!inside.length && !hasBoth) continue;
    gaps.push({
      startPlainDateTimeMs: Number.isFinite(from) ? from : inside[0]!.t,
      endPlainDateTimeMs: Number.isFinite(to) ? to : inside.at(-1)!.t,
      sourceIds: inside.filter((p) => !p.diary).map((p) => p.id),
      diaryEntryIds: inside.filter((p) => p.diary).map((p) => p.id),
    });
  }
  return { episodes, gaps };
}
