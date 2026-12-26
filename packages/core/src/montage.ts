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
import { toMilliseconds } from "./time.ts";
import type { Episode, EpisodeResult, Gap } from "./episodes.ts";
import type { Id } from "./model.ts";
import type { PlainDateTimeMs } from "./time.ts";

/** The kinds of montage; each with its name in the export (session transcript, `LIESMICH`, viewer). */
export const MONTAGE_MODES = {
  /** Everything in real time from the first to the last event, including time without a recording (default). */
  realtime: "Echtzeit",
  /** Cut by episodes: a short card stands for the time between two episodes (“Zwischenzeiten überspringen”). */
  episodes: "Episoden",
} as const satisfies Record<string, string>;
/** Kind of montage (`MONTAGE_MODES`). */
export type MontageMode = keyof typeof MONTAGE_MODES;

/** Whether a text (a stored setting) names a kind of montage. */
export const isMontageMode = (text: string): text is MontageMode => Object.hasOwn(MONTAGE_MODES, text);

/**
 * The quality levels of the montage video (= „Klein“, „Ausgewogen“, „Hoch“); chosen per project
 * (`ProjectExportDefaults`).
 */
export const MONTAGE_QUALITIES = {
  /** Small files, for passing on. */
  small: true,
  /** The default, and the only quality exports from before v0.6.0 knew. */
  balanced: true,
  /** Larger files, for when details in the picture matter. */
  high: true,
} as const satisfies Record<string, true>;
/** Quality level of the montage video (`MONTAGE_QUALITIES`). */
export type MontageQuality = keyof typeof MONTAGE_QUALITIES;

/** Whether a value (a stored setting) names a quality level of the montage video. */
export const isMontageQuality = (value: unknown): value is MontageQuality =>
  typeof value === "string" && Object.hasOwn(MONTAGE_QUALITIES, value);

export interface MontageOptions {
  montageMode?: MontageMode;
  /** Length of a card for an interval (only with episodes). */
  cardMs?: number;
  /**
   * Time of day of the last event (photo, scan, diary entry). The video ends no earlier than `tailMs` after its
   * position in the video.
   */
  lastEventPlainDateTimeMs?: PlainDateTimeMs;
  /** Tail after the last event, measured in the video. Default: one minute. */
  tailMs?: number;
}

/** A thing shown in a card, in time-of-day order. */
export interface CardItem {
  kind: "source" | "diary";
  id: Id;
  plainDateTimeMs: PlainDateTimeMs;
}

/**
 * A segment of the montage video: an episode or an interval (“card”, a short card with “episodes”, the interval at full
 * length with “realtime”). `startPlainDateTimeMs`/`endPlainDateTimeMs` are points on the timeline,
 * `montageStartMs`/`montageMs` start and length in the video in ms from the video's start.
 */
export type MontageSegment =
  | {
      kind: "episode";
      episode: Episode;
      startPlainDateTimeMs: PlainDateTimeMs;
      endPlainDateTimeMs: PlainDateTimeMs;
      montageStartMs: number;
      montageMs: number;
    }
  | {
      kind: "card";
      gap: Gap;
      startPlainDateTimeMs: PlainDateTimeMs;
      endPlainDateTimeMs: PlainDateTimeMs;
      // generic: the segments go into the fingerprint of an export with their field names (`export-state.ts`).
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
  return plan.segments.filter((segment) => segment.kind === "episode" || !segment.tail);
}

