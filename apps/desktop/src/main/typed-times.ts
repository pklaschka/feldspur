/**
 * Times and positions as researchers type them: a time of day (“10:15”, “10.15:30”), placed on the session's day or
 * the day nearest to its recordings, and a point in a recording (“3:20”, “320”, “12,5”). Without Electron.
 *
 * Used when entering times by hand and setting anchors (`edits.ts`, `anchors.ts`) and by the diary (`diary.ts`,
 * `ipc/review.ts`).
 */
import { createPlainDateTimeMs, resolveTimeline, type Id, type ProjectStore } from "@feldspur/core";
import {
  getPlainDateTimeMsNear,
  getRecordingsPlainDateTimeRange,
  type PlacedFile,
  type PlainDateTimeRange,
} from "@feldspur/core/time";
import { defineErrors, type ErrorsOf, input } from "@feldspur/core/errors";
import { parseDigitsDurationMs } from "../shared/duration-digits.ts";

const E = defineErrors("main/typed-times", {
  plainTimeInvalid: input<{ given: string; format: string }>(),
  positionSeconds: input<{ given: string }>(),
  positionFormat: input<{ given: string }>(),
});
/** Errors from this module; their texts live in `apps/desktop/src/renderer/errors/texts/`. */
export type TypedTimesErrors = ErrorsOf<typeof E>;

/**
 * Read a time of day as text, "10:15", "10:15:30" or "10.15", and check the ranges (hour 0–23, minute and second
 * 0–59). With `seconds: false`, seconds are not allowed.
 */
export function parsePlainTimeString(plainTimeString: string, options: { seconds?: boolean } = {}): Temporal.PlainTime {
  const seconds = options.seconds ?? true;
  const match = /^(\d{1,2})[:.](\d{2})(?:[:.](\d{2}))?$/.exec(plainTimeString.trim());
  const format = seconds ? "hh:mm[:ss]" : "hh:mm";
  if (!match || (!seconds && match[3] !== undefined)) throw E.plainTimeInvalid({ given: plainTimeString, format });
  const [hour, minute, second] = [Number(match[1]), Number(match[2]), Number(match[3] ?? 0)];
  if (hour > 23 || minute > 59 || second > 59) throw E.plainTimeInvalid({ given: plainTimeString, format });
  return Temporal.PlainTime.from({ hour, minute, second });
}

/** "10:15", "10:15:30", "10.15" → date and time at the session's place on the session's day (`PlainDateTimeMs`). */
export function parsePlainTimeStringOnDate(
  plainDateString: string,
  plainTimeString: string,
  options: { seconds?: boolean } = {},
): number {
  const plainTime = parsePlainTimeString(plainTimeString, options);
  const [year, month, day] = plainDateString.split("-").map(Number) as [number, number, number];
  return createPlainDateTimeMs(year, month, day, plainTime.hour, plainTime.minute, plainTime.second);
}

/**
 * Assign a time of day without a date to the matching day (`getPlainDateTimeMsNear`, the rule the UI follows too):
 * if a session runs past midnight, “00:02” usually means the next day.
 */
export function parsePlainTimeStringNear(
  plainDateString: string,
  plainTimeString: string,
  near: PlainDateTimeRange | null,
  options: { seconds?: boolean } = {},
): number {
  return getPlainDateTimeMsNear(plainDateString, parsePlainTimeString(plainTimeString, options), near);
}

/**
 * Span of a session's recordings (audio, video, photos) by their current position; diary pages do not count because
 * their position depends on times entered by hand. `null` as long as nothing is placed.
 */
export function getSessionTimeRange(store: ProjectStore, sessionId: Id): PlainDateTimeRange | null {
  return getRecordingsPlainDateTimeRange(getPlacedFiles(store, sessionId));
}

/** The session's files with their current places, for the day of a typed time (`getPlainDateTimeRangeNearPoint`). */
export function getPlacedFiles(store: ProjectStore, sessionId: Id): (PlacedFile & { sourceId: Id })[] {
  const input = store.loadResolveInput(sessionId);
  const { placements } = resolveTimeline(input);
  return input.sources.map((source) => {
    const placement = placements.get(source.id);
    return {
      sourceId: source.id,
      kind: source.kind,
      startPlainDateTimeMs: placement?.startPlainDateTimeMs ?? null,
      endPlainDateTimeMs: placement?.endPlainDateTimeMs ?? null,
    };
  });
}

/** Point in a recording: "3:20", "1:03:20", "320" (= 3:20), "45" (seconds), "12,5", empty = start. */
export function parseMediaPos(text: string): number {
  const normalized = text.trim().replace(",", ".");
  if (!normalized) return 0;
  const digits = parseDigitsDurationMs(normalized);
  if (digits === null) throw E.positionSeconds({ given: text });
  if (digits !== undefined) return digits;
  const match = /^(?:(\d+):)?(?:(\d+):)?(\d+(?:\.\d+)?)$/.exec(normalized);
  if (!match) throw E.positionFormat({ given: text });
  const parts = [match[1], match[2], match[3]].filter((part) => part !== undefined).map(Number);
  const seconds = parts.reduce((secondsSoFar, part) => secondsSoFar * 60 + part, 0);
  return Math.round(seconds * 1000);
}
