/**
 * The lookback of the diary (“Rückblick”): how far before its noted-at time an entry reaches. The UI edits it in
 * minutes, with a fraction if wanted (“7,5”); the project file stores milliseconds, per session (`diaryLookbackMs`) and
 * per entry (`lookbackMs`). Both conversions are here, for `session.ts`, `diary.ts` and the view.
 */
import { MINUTE_DURATION_MS } from "@feldspur/core/time";
import { LONGEST_LOOKBACK_DURATION } from "../../shared/lookback.ts";

/** The longest lookback that can be typed, in milliseconds (`LONGEST_LOOKBACK_DURATION`). */
const LONGEST_LOOKBACK_DURATION_MS = LONGEST_LOOKBACK_DURATION.total("milliseconds");

/**
 * A lookback typed in minutes, in milliseconds.
 *
 * @returns `null` if `lookbackMinutes` is no number, negative or longer than a day.
 */
export function getLookbackDurationMs(lookbackMinutes: number): number | null {
  if (!Number.isFinite(lookbackMinutes) || lookbackMinutes < 0) return null;
  // Typed minutes may have a fraction, which a Temporal duration does not take.
  const lookbackDurationMs = Math.round(lookbackMinutes * MINUTE_DURATION_MS);
  return lookbackDurationMs <= LONGEST_LOOKBACK_DURATION_MS ? lookbackDurationMs : null;
}

/** A stored lookback in whole or fractional minutes, as the UI edits it. */
export function getLookbackMinutes(lookbackDurationMs: number): number {
  return Temporal.Duration.from({ milliseconds: lookbackDurationMs }).total("minutes");
}