/** Finished plan: all segments in video order and the conversion from time of day to video position. */
export interface MontagePlan {
  montageMode: MontageMode;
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
  const montageMode = options.montageMode ?? "realtime";
  const cardMs = options.cardMs ?? toMilliseconds({ seconds: 3 });
  type Seg = MontageSegment extends infer S
    ? S extends MontageSegment
      ? Omit<S, "montageStartMs" | "montageMs">
      : never
    : never;
  const parts: { at: number; len: number; seg: Seg }[] = [
    ...episodeResult.episodes.map((episode) => ({
      at: episode.startPlainDateTimeMs,
      len: episode.endPlainDateTimeMs - episode.startPlainDateTimeMs,
      seg: {
        kind: "episode" as const,
        episode,
        startPlainDateTimeMs: episode.startPlainDateTimeMs,
        endPlainDateTimeMs: episode.endPlainDateTimeMs,
      },
    })),
    ...episodeResult.gaps.map((gap) => {
      const items: CardItem[] = [
        ...gap.sourceIds.map((id) => ({ kind: "source" as const, id, plainDateTimeMs: timeOf("source", id) })),
        ...gap.diaryEntryIds.map((id) => ({ kind: "diary" as const, id, plainDateTimeMs: timeOf("diary", id) })),
      ]
        // Without a time (e.g. diary pages that appear via their entries) no still of their own.
        .filter((cardItem): cardItem is CardItem => cardItem.plainDateTimeMs !== undefined)
        .sort((a, b) => a.plainDateTimeMs - b.plainDateTimeMs || a.id.localeCompare(b.id));
      return {
        at: gap.startPlainDateTimeMs,
        // Real time: the interval runs at full length; otherwise a short card.
        len: montageMode === "realtime" ? gap.endPlainDateTimeMs - gap.startPlainDateTimeMs : cardMs,
        seg: {
          kind: "card" as const,
          gap,
          startPlainDateTimeMs: gap.startPlainDateTimeMs,
          endPlainDateTimeMs: gap.endPlainDateTimeMs,
          items,
        },
      };
    }),
    // With the same start, the interval first: it ends where the episode begins.
  ].sort((a, b) => a.at - b.at || (a.seg.kind === "card" ? -1 : 1));

  let montageMs = 0;
  const segments: MontageSegment[] = parts.map(({ seg, len: length }) => {
    const out = { ...seg, montageStartMs: montageMs, montageMs: length } as MontageSegment;
    montageMs += length;
    return out;
  });

  const toMontageMs = (plainDateTimeMs: PlainDateTimeMs): number | null => {
    // Episodes first: at the boundaries the time of day belongs to the running recording, not to the card.
    for (const segment of segments) {
      if (
        segment.kind === "episode" &&
        plainDateTimeMs >= segment.startPlainDateTimeMs &&
        plainDateTimeMs <= segment.endPlainDateTimeMs
      )
        return segment.montageStartMs + (plainDateTimeMs - segment.startPlainDateTimeMs);
    }
    for (const segment of segments) {
      if (
        segment.kind === "card" &&
        plainDateTimeMs >= segment.startPlainDateTimeMs &&
        plainDateTimeMs <= segment.endPlainDateTimeMs
      )
        return montageMode === "realtime"
          ? segment.montageStartMs + (plainDateTimeMs - segment.startPlainDateTimeMs)
          : segment.montageStartMs;
    }
    return null;
  };

  // Tail: the video ends no earlier than `tailMs` after the position of the last event (Zuri, 29.11.2026).
  const lastAt = options.lastEventPlainDateTimeMs === undefined ? null : toMontageMs(options.lastEventPlainDateTimeMs);
  const extra = lastAt === null ? 0 : lastAt + (options.tailMs ?? toMilliseconds({ minutes: 1 })) - montageMs;
  const last = segments.at(-1);
  if (last && extra > 0) {
    // Separate segment at the end, so the end of the session and the end of the video stay distinguishable. In real
    // time the clock keeps running in it, with episodes the clock stands still as on a card.
    const gap: Gap = {
      startPlainDateTimeMs: last.endPlainDateTimeMs,
      endPlainDateTimeMs: last.endPlainDateTimeMs + (montageMode === "realtime" ? extra : 0),
      sourceIds: [],
      diaryEntryIds: [],
    };
    segments.push({
      kind: "card",
      gap,
      startPlainDateTimeMs: gap.startPlainDateTimeMs,
      endPlainDateTimeMs: gap.endPlainDateTimeMs,
      items: [],
      montageStartMs: montageMs,
      montageMs: extra,
      tail: true,
    });
    montageMs += extra;
  }
  return { montageMode, segments, durationMs: montageMs, toMontageMs };
}
