/**
 * Fine alignment of an anchor (“Feinabgleich”): the two recordings of the anchor as two waveforms laid over each other
 * in one area, one of them moved until the peaks coincide. Which end stays still and which moves, the anchor at another
 * place of both recordings, what part of each file the waveforms show, how far the device's clock is off after the
 * move, and how the refined anchor is handed to the main process. What can be chosen as the place is in
 * `anchorPlace.ts`, what was changed so far in `refinementDraft.ts`.
 */
import { toMilliseconds } from "@feldspur/core/time";
import type { AnchorInput } from "../../../../../shared/api/index.ts";
import { toMediaPosition } from "../../../../../shared/duration-digits.ts";
import { getStereoPairSide, type StereoPair } from "../stereoPair.ts";
import type { AnchorRefinement } from "./anchorRefinement.ts";

/** A recording that starts or ends in the middle of the view. */
export interface RecordingEdge {
  recordingLabel: string;
  /** Whether it starts there; otherwise it ends. */
  isStart: boolean;
}

/** How much time the waveforms show from edge to edge, per choice of “Ausschnitt”, the closest first. */
export const VISIBLE_DURATIONS_MS = {
  fifthOfASecond: toMilliseconds({ milliseconds: 200 }),
  oneSecond: toMilliseconds({ seconds: 1 }),
  fiveSeconds: toMilliseconds({ seconds: 5 }),
  thirtySeconds: toMilliseconds({ seconds: 30 }),
} as const satisfies Record<string, number>;

/** A choice of “Ausschnitt”: the keys of `VISIBLE_DURATIONS_MS`. */
export type VisibleDuration = keyof typeof VISIBLE_DURATIONS_MS;

/** How exactly a finely aligned anchor hits the moment: the “two hundredths of a second” the result names. */
export const REFINED_UNCERTAINTY_MS = toMilliseconds({ milliseconds: 20 });

/**
 * From this distinctness on, the match found by “Automatisch ausrichten” counts as clear (`AutomaticAlignmentResult`).
 */
export const CLEAR_DISTINCTNESS = 1.5;

/** Listening starts this long before the anchor's moment and ends as long after it. */
const LISTEN_MARGIN_DURATION_MS = toMilliseconds({ milliseconds: 1500 });

/** How long the two recordings sound for one listen: the margin before the moment and the same after it. */
export const LISTEN_DURATION_MS = 2 * LISTEN_MARGIN_DURATION_MS;

/** The recording that starts or ends in view, the dragged one first; `null` when both run through. */
export function findRecordingEdgeInView(
  refinementAtPlace: AnchorRefinement,
  refinementOffsetMs: number,
  visibleDurationMs: number,
): RecordingEdge | null {
  const { referencePoint, deviceClockPoint } = refinementAtPlace;
  const pointsInView = [
    {
      source: deviceClockPoint.source,
      atMediaMs: getRefinedDeviceClockMediaMs(refinementAtPlace, refinementOffsetMs),
    },
    referencePoint,
  ];
  for (const { source, atMediaMs } of pointsInView) {
    const { emptyBeforeStartViewFraction, emptyAfterEndViewFraction } = getEmptyViewFractions(
      atMediaMs,
      visibleDurationMs,
      source.durationMs,
    );
    if (emptyBeforeStartViewFraction > 0 || emptyAfterEndViewFraction > 0)
      return { recordingLabel: source.label, isStart: emptyBeforeStartViewFraction > 0 };
  }
  return null;
}

/**
 * The anchor as if it tied its recordings at another place: both points are the same span later, so the offset between
 * the recordings stays the same. Everything fine alignment shows, plays and searches starts from it.
 *
 * @param anchorPlaceOffsetMs How far the place is after the anchor's own (`anchorPlace.ts`). The device's point may
 * then be outside its file; with the outline moved as it was when the place was chosen, it does not.
 */
export function getAnchorRefinementAtPlace(
  refinement: AnchorRefinement,
  anchorPlaceOffsetMs: number,
): AnchorRefinement {
  const { referencePoint, deviceClockPoint } = refinement;
  return {
    ...refinement,
    referencePoint: { ...referencePoint, atMediaMs: referencePoint.atMediaMs + anchorPlaceOffsetMs },
    deviceClockPoint: { ...deviceClockPoint, atMediaMs: deviceClockPoint.atMediaMs + anchorPlaceOffsetMs },
  };
}

/**
 * How far the device's clock is off once its waveform is moved: a later point of its recording at the same true moment
 * means its clock is that much further ahead.
 */
export function getRefinedAnchorOffsetMs(previousAnchorOffsetMs: number, refinementOffsetMs: number): number {
  return previousAnchorOffsetMs + refinementOffsetMs;
}

/**
 * How much of the view stays empty before a recording starts and after it ends: time in which it has no sound, so there
 * is nothing to see or to compare.
 *
 * @param durationMs The length of the file; `null` while it is not known.
 * @returns Both as fractions of the view's width, 0 where the recording fills it.
 */
