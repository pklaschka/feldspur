/**
 * Episodes: periods in which at least one recording is running and something can actually be heard or seen. Idle
 * gaps (long silence, see audio analysis) do not count. Between them are intervals, which appear in the export as cards
 * with time of day and diary note.
 *
 * Whether UI and export show episodes is decided by the session (`FieldSession.episodes`, switched on in the room
 * “Zeitachse”); this file only computes, namely from positions (`packages/core/src/resolve.ts`), idle gaps from the
 * audio analysis (`AudioAnalysis.idle`) and manual adjustments (`EpisodeEdit`). Nothing is stored. Called by
 * `getSessionEpisodes` in `packages/media/src/analysis/analyze.ts`, which fetches the data from the project file. It continues
 * in `packages/core/src/montage.ts`.
 */
import type { EpisodeEdit, Id, MediaRange, Source } from "./model.ts";
import type { ResolveResult } from "./resolve.ts";
import { toMilliseconds, type PlainDateTimeMs, type PlainDateTimeRange } from "./time.ts";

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
 * if something falls into it; it then begins or ends at the outermost item.
 */
export interface Gap {
  startPlainDateTimeMs: PlainDateTimeMs;
  endPlainDateTimeMs: PlainDateTimeMs;
  /** Photos and diary entries that fall into the interval (entries by their noted-at time). */
  sourceIds: Id[];
  diaryEntryIds: Id[];
}

/** Tuning knobs of episode building; the defaults are `MERGE_GAP_DURATION_MS` and `PAD_DURATION_MS`. */
export interface EpisodeOptions {
  /** Activity with a shorter gap belongs to the same episode. */
  mergeGapDurationMs?: number;
  /** Padding before and after each activity. */
  padDurationMs?: number;
  /** Manual adjustments, in the order they were made. They apply after the padding. */
  edits?: Pick<EpisodeEdit, "sourceId" | "fromMediaMs" | "toMediaMs" | "mode">[];
}

export interface EpisodeResult {
  episodes: Episode[];
  gaps: Gap[];
}

/** A part of one recording on the timeline that is not idle. */
interface RecordedPart extends PlainDateTimeRange {
  sourceId: Id;
}

/** A photo, note or diary entry at its point on the timeline, for the gaps it falls into. */
interface GapItem {
  id: Id;
  isDiaryEntry: boolean;
  plainDateTimeMs: PlainDateTimeMs;
}

/** Activity with a shorter gap belongs to the same episode, unless `EpisodeOptions` say otherwise. */
const MERGE_GAP_DURATION_MS = toMilliseconds({ minutes: 5 });
/** Padding before and after each activity, unless `EpisodeOptions` say otherwise. */
const PAD_DURATION_MS = toMilliseconds({ seconds: 10 });

/**
 * Compute a session's episodes and intervals: subtract the idle gaps per recording, add padding, apply manual
 * adjustments, then join everything closer than `mergeGapDurationMs` into one episode. Recordings without a position
 * do not count.
 *
 * @param idleBySource Idle gaps per source, in ms from the start of the file.
 */
export function computeEpisodes(
  sources: Source[],
  resolvedTimeline: ResolveResult,
  idleBySource: Map<Id, MediaRange[]>,
  options: EpisodeOptions = {},
): EpisodeResult {
  const rangeOptions = { padDurationMs: options.padDurationMs ?? PAD_DURATION_MS, edits: options.edits ?? [] };
  const recordedParts: RecordedPart[] = [];
  for (const source of sources) {
    if (source.sourceKind !== "audio" && source.sourceKind !== "video") continue;
    const placement = resolvedTimeline.placements.get(source.id);
    if (!placement || placement.endPlainDateTimeMs <= placement.startPlainDateTimeMs) continue;
    const idleRanges = idleBySource.get(source.id) ?? [];
    for (const range of getRecordedRanges(source.id, placement, idleRanges, rangeOptions))
      recordedParts.push({ sourceId: source.id, ...range });
  }
  recordedParts.sort((a, b) => a.startPlainDateTimeMs - b.startPlainDateTimeMs);
  const episodes = joinIntoEpisodes(recordedParts, options.mergeGapDurationMs ?? MERGE_GAP_DURATION_MS);
  const gaps = findGaps(findItemsOutsideEpisodes(sources, resolvedTimeline, episodes), episodes);
  return { episodes, gaps };
}

