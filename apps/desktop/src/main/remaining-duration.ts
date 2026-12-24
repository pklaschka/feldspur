/**
 * The remaining time of an export as it is shown: a time that counts down. The estimate behind it
 * (`getExportTimeProgress` in `export-workload.ts`) wavers with every segment of the montage video; shown as it is, it
 * would jump back and forth. So the shown time runs down with the clock and only drifts toward the estimate, and it
 * grows only if the estimate is clearly larger.
 */
import { toMilliseconds } from "@feldspur/core/time";

/** After this long the shown time has covered about two thirds of the way to a new estimate. */
const DRIFT_DURATION_MS = toMilliseconds({ seconds: 8 });
/** The estimate is clearly larger than the shown time if it exceeds it by this factor and this much on top. */
const CLEARLY_LARGER_FACTOR = 1.25;
const CLEARLY_LARGER_DURATION_MS = toMilliseconds({ seconds: 5 });

/**
 * Makes the shown remaining time of one export.
 *
 * @returns Takes every new estimate (null: unknown) with the time it was made, and returns what to show; null while the
 *   estimate is unknown. The first known estimate is shown as it is.
 */
export function createRemainingDurationCountdown(): (estimateMs: number | null, nowEpochMs: number) => number | null {
  let shown: { remainingDurationMs: number; epochMs: number } | null = null;
  return (estimateMs, nowEpochMs) => {
    if (estimateMs === null) {
      shown = null;
      return null;
    }
    if (shown === null) {
      shown = { remainingDurationMs: estimateMs, epochMs: nowEpochMs };
      return estimateMs;
    }
    const passedDurationMs = nowEpochMs - shown.epochMs;
    const countedDownMs = Math.max(0, shown.remainingDurationMs - passedDurationMs);
    const isTooLow = estimateMs > countedDownMs * CLEARLY_LARGER_FACTOR + CLEARLY_LARGER_DURATION_MS;
    const drift = 1 - Math.exp(-passedDurationMs / DRIFT_DURATION_MS);
    const remainingDurationMs =
      estimateMs < countedDownMs || isTooLow ? countedDownMs + (estimateMs - countedDownMs) * drift : countedDownMs;
    shown = { remainingDurationMs, epochMs: nowEpochMs };
    return Math.round(remainingDurationMs);
  };
}
