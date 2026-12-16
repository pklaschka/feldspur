/**
 * The lookback of the diary (“Rückblick”): how far before its noted-at time an entry reaches. The UI edits it in
 * minutes, with a fraction if wanted (“7,5”); the project file stores milliseconds, per session (`diaryLookbackMs`) and
 * per entry (`lookbackMs`). Both conversions are here, for `session.ts`, `diary.ts` and the view.
 */
import { toMilliseconds } from "@feldspur/core/time";

/** One minute of lookback. A Temporal duration takes whole minutes only, typed minutes may have a fraction. */
const LOOKBACK_MINUTE_DURATION_MS = toMilliseconds({ minutes: 1 });

/** The longest lookback that can be typed: one day. */
const LONGEST_LOOKBACK_DURATION_MS = toMilliseconds({ days: 1 });

/**
 * A lookback typed in minutes, in milliseconds.
 *
 * @returns `null` if `lookbackMinutes` is no number, negative or longer than a day.
 */
export function getLookbackDurationMs(lookbackMinutes: number): number | null {
  if (!Number.isFinite(lookbackMinutes) || lookbackMinutes < 0) return null;
  const lookbackDurationMs = Math.round(lookbackMinutes * LOOKBACK_MINUTE_DURATION_MS);
  return lookbackDurationMs <= LONGEST_LOOKBACK_DURATION_MS ? lookbackDurationMs : null;
}

/** A stored lookback in whole or fractional minutes, as the UI edits it. */
export function getLookbackMinutes(lookbackDurationMs: number): number {
  return Temporal.Duration.from({ milliseconds: lookbackDurationMs }).total("minutes");
}