/**
 * The parts of one placed recording that are not idle: its place minus the idle gaps, padded by `padDurationMs`
 * (only inwards, never beyond its bounds), then with the manual adjustments for it applied in order.
 */
function getRecordedRanges(
  sourceId: Id,
  placement: PlainDateTimeRange,
  idleRanges: MediaRange[],
  options: { padDurationMs: number; edits: NonNullable<EpisodeOptions["edits"]> },
): PlainDateTimeRange[] {
  const { startPlainDateTimeMs, endPlainDateTimeMs } = placement;
  const holes = idleRanges.map((idleRange) => ({
    startPlainDateTimeMs: startPlainDateTimeMs + idleRange.startMediaMs,
    endPlainDateTimeMs: startPlainDateTimeMs + idleRange.endMediaMs,
  }));
  let parts = subtractRanges({ startPlainDateTimeMs, endPlainDateTimeMs }, holes).map((part) => ({
    startPlainDateTimeMs: Math.max(startPlainDateTimeMs, part.startPlainDateTimeMs - options.padDurationMs),
    endPlainDateTimeMs: Math.min(endPlainDateTimeMs, part.endPlainDateTimeMs + options.padDurationMs),
  }));
  for (const episodeEdit of options.edits) {
    if (episodeEdit.sourceId !== sourceId) continue;
    // The adjustment names positions in the recording; here they become places on the timeline, clamped to the
    // recording.
    const editRange = {
      startPlainDateTimeMs: Math.max(startPlainDateTimeMs, startPlainDateTimeMs + episodeEdit.fromMediaMs),
      endPlainDateTimeMs: Math.min(endPlainDateTimeMs, startPlainDateTimeMs + episodeEdit.toMediaMs),
    };
    if (editRange.endPlainDateTimeMs <= editRange.startPlainDateTimeMs) continue;
    parts =
      episodeEdit.mode === "include"
        ? mergeOverlappingRanges([...parts, editRange])
        : mergeOverlappingRanges(parts).flatMap((range) => subtractRanges(range, [editRange]));
  }
  return mergeOverlappingRanges(parts);
}

/** A range minus holes in it (all on the same timeline). */
function subtractRanges(range: PlainDateTimeRange, holes: PlainDateTimeRange[]): PlainDateTimeRange[] {
  let parts: PlainDateTimeRange[] = [range];
  for (const hole of holes) {
    parts = parts.flatMap((remaining) => {
      if (
        hole.endPlainDateTimeMs <= remaining.startPlainDateTimeMs ||
        hole.startPlainDateTimeMs >= remaining.endPlainDateTimeMs
      )
        return [remaining];
      const remainingParts: PlainDateTimeRange[] = [];
      if (hole.startPlainDateTimeMs > remaining.startPlainDateTimeMs)
        remainingParts.push({
          startPlainDateTimeMs: remaining.startPlainDateTimeMs,
          endPlainDateTimeMs: hole.startPlainDateTimeMs,
        });
      if (hole.endPlainDateTimeMs < remaining.endPlainDateTimeMs)
        remainingParts.push({
          startPlainDateTimeMs: hole.endPlainDateTimeMs,
          endPlainDateTimeMs: remaining.endPlainDateTimeMs,
        });
      return remainingParts;
    });
  }
  return parts;
}

/** Sort ranges and merge overlaps; empty ranges drop out. */
function mergeOverlappingRanges(ranges: PlainDateTimeRange[]): PlainDateTimeRange[] {
  const mergedRanges: PlainDateTimeRange[] = [];
  for (const range of [...ranges]
    .filter((candidate) => candidate.endPlainDateTimeMs > candidate.startPlainDateTimeMs)
    .sort((a, b) => a.startPlainDateTimeMs - b.startPlainDateTimeMs)) {
    const lastRange = mergedRanges.at(-1);
    if (lastRange && range.startPlainDateTimeMs <= lastRange.endPlainDateTimeMs)
      lastRange.endPlainDateTimeMs = Math.max(lastRange.endPlainDateTimeMs, range.endPlainDateTimeMs);
    else mergedRanges.push({ ...range });
  }
  return mergedRanges;
}

