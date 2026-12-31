/**
 * The limit of the diary's lookback (“Rückblick”): how far before its noted-at time an entry may reach. Shared so that
 * the fields that take it (`DiaryEntryTimeFields` on the entry card, the dialog “Einsatzdaten” in
 * `renderer/project/sessionDetails/sessionDetailsDraft.ts`) and the main process that stores it (`main/diary/lookback.ts`) know the same
 * limit.
 */
import { MINUTE_DURATION_MS } from "@feldspur/core/time";

/** The longest lookback that can be entered: one day (24 hours, as a Temporal duration). */
export const LONGEST_LOOKBACK_DURATION = Temporal.Duration.from({ hours: 24 });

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
