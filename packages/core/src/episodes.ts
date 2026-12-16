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
import type { EpisodeEdit, Id, MediaRange, Source } from "./model.ts";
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
  edits?: Pick<EpisodeEdit, "sourceId" | "fromMediaMs" | "toMediaMs" | "mode">[];
}

export interface EpisodeResult {
  episodes: Episode[];
  gaps: Gap[];
}

/** A stretch on the timeline. */
interface TimelineRange {
  startPlainDateTimeMs: PlainDateTimeMs;
  endPlainDateTimeMs: PlainDateTimeMs;
}

/** A part of one recording on the timeline that is not idle. */
interface RecordedPart extends TimelineRange {
  sourceId: Id;
}

/** TimelineRange minus idle ranges (all on the same timeline). */
function subtract(interval: TimelineRange, holes: TimelineRange[]): TimelineRange[] {
  let parts: TimelineRange[] = [interval];
  for (const hole of holes) {
    parts = parts.flatMap((remaining) => {
      if (
        hole.endPlainDateTimeMs <= remaining.startPlainDateTimeMs ||
        hole.startPlainDateTimeMs >= remaining.endPlainDateTimeMs
      )
        return [remaining];
      const out: TimelineRange[] = [];
      if (hole.startPlainDateTimeMs > remaining.startPlainDateTimeMs)
        out.push({
          startPlainDateTimeMs: remaining.startPlainDateTimeMs,
          endPlainDateTimeMs: hole.startPlainDateTimeMs,
        });
      if (hole.endPlainDateTimeMs < remaining.endPlainDateTimeMs)
        out.push({ startPlainDateTimeMs: hole.endPlainDateTimeMs, endPlainDateTimeMs: remaining.endPlainDateTimeMs });
      return out;
    });
  }
  return parts;
}