/** Join the recorded parts, sorted by start, into episodes: a gap shorter than `mergeGapDurationMs` joins them. */
function joinIntoEpisodes(recordedParts: readonly RecordedPart[], mergeGapDurationMs: number): Episode[] {
  const episodes: Episode[] = [];
  for (const recordedPart of recordedParts) {
    const lastEpisode = episodes.at(-1);
    if (lastEpisode && recordedPart.startPlainDateTimeMs - lastEpisode.endPlainDateTimeMs < mergeGapDurationMs) {
      lastEpisode.endPlainDateTimeMs = Math.max(lastEpisode.endPlainDateTimeMs, recordedPart.endPlainDateTimeMs);
      if (!lastEpisode.sourceIds.includes(recordedPart.sourceId)) lastEpisode.sourceIds.push(recordedPart.sourceId);
    } else {
      episodes.push({
        index: episodes.length + 1,
        startPlainDateTimeMs: recordedPart.startPlainDateTimeMs,
        endPlainDateTimeMs: recordedPart.endPlainDateTimeMs,
        sourceIds: [recordedPart.sourceId],
      });
    }
  }
  return episodes;
}

/** The files other than recordings and the diary entries that fall outside every episode, by time. */
function findItemsOutsideEpisodes(sources: Source[], resolvedTimeline: ResolveResult, episodes: Episode[]): GapItem[] {
  const items = [
    ...sources
      .filter((source) => source.sourceKind !== "audio" && source.sourceKind !== "video")
      .map((source) => ({
        id: source.id,
        isDiaryEntry: false,
        plainDateTimeMs: resolvedTimeline.placements.get(source.id)?.startPlainDateTimeMs,
      })),
    ...[...resolvedTimeline.diaryEntryPlacements.values()].map((diaryEntryPlacement) => ({
      id: diaryEntryPlacement.diaryEntryId,
      isDiaryEntry: true,
      plainDateTimeMs: diaryEntryPlacement.notedAtPlainDateTimeMs,
    })),
  ].filter((item): item is GapItem => item.plainDateTimeMs !== undefined);
  const isInEpisode = (plainDateTimeMs: PlainDateTimeMs) =>
    episodes.some(
      (episode) => plainDateTimeMs >= episode.startPlainDateTimeMs && plainDateTimeMs <= episode.endPlainDateTimeMs,
    );
  return items
    .filter((item) => !isInEpisode(item.plainDateTimeMs))
    .sort((a, b) => a.plainDateTimeMs - b.plainDateTimeMs);
}

/** The gaps before the first, between and after the last episode (`Gap`), with what falls into them. */
function findGaps(itemsOutside: readonly GapItem[], episodes: readonly Episode[]): Gap[] {
  // Read in pairs: (−∞, start 1), (end 1, start 2), …, (end n, +∞) are the gaps between the episodes.
  const bounds = [
    -Infinity,
    ...episodes.flatMap((episode) => [episode.startPlainDateTimeMs, episode.endPlainDateTimeMs]),
    Infinity,
  ];
  const gaps: Gap[] = [];
  for (let index = 0; index < bounds.length; index += 2) {
    const startBound = bounds[index]!;
    const endBound = bounds[index + 1]!;
    const itemsInside = itemsOutside.filter(
      (item) => item.plainDateTimeMs >= startBound && item.plainDateTimeMs <= endBound,
    );
    const liesBetweenEpisodes = Number.isFinite(startBound) && Number.isFinite(endBound);
    if (!itemsInside.length && !liesBetweenEpisodes) continue;
    gaps.push({
      startPlainDateTimeMs: Number.isFinite(startBound) ? startBound : itemsInside[0]!.plainDateTimeMs,
      endPlainDateTimeMs: Number.isFinite(endBound) ? endBound : itemsInside.at(-1)!.plainDateTimeMs,
      sourceIds: itemsInside.filter((item) => !item.isDiaryEntry).map((item) => item.id),
      diaryEntryIds: itemsInside.filter((item) => item.isDiaryEntry).map((item) => item.id),
    });
  }
  return gaps;
}
