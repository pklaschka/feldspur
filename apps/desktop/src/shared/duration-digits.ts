/**
 * Type durations and points without a colon: “320” is 3:20, “10320” is 1:03:20. The digits fill seconds, minutes, hours
 * from the right, two digits each. One or two digits are seconds (“45” = 0:45). Applies to the point in a recording and
 * to the clock offset, not to times of day (those fill from the left, see maskPlainTimeString).
 *
 * Shared so that input field and validation understand the same thing: the UI uses it in its input fields
 * (`apps/desktop/src/renderer/rooms/timeline/tasks/deviceClocks/table/deviceClockOffset.ts` for the clock's offset), the main process
 * reads the point with it (`parseMediaPosition`, `apps/desktop/src/main/time-evidence/typed-times.ts`). For the same reason the text of
 * a point that the UI hands over itself is written here (`toMediaPosition`).
 */
import { SECOND_DURATION_MS, toMilliseconds } from "@feldspur/core/time";

/** Write digits only as “m:ss” or “h:mm:ss” (“320” → “3:20”); otherwise unchanged. */
export function formatDigitsDuration(text: string): string {
  const digits = text.trim();
  if (!/^\d{3,}$/.test(digits) || parseDigitsDurationMs(digits) === null) return text;
  const seconds = digits.slice(-2);
  const minutes = digits.slice(-4, -2);
  return digits.length > 4 ? `${Number(digits.slice(0, -4))}:${minutes}:${seconds}` : `${Number(minutes)}:${seconds}`;
}

/** Digits only: milliseconds. Anything else: undefined (then the notation with a colon applies). Impossible: null. */
export function parseDigitsDurationMs(text: string): number | null | undefined {
  const digits = text.trim();
  if (!/^\d+$/.test(digits)) return undefined;
  if (digits.length <= 2) return toMilliseconds({ seconds: Number(digits) });
  const seconds = Number(digits.slice(-2));
  const minutes = Number(digits.slice(-4, -2));
  const hours = digits.length > 4 ? Number(digits.slice(0, -4)) : 0;
  if (seconds > 59 || (digits.length > 4 && minutes > 59)) return null;
  return toMilliseconds({ hours, minutes, seconds });
}

/**
 * A point in a file as the main process reads it back (`parseMediaPosition`): seconds with thousandths. Whole digits
 * alone would be read as m:ss there (“320” is 3:20), so the point always carries its decimal point.
 */
export function toMediaPosition(atMediaMs: number): string {
  return (Math.max(0, Math.round(atMediaMs)) / SECOND_DURATION_MS).toFixed(3);
}
