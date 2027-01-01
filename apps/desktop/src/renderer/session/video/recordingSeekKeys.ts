/**
 * The keys that move the playback on a slider over a recording (the seek bar of the video lightbox, the waveform of the room
 * “Transkription”): ← and → go a step, with Shift the larger one, Home and End to the ends.
 */
import { toMilliseconds } from "@feldspur/core/time";

/** How far ← and → move the playback, in ms. */
export const KEY_STEP_DURATION_MS = toMilliseconds({ seconds: 1 });
/** How far ← and → move the playback with Shift, in ms. */
export const LARGE_KEY_STEP_DURATION_MS = toMilliseconds({ seconds: 5 });

/** The keys of the slider and the point each asks for, based on the point the playback is at and the step. */
export const SEEK_KEY_TARGETS = {
  ArrowLeft: ({ positionMediaMs }, stepDurationMs) => positionMediaMs - stepDurationMs,
  ArrowDown: ({ positionMediaMs }, stepDurationMs) => positionMediaMs - stepDurationMs,
  ArrowRight: ({ positionMediaMs }, stepDurationMs) => positionMediaMs + stepDurationMs,
  ArrowUp: ({ positionMediaMs }, stepDurationMs) => positionMediaMs + stepDurationMs,
  Home: () => 0,
  End: ({ recordingDurationMs }) => recordingDurationMs,
} as const satisfies Record<
  string,
  (recordingPlayback: { positionMediaMs: number; recordingDurationMs: number }, stepDurationMs: number) => number
>;
