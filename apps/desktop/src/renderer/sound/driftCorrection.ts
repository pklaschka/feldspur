/**
 * Bringing a media element back in step by its tempo: one that is a little behind the playhead runs slightly faster
 * until it has caught up, one that is ahead slightly slower. Unlike a jump, this leaves no gap in the sound, and the
 * element keeps the pitch (`preservesPitch`, on by default).
 */

/** How the tempo of a media element is changed to correct its drift. All times are as heard, not in the file. */
export interface DriftCorrection {
  /** Up to this drift an element that is not being corrected is left alone. */
  toleratedDriftSeconds: number;
  /** A correction under way goes on until the drift is this small, so it does not start again right after. */
  correctedDriftSeconds: number;
  /** How much the tempo may change at most, as a fraction of the tempo chosen (0.05: 5 percent). */
  maxTempoChangeFraction: number;
}

/** A media element that runs, and where it should be. */
export interface RunningMediaPosition {
  /** How far the element is ahead of where it should be, in seconds of the file; negative: behind. */
  driftSeconds: number;
  /** The tempo someone chose for the playback; 1 is real time. */
  chosenPlaybackRate: number;
  /** The tempo the element runs at now, which differs from the chosen one while it is being corrected. */
  currentPlaybackRate: number;
}

/**
 * Two recordings of the same moment that are further apart than this are heard as an echo. A sound that is further off
 * jumps to the right point instead of being corrected by its tempo, which would take longer than the short gap of a
 * jump.
 */
export const MAX_SOUND_DRIFT_SECONDS = 0.05;

/** The correction of a sound: starts well below what is heard as an echo, and too gently to be heard itself. */
export const SOUND_CORRECTION = {
  toleratedDriftSeconds: 0.008,
  correctedDriftSeconds: 0.003,
  maxTempoChangeFraction: 0.05,
} as const satisfies DriftCorrection;

/**
 * A drift is made up for within about this time: long enough for a gentle change of tempo, and longer than the pause
 * between two looks at the element, so that a correction never overshoots.
 */
const CORRECTION_DURATION_SECONDS = 1;

/** The tempo changes in steps of this fraction, so it is not set again at every frame. */
const TEMPO_CHANGE_STEP_FRACTION = 0.01;

/**
 * The tempo at which a media element gets back in step: the chosen one while it is in step, else slightly faster or
 * slower, the more the further it is off.
 */
export function getCorrectedPlaybackRate(
  { driftSeconds, chosenPlaybackRate, currentPlaybackRate }: RunningMediaPosition,
  driftCorrection: DriftCorrection,
): number {
  const perceivedDriftSeconds = driftSeconds / chosenPlaybackRate;
  const isBeingCorrected = currentPlaybackRate !== chosenPlaybackRate;
  const acceptedDriftSeconds = isBeingCorrected
    ? driftCorrection.correctedDriftSeconds
    : driftCorrection.toleratedDriftSeconds;
  if (Math.abs(perceivedDriftSeconds) <= acceptedDriftSeconds) return chosenPlaybackRate;
  const tempoChangeSteps = Math.ceil(
    Math.abs(perceivedDriftSeconds) / CORRECTION_DURATION_SECONDS / TEMPO_CHANGE_STEP_FRACTION,
  );
  const tempoChangeFraction = Math.min(
    driftCorrection.maxTempoChangeFraction,
    tempoChangeSteps * TEMPO_CHANGE_STEP_FRACTION,
  );
  return chosenPlaybackRate * (1 - Math.sign(perceivedDriftSeconds) * tempoChangeFraction);
}