/** Sort stretches and merge overlaps. */
function normalize(list: TimelineRange[]): TimelineRange[] {
  const out: TimelineRange[] = [];
  for (const interval of [...list]
    .filter((timelineRange) => timelineRange.endPlainDateTimeMs > timelineRange.startPlainDateTimeMs)
    .sort((a, b) => a.startPlainDateTimeMs - b.startPlainDateTimeMs)) {
    const last = out.at(-1);
    if (last && interval.startPlainDateTimeMs <= last.endPlainDateTimeMs)
      last.endPlainDateTimeMs = Math.max(last.endPlainDateTimeMs, interval.endPlainDateTimeMs);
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
  idleBySource: Map<Id, MediaRange[]>,
  options: EpisodeOptions = {},
): EpisodeResult {
  const mergeGap = options.mergeGapMs ?? toMilliseconds({ minutes: 5 });
  const pad = options.padMs ?? 10_000;

  const recordedParts: RecordedPart[] = [];
  for (const source of sources) {
    if (source.kind !== "audio" && source.kind !== "video") continue;
    const placement = resolvedTimeline.placements.get(source.id);
    if (!placement || placement.endPlainDateTimeMs <= placement.startPlainDateTimeMs) continue;
    const holes = (idleBySource.get(source.id) ?? []).map((idleRange) => ({
      startPlainDateTimeMs: placement.startPlainDateTimeMs + idleRange.startMediaMs,
      endPlainDateTimeMs: placement.startPlainDateTimeMs + idleRange.endMediaMs,
    }));
    // Padding only inwards into the recording, never beyond its bounds.
    let parts = subtract(
      { startPlainDateTimeMs: placement.startPlainDateTimeMs, endPlainDateTimeMs: placement.endPlainDateTimeMs },
      holes,
    ).map((part) => ({
      startPlainDateTimeMs: Math.max(placement.startPlainDateTimeMs, part.startPlainDateTimeMs - pad),
      endPlainDateTimeMs: Math.min(placement.endPlainDateTimeMs, part.endPlainDateTimeMs + pad),
    }));
    for (const episodeEdit of options.edits ?? []) {
      if (episodeEdit.sourceId !== source.id) continue;
      // The adjustment names positions in the recording; here it is converted to the time of day and clamped to the
      // recording.
      const editInterval = {
        startPlainDateTimeMs: Math.max(
          placement.startPlainDateTimeMs,
          placement.startPlainDateTimeMs + episodeEdit.fromMediaMs,
        ),
        endPlainDateTimeMs: Math.min(
          placement.endPlainDateTimeMs,
          placement.startPlainDateTimeMs + episodeEdit.toMediaMs,
        ),
      };
      if (editInterval.endPlainDateTimeMs <= editInterval.startPlainDateTimeMs) continue;
      parts =
        episodeEdit.mode === "include"
          ? normalize([...parts, editInterval])
          : normalize(parts).flatMap((timelineRange) => subtract(timelineRange, [editInterval]));
    }
    for (const part of normalize(parts)) recordedParts.push({ sourceId: source.id, ...part });
  }
  recordedParts.sort((a, b) => a.startPlainDateTimeMs - b.startPlainDateTimeMs);

  const episodes: Episode[] = [];
  for (const recordedPart of recordedParts) {
    const last = episodes.at(-1);
    if (last && recordedPart.startPlainDateTimeMs - last.endPlainDateTimeMs < mergeGap) {
      last.endPlainDateTimeMs = Math.max(last.endPlainDateTimeMs, recordedPart.endPlainDateTimeMs);
      if (!last.sourceIds.includes(recordedPart.sourceId)) last.sourceIds.push(recordedPart.sourceId);
    } else {
      episodes.push({
        index: episodes.length + 1,
        startPlainDateTimeMs: recordedPart.startPlainDateTimeMs,
        endPlainDateTimeMs: recordedPart.endPlainDateTimeMs,
        sourceIds: [recordedPart.sourceId],
      });
    }
  }

  // Intervals: before the first, between and after the last episode, where something lies there.
  const points = [
    ...sources
      .filter((source) => source.kind !== "audio" && source.kind !== "video")
      .map((source) => ({
        id: source.id,
        diary: false,
        plainDateTimeMs: resolvedTimeline.placements.get(source.id)?.startPlainDateTimeMs,
      })),
    ...[...resolvedTimeline.diary.values()].map((diaryPlacement) => ({
      id: diaryPlacement.entryId,
      diary: true,
      plainDateTimeMs: diaryPlacement.notedAtPlainDateTimeMs,
    })),
  ].filter(
    (point): point is { id: Id; diary: boolean; plainDateTimeMs: PlainDateTimeMs } =>
      point.plainDateTimeMs !== undefined,
  );
  const isInEpisode = (plainDateTimeMs: PlainDateTimeMs) =>
    episodes.some(
      (episode) => plainDateTimeMs >= episode.startPlainDateTimeMs && plainDateTimeMs <= episode.endPlainDateTimeMs,
    );
  const outside = points
    .filter((point) => !isInEpisode(point.plainDateTimeMs))
    .sort((a, b) => a.plainDateTimeMs - b.plainDateTimeMs);

  // Read in pairs: (−∞, start 1), (end 1, start 2), …, (end n, +∞) are the gaps between the episodes.
  const bounds = [
    -Infinity,
    ...episodes.flatMap((episode) => [episode.startPlainDateTimeMs, episode.endPlainDateTimeMs]),
    Infinity,
  ];
  const gaps: Gap[] = [];
  for (let index = 0; index < bounds.length; index += 2) {
    const from = bounds[index]!;
    const to = bounds[index + 1]!;
    const inside = outside.filter((point) => point.plainDateTimeMs >= from && point.plainDateTimeMs <= to);
    const hasBoth = Number.isFinite(from) && Number.isFinite(to);
    if (!inside.length && !hasBoth) continue;
    gaps.push({
      startPlainDateTimeMs: Number.isFinite(from) ? from : inside[0]!.plainDateTimeMs,
      endPlainDateTimeMs: Number.isFinite(to) ? to : inside.at(-1)!.plainDateTimeMs,
      sourceIds: inside.filter((point) => !point.diary).map((point) => point.id),
      diaryEntryIds: inside.filter((point) => point.diary).map((point) => point.id),
    });
  }
  return { episodes, gaps };
}
