/**
 * Montage: turn episodes and intervals into one continuous video time.
 * - realtime (default): everything in real time from the first to the last event, including time without a recording.
 * - episodes: episodes run at full length, every interval becomes a short card.
 *   Photos and diary entries in it point to the start of the card (the images are in the
 *   session transcript, not in the video).
 * Overlapping sources do not lengthen anything, everything follows the time of day.
 * After the last event (photo, scan, diary entry) the video keeps running for at least one minute, so
 * its position lies safely inside the video and does not fall on the last frame.
 *
 * Part of the export: `packages/media/src/session-transcript.ts` plans with it and enters the positions as timestamps
 * into the session transcript; montage video, viewer and edit list follow the same plan. Only computing happens here
 * (time of day ↔ position in the video); cutting happens in `packages/media`. The episodes come from
 * `packages/core/src/episodes.ts`.
 */
import type { Episode, EpisodeResult, Gap } from "./episodes.ts";
import type { Id } from "./model.ts";
import type { PlainDateTimeMs } from "./time.ts";

/** Kind of montage: “realtime” = in real time, “episodes” = cut by episodes (see file header). */
export type MontageMode = "episodes" | "realtime";

export interface MontageOptions {
  mode?: MontageMode;
  /** Length of a card for an interval (only with episodes). */
  cardMs?: number;
  /**
   * Time of day of the last event (photo, scan, diary entry). The video ends no earlier than `tailMs` after its
   * position in the video.
   */
  lastEventMs?: PlainDateTimeMs;
  /** Tail after the last event, measured in the video. Default: one minute. */
  tailMs?: number;
}

/** A thing shown in a card, in time-of-day order. */
export interface CardItem {
  kind: "source" | "diary";
  id: Id;
  atMs: PlainDateTimeMs;
}

/**
 * A segment of the montage video: an episode or an interval (“card”, a short card with “episodes”, the interval at full
 * length with “realtime”). fromMs/toMs are times of day, montageStartMs/montageMs start and length in the video in ms
 * from the video's start.
 */
export type MontageSegment =
  | {
      kind: "episode";
      episode: Episode;
      fromMs: PlainDateTimeMs;
      toMs: PlainDateTimeMs;
      montageStartMs: number;
      montageMs: number;
    }
  | {
      kind: "card";
      gap: Gap;
      fromMs: PlainDateTimeMs;
      toMs: PlainDateTimeMs;
      items: CardItem[];
      montageStartMs: number;
      montageMs: number;
      /**
       * Tail: appended so the video keeps running after the last event (see `tailMs`); does not belong to the session.
       */
      tail?: true;
    };

/** Segments of the session, without the tail at the end (for start, end, number of cards). */
export function getSessionSegments(plan: MontagePlan): MontageSegment[] {
  return plan.segments.filter((s) => s.kind === "episode" || !s.tail);
}

/** Finished plan: all segments in video order and the conversion from time of day to video position. */
export interface MontagePlan {
  mode: MontageMode;
  segments: MontageSegment[];
  /** Length of the montage video. */
  durationMs: number;
  /**
   * Position in the montage video for a time of day. Exact within an episode (and everywhere in real time),
   * the start of the card within a card.
   */
  toMontageMs(plainDateTimeMs: PlainDateTimeMs, itemId?: Id): number | null;
}

/** Build the plan from episodes and intervals (purely computed, in time-of-day order). */
export function planMontage(
  episodeResult: EpisodeResult,
  /**
   * Time of day per photo (source) or per diary entry (the caller in `packages/media/src/session-transcript.ts` passes
   * the noted-at time); undefined = do not show separately in cards.
   */
  timeOf: (kind: "source" | "diary", id: Id) => PlainDateTimeMs | undefined,
  options: MontageOptions = {},
): MontagePlan {
  const mode = options.mode ?? "realtime";
  const cardMs = options.cardMs ?? 3_000;
  type Seg = MontageSegment extends infer S
    ? S extends MontageSegment
      ? Omit<S, "montageStartMs" | "montageMs">
      : never
    : never;
  const parts: { at: number; len: number; seg: Seg }[] = [
    ...episodeResult.episodes.map((episode) => ({
      at: episode.startMs,
      len: episode.endMs - episode.startMs,
      seg: { kind: "episode" as const, episode, fromMs: episode.startMs, toMs: episode.endMs },
    })),
    ...episodeResult.gaps.map((gap) => {
      const items: CardItem[] = [
        ...gap.sourceIds.map((id) => ({ kind: "source" as const, id, atMs: timeOf("source", id) })),
        ...gap.diaryEntryIds.map((id) => ({ kind: "diary" as const, id, atMs: timeOf("diary", id) })),
      ]
        // Without a time (e.g. diary pages that appear via their entries) no still of their own.
        .filter((x): x is CardItem => x.atMs !== undefined)
        .sort((x, y) => x.atMs - y.atMs || x.id.localeCompare(y.id));
      return {
        at: gap.startMs,
        // Real time: the interval runs at full length; otherwise a short card.
        len: mode === "realtime" ? gap.endMs - gap.startMs : cardMs,
        seg: { kind: "card" as const, gap, fromMs: gap.startMs, toMs: gap.endMs, items },
      };
    }),
    // With the same start, the interval first: it ends where the episode begins.
  ].sort((x, y) => x.at - y.at || (x.seg.kind === "card" ? -1 : 1));

  let montageMs = 0;
  const segments: MontageSegment[] = parts.map(({ seg, len: length }) => {
    const out = { ...seg, montageStartMs: montageMs, montageMs: length } as MontageSegment;
    montageMs += length;
    return out;
  });

  const toMontageMs = (plainDateTimeMs: PlainDateTimeMs): number | null => {
    // Episodes first: at the boundaries the time of day belongs to the running recording, not to the card.
    for (const segment of segments) {
      if (segment.kind === "episode" && plainDateTimeMs >= segment.fromMs && plainDateTimeMs <= segment.toMs)
        return segment.montageStartMs + (plainDateTimeMs - segment.fromMs);
    }
    for (const segment of segments) {
      if (segment.kind === "card" && plainDateTimeMs >= segment.fromMs && plainDateTimeMs <= segment.toMs)
        return mode === "realtime"
          ? segment.montageStartMs + (plainDateTimeMs - segment.fromMs)
          : segment.montageStartMs;
    }
    return null;
  };

  // Tail: the video ends no earlier than `tailMs` after the position of the last event (Zuri, 29.11.2026).
  const lastAt = options.lastEventMs === undefined ? null : toMontageMs(options.lastEventMs);
  const extra = lastAt === null ? 0 : lastAt + (options.tailMs ?? 60_000) - montageMs;
  const last = segments.at(-1);
  if (last && extra > 0) {
    // Separate segment at the end, so the end of the session and the end of the video stay distinguishable. In real
    // time the clock keeps running in it, with episodes the clock stands still as on a card.
    const gap: Gap = {
      startMs: last.toMs,
      endMs: last.toMs + (mode === "realtime" ? extra : 0),
      sourceIds: [],
      diaryEntryIds: [],
    };
    segments.push({
      kind: "card",
      gap,
      fromMs: gap.startMs,
      toMs: gap.endMs,
      items: [],
      montageStartMs: montageMs,
      montageMs: extra,
      tail: true,
    });
    montageMs += extra;
  }
  return { mode, segments, durationMs: montageMs, toMontageMs };
}
