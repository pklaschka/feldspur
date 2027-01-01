/**
 * A clock's offset typed by hand, without React: reading what was typed, and dividing it into the whole days (the
 * correction of the clock's date) and the rest (the offset proper).
 *
 * Times: `…DurationMs` and `…OffsetMs` are lengths in milliseconds. An offset is positive for a clock that runs
 * ahead (`DeviceView.offsetMs`).
 */
import { toMilliseconds } from "@feldspur/core/time";
import { parseDigitsDurationMs } from "../../../../../shared/duration-digits.ts";
import type { DeviceView } from "../../../../../shared/api/index.ts";

/** Which way a clock is off, each with the sign its offset then has. */
export const OFFSET_SIGN_BY_DIRECTION = {
  /** The clock shows a later time than the reference clock (“geht vor”). */
  ahead: 1,
  /** The clock shows an earlier time than the reference clock (“geht nach”). */
  behind: -1,
} as const satisfies Record<string, 1 | -1>;

/** Which way a clock is off: a key of `OFFSET_SIGN_BY_DIRECTION`. */
export type OffsetDirection = keyof typeof OFFSET_SIGN_BY_DIRECTION;

/** One day, for the whole days typed in front of an offset. */
const DAY_DURATION_MS = toMilliseconds({ days: 1 });

/**
 * Days in front, named with a letter or word of German or English (“1 T”, “2 d”, “1 Tag”, “2 days”, as
 * `formatDurationDigitsWithDays` writes them), then “m:ss” or “h:mm:ss” with an optional fraction of a second, or
 * digits only. The rest may be left out after days (“1 T”). Only these words count as days, so “5 min” is no offset of
 * five days.
 */
const TYPED_OFFSET =
  /^(?:(\d+)\s*(?:t|tag|tage|tagen|d|day|days)\s*)?(?:(\d+)|(?:(\d+):)?(\d{1,2}):(\d{2})(?:[.,](\d{1,3}))?)?$/iu;

/**
 * The whole offset of a device as the field shows it: its offset and the days by which its clock's date was
 * corrected; `null` while neither is set.
 */
export function getAheadOfReferenceMs(device: DeviceView): number | null {
  if (device.offsetMs === null && device.dateShiftDays === 0) return null;
  return (device.offsetMs ?? 0) - toMilliseconds({ days: device.dateShiftDays });
}

/**
 * Reads an offset as typed into the field “Abweichung”: “1:03”, “1:02:03”, “2:47,3”, digits without a colon
 * (“103” is 1:03), and whole days in front (“1 T 0:12”, also “1 T” alone). The direction is chosen next to
 * the field, so no sign.
 *
 * @returns The length in milliseconds, or `null` for text that is no offset.
 */
export function parseTypedOffsetDurationMs(text: string): number | null {
  const match = TYPED_OFFSET.exec(text.trim());
  if (!match) return null;
  const [, days, digits, hours, minutes, seconds, fraction] = match;
  const daysDurationMs = Number(days ?? 0) * DAY_DURATION_MS;
  if (minutes === undefined && digits === undefined) return days === undefined ? null : daysDurationMs;
  if (digits !== undefined) {
    const digitsDurationMs = parseDigitsDurationMs(digits);
    return digitsDurationMs == null ? null : daysDurationMs + digitsDurationMs;
  }
  if (Number(seconds) > 59 || (hours !== undefined && Number(minutes) > 59)) return null;
  const restDurationMs = toMilliseconds({
    hours: Number(hours ?? 0),
    minutes: Number(minutes),
    seconds: Number(seconds),
    milliseconds: Number((fraction ?? "").padEnd(3, "0")),
  });
  return daysDurationMs + restDurationMs;
}

/**
 * Divides an offset into what is stored where: its whole days become the correction of the clock's date (what is
 * added to everything the clock shows, so the opposite sign), the rest stays the offset.
 *
 * @param aheadOfReferenceMs The whole offset, positive for a clock that runs ahead.
 */
export function splitAheadOfReferenceMs(aheadOfReferenceMs: number): { offsetMs: number; dateShiftDays: number } {
  const aheadDays = Math.trunc(aheadOfReferenceMs / DAY_DURATION_MS);
  // `|| 0`: no negative zero for a clock that runs behind by less than a day.
  return { offsetMs: aheadOfReferenceMs - aheadDays * DAY_DURATION_MS, dateShiftDays: -aheadDays || 0 };
}
