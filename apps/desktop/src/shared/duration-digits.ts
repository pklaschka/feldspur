/**
 * Type durations and points without a colon: “320” is 3:20, “10320” is 1:03:20. The digits fill seconds, minutes, hours
 * from the right, two digits each. One or two digits are seconds (“45” = 0:45). Applies to the point in a recording and
 * to the clock offset, not to times of day (those fill from the left, see maskPlainTimeString).
 *
 * Shared so that input field and validation understand the same thing: the UI uses it in its input fields
 * (`apps/desktop/src/renderer/format.ts`, `renderer/Sync.tsx`, `renderer/inspector/Evidence.tsx`), the main process
 * reads the point with it (`parseMediaPos`, `apps/desktop/src/main/edits.ts`).
 */

/** Digits only: milliseconds. Anything else: undefined (then the notation with a colon applies). Impossible: null. */
export function parseDigitsDurationMs(text: string): number | null | undefined {
  const t = text.trim();
  if (!/^\d+$/.test(t)) return undefined;
  if (t.length <= 2) return Number(t) * 1000;
  const seconds = Number(t.slice(-2));
  const minutes = Number(t.slice(-4, -2));
  const hours = t.length > 4 ? Number(t.slice(0, -4)) : 0;
  if (seconds > 59 || (t.length > 4 && minutes > 59)) return null;
  return ((hours * 60 + minutes) * 60 + seconds) * 1000;
}

/** Write digits only as “m:ss” or “h:mm:ss” (“320” → “3:20”); otherwise unchanged. */
export function formatDigitsDuration(text: string): string {
  const t = text.trim();
  if (!/^\d{3,}$/.test(t) || parseDigitsDurationMs(t) === null) return text;
  const seconds = t.slice(-2);
  const minutes = t.slice(-4, -2);
  return t.length > 4 ? `${Number(t.slice(0, -4))}:${minutes}:${seconds}` : `${Number(minutes)}:${seconds}`;
}
