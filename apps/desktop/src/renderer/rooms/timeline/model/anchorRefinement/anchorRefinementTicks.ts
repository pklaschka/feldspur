/**
 * The time marks under the waveforms of fine alignment: which points of the recording that stays still are marked, and
 * which of them are labelled with their time.
 */
import { toMilliseconds } from "@feldspur/core/time";

/** A time mark under the waveforms. */
export interface RefinementTick {
  /** The marked point of the recording that stays still, in ms from the start of its file. */
  atMediaMs: number;
  /** Where the mark is, as a fraction of the area from its left edge. */
  areaFraction: number;
  /** Whether there is room for its time. */
  hasLabel: boolean;
}

/** The distances two marks can have, in ms, from the closest view to the widest. */
const TICK_STEP_DURATIONS_MS = [10, 20, 50, 100, 200, 500, 1_000, 2_000, 5_000, 10_000].map((milliseconds) =>
  toMilliseconds({ milliseconds }),
);

/** Two marks are at least this far apart, in CSS pixels: a time with hundredths and a gap fit between them. */
const TICK_MIN_DISTANCE_PX = 64;

/** A mark closer than this to an edge, in CSS pixels, stays without its time, which would be cut off. */
const LABEL_EDGE_DISTANCE_PX = 28;

/** From this step on a tenth of a second says every mark exactly. */
const SMALLEST_STEP_IN_TENTHS_DURATION_MS = toMilliseconds({ milliseconds: 100 });

/**
 * The marks for the visible stretch, on round times: as close as their times can be read. Before the start of the file
 * and after its end there are none.
 *
 * @param stretch.middleLineMediaMs The point of the recording under the middle line.
 * @param stretch.durationMs The length of the file; `null` while it is not known.
 * @param areaWidthPx How wide the area is, in CSS pixels.
 * @returns The marks from left to right, and with how many decimals their times are written.
 */
export function getRefinementTicks(
  stretch: { middleLineMediaMs: number; visibleDurationMs: number; durationMs: number | null },
  areaWidthPx: number,
): { ticks: RefinementTick[]; fractionDigits: number } {
  const { middleLineMediaMs, visibleDurationMs, durationMs } = stretch;
  const stepDurationMs =
    TICK_STEP_DURATIONS_MS.find(
      (tickStepDurationMs) => (tickStepDurationMs / visibleDurationMs) * areaWidthPx >= TICK_MIN_DISTANCE_PX,
    ) ?? TICK_STEP_DURATIONS_MS.at(-1)!;
  const startMediaMs = middleLineMediaMs - visibleDurationMs / 2;
  const firstTickMediaMs = Math.ceil(Math.max(0, startMediaMs) / stepDurationMs) * stepDurationMs;
  const lastMediaMs = Math.min(startMediaMs + visibleDurationMs, durationMs ?? Infinity);
  const ticks: RefinementTick[] = [];
  for (let atMediaMs = firstTickMediaMs; atMediaMs <= lastMediaMs; atMediaMs += stepDurationMs) {
    const areaFraction = (atMediaMs - startMediaMs) / visibleDurationMs;
    const edgeDistancePx = Math.min(areaFraction, 1 - areaFraction) * areaWidthPx;
    ticks.push({ atMediaMs, areaFraction, hasLabel: edgeDistancePx >= LABEL_EDGE_DISTANCE_PX });
  }
  // At least a tenth: “6:10” would read as a time of day.
  return { ticks, fractionDigits: stepDurationMs >= SMALLEST_STEP_IN_TENTHS_DURATION_MS ? 1 : 2 };
}
