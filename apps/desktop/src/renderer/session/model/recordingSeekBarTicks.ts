/**
 * The times written above the seek bar of a recording in the lightbox of a video (`RecordingSeekBar`). Pure calculation,
 * tested in `apps/desktop/test/renderer/session/recording-seek-bar.test.ts`.
 */
import { formatDuration, MINUTE_DURATION_MS, toMilliseconds, toPlainTimeString } from "@feldspur/core/time";

/** A time above the seek bar. */
export interface RecordingSeekBarTick {
  /** Where it stands, as a fraction of the recording's length: 0 at its start, 1 at its end. */
  recordingFraction: number;
  /** The time of day there (“10:36”), or the point in the file (“2:00”) for a recording without a place. */
  text: string;
}

/** The seek bar names at most this many times, however long the recording is. */
const MAX_TICK_COUNT = 8;
/** The distances between two times above the seek bar, from the smallest. */
const TICK_STEP_DURATIONS_MS = [
  toMilliseconds({ seconds: 10 }),
  toMilliseconds({ seconds: 30 }),
  toMilliseconds({ minutes: 1 }),
  toMilliseconds({ minutes: 2 }),
  toMilliseconds({ minutes: 5 }),
  toMilliseconds({ minutes: 10 }),
  toMilliseconds({ minutes: 15 }),
  toMilliseconds({ minutes: 30 }),
  toMilliseconds({ hours: 1 }),
  toMilliseconds({ hours: 2 }),
  toMilliseconds({ hours: 6 }),
] as const;

/**
 * The times above the seek bar of a recording: round times of day in the smallest step that names no more than a handful
 * (“10:34”, “10:36” … for a quarter of an hour), with seconds where the step is shorter than a minute. A recording
 * without a place on the time axis gets round points in the file instead (“2:00”, “4:00”).
 *
 * @param startPlainDateTimeMs When the recording starts on the time axis; `null` without a place.
 * @param recordingDurationMs Length of the recording in ms.
 * @returns The ticks from left to right; empty for a recording without a length.
 */
export function getRecordingSeekBarTicks(
  startPlainDateTimeMs: number | null,
  recordingDurationMs: number,
): RecordingSeekBarTick[] {
  if (!(recordingDurationMs > 0)) return [];
  const tickStepDurationMs =
    TICK_STEP_DURATIONS_MS.find((stepDurationMs) => recordingDurationMs / stepDurationMs <= MAX_TICK_COUNT) ??
    TICK_STEP_DURATIONS_MS.at(-1)!;
  // Counted on the scale the texts are written in (`PlainDateTimeMs`, or ms from the start of the file for a recording
  // without a place), so the ticks stand at round times of day or round points.
  const textScaleStartMs = startPlainDateTimeMs ?? 0;
  const firstTickTextScaleMs = (Math.floor(textScaleStartMs / tickStepDurationMs) + 1) * tickStepDurationMs;
  const ticks: RecordingSeekBarTick[] = [];
  for (
    let tickTextScaleMs = firstTickTextScaleMs;
    tickTextScaleMs < textScaleStartMs + recordingDurationMs;
    tickTextScaleMs += tickStepDurationMs
  ) {
    ticks.push({
      recordingFraction: (tickTextScaleMs - textScaleStartMs) / recordingDurationMs,
      text:
        startPlainDateTimeMs === null
          ? formatDuration(tickTextScaleMs)
          : toPlainTimeString(tickTextScaleMs, {
              smallestUnit: tickStepDurationMs < MINUTE_DURATION_MS ? "second" : "minute",
            }),
    });
  }
  return ticks;
}

/** A fraction of the recording's length, kept within the recording (0 … 1). */
export function clampToRecording(recordingFraction: number): number {
  return Math.min(1, Math.max(0, recordingFraction));
}