export function getEmptyViewFractions(middleLineMediaMs: number, visibleDurationMs: number, durationMs: number | null) {
  const toViewFraction = (emptyDurationMs: number) => Math.min(1, Math.max(0, emptyDurationMs / visibleDurationMs));
  return {
    emptyBeforeStartViewFraction: toViewFraction(visibleDurationMs / 2 - middleLineMediaMs),
    emptyAfterEndViewFraction:
      durationMs === null ? 0 : toViewFraction(middleLineMediaMs + visibleDurationMs / 2 - durationMs),
  };
}

/** The point of the device's recording under the middle line once its waveform is moved. */
export function getRefinedDeviceClockMediaMs(refinement: AnchorRefinement, refinementOffsetMs: number): number {
  return refinement.deviceClockPoint.atMediaMs + refinementOffsetMs;
}

/**
 * Whether the moved waveform still shows a point of its recording under the middle line; outside the file there is
 * nothing to tie.
 */
export function isRefinedPointInFile(refinement: AnchorRefinement, refinementOffsetMs: number): boolean {
  const refinedMediaMs = getRefinedDeviceClockMediaMs(refinement, refinementOffsetMs);
  const fileDurationMs = refinement.deviceClockPoint.source.durationMs;
  return refinedMediaMs >= 0 && (fileDurationMs === null || refinedMediaMs <= fileDurationMs);
}

/**
 * How far the waveform can be moved: as far as its recording reaches under the middle line.
 *
 * @returns The move that puts the start of the file under the line, and the one for its end; `null` for the end while
 *   the length of the file is not known.
 */
export function getRefinementOffsetLimits(refinement: AnchorRefinement) {
  const { atMediaMs, source } = refinement.deviceClockPoint;
  return {
    minRefinementOffsetMs: -atMediaMs,
    maxRefinementOffsetMs: source.durationMs === null ? null : source.durationMs - atMediaMs,
  };
}

/**
 * A move of the waveform kept inside its recording (`getRefinementOffsetLimits`). Not rounded: at the closest view a
 * millisecond is several pixels wide, and the waveform would jump instead of following the hand.
 */
export function clampRefinementOffsetMs(refinement: AnchorRefinement, refinementOffsetMs: number): number {
  const { minRefinementOffsetMs, maxRefinementOffsetMs } = getRefinementOffsetLimits(refinement);
  const offsetClampedToMinMs = Math.max(minRefinementOffsetMs, refinementOffsetMs);
  return maxRefinementOffsetMs === null ? offsetClampedToMinMs : Math.min(maxRefinementOffsetMs, offsetClampedToMinMs);
}

/** Whether a move counts: an anchor is stored in whole ms, rounded as here (`toRefinedAnchorInput`). */
export function isWaveformMoved(refinementOffsetMs: number): boolean {
  return Math.round(refinementOffsetMs) !== 0;
}

/**
 * The refined anchor as the main process takes it (`platform.replaceAnchor`): the same two files in the same order,
 * the device's point moved.
 *
 * @param refinement The anchor at the place it is to tie (`getAnchorRefinementAtPlace`).
 * @param uncertaintyMs ± how exactly the two points then show the same moment (`getDraftUncertaintyMs`).
 */
export function toRefinedAnchorInput(
  refinement: AnchorRefinement,
  refinementOffsetMs: number,
  uncertaintyMs: number,
): AnchorInput {
  const { referencePoint, deviceClockPoint, deviceClockEndName } = refinement;
  const refinedPoint = {
    source: deviceClockPoint.source,
    atMediaMs: getRefinedDeviceClockMediaMs(refinement, refinementOffsetMs),
  };
  const [firstPoint, secondPoint] =
    deviceClockEndName === "a" ? [refinedPoint, referencePoint] : [referencePoint, refinedPoint];
  return {
    aSourceId: firstPoint.source.id,
    aAtMediaPosition: toMediaPosition(firstPoint.atMediaMs),
    bSourceId: secondPoint.source.id,
    bAtMediaPosition: toMediaPosition(secondPoint.atMediaMs),
    precision: "exact",
    uncertaintyMs,
    note: refinement.note,
  };
}

/**
 * The two recordings to listen to with the waveforms where they are now: the one that stays still in the left ear, the
 * moved one in the right, both from a moment before the anchor's.
 */
export function getRefinementStereoPair(refinement: AnchorRefinement, refinementOffsetMs: number): StereoPair {
  const { referencePoint, deviceClockPoint } = refinement;
  const refinedMediaMs = getRefinedDeviceClockMediaMs(refinement, refinementOffsetMs);
  const leadInDurationMs = Math.max(0, Math.min(LISTEN_MARGIN_DURATION_MS, referencePoint.atMediaMs, refinedMediaMs));
  return {
    left: getStereoPairSide(referencePoint.source, referencePoint.atMediaMs - leadInDurationMs),
    right: getStereoPairSide(deviceClockPoint.source, refinedMediaMs - leadInDurationMs),
  };
}
