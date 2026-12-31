/**
 * Fine alignment of an anchor (“Feinabgleich”): the two recordings of the anchor as two waveforms laid over each other
 * in one area, one of them moved until the peaks coincide. Which end stands still and which moves, the anchor at
 * another place of both recordings, what part of each file the waveforms show, how far the device's clock is off after
 * the move, and how the refined anchor is handed to the main process. What can be chosen as the place is in
 * `anchorPlace.ts`, what was changed so far in `refinementDraft.ts`.
 */
import { toMilliseconds } from "@feldspur/core/time";
import type { AnchorInput, AnchorView, DeviceView, SessionView } from "../../../../../../shared/api/index.ts";
import { toMediaPosition } from "../../../../../../shared/duration-digits.ts";
import { isRecording } from "../../../../../files/index.ts";
import { findAnchoredDevice } from "../../../../../platform/index.ts";
import type { AnchorEndName } from "../../../axis/index.ts";
import type { AnchorPoint } from "../anchorPoints.ts";
import { getStereoPairSide, type StereoPair } from "../stereoPairCheck/index.ts";

/** An anchor (or a suggestion for one) as fine alignment sees it. */
export interface AnchorRefinement {
  anchorId: string;
  /** The point in the recording whose time is known: its waveform stands still. */
  referencePoint: AnchorPoint;
  /** The point in the recording of the device whose clock the anchor sets: its waveform is moved. */
  deviceClockPoint: AnchorPoint;
  /** Which of the anchor's two ends the device's point is; the refined anchor keeps the order of the ends. */
  deviceClockEndName: AnchorEndName;
  /** The device whose clock the anchor sets. */
  device: DeviceView;
  /** How far the device's clock is off as the anchor stands, before any move; `null` if that is not known. */
  previousAnchorOffsetMs: number | null;
  /** ± how exactly the anchor hits the moment as it stands, in ms (`AnchorView.uncertaintyMs`). */
  previousUncertaintyMs: number;
  note: string;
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

/**
 * What fine alignment needs to know of an anchor or a suggestion.
 *
 * @param previousAnchorOffsetMs How far the device's clock is off as the anchor stands.
 * @returns `null` when one of the two files is gone, is no recording, or the device the anchor sets is not known.
 */
export function findAnchorRefinement(
  anchor: Pick<AnchorView, "id" | "a" | "b" | "note" | "uncertaintyMs">,
  sessionView: Pick<SessionView, "sources" | "allDevices">,
  previousAnchorOffsetMs: number | null,
): AnchorRefinement | null {
  const device = findAnchoredDevice(anchor, sessionView);
  const firstSource = sessionView.sources.find((source) => source.id === anchor.a.sourceId);
  const secondSource = sessionView.sources.find((source) => source.id === anchor.b.sourceId);
  if (!device || !firstSource || !secondSource || !isRecording(firstSource) || !isRecording(secondSource)) return null;
  const firstPoint = { source: firstSource, atMediaMs: anchor.a.atMediaMs };
  const secondPoint = { source: secondSource, atMediaMs: anchor.b.atMediaMs };
  const deviceClockEndName: AnchorEndName = firstSource.deviceId === device.id ? "a" : "b";
  return {
    anchorId: anchor.id,
    referencePoint: deviceClockEndName === "a" ? secondPoint : firstPoint,
    deviceClockPoint: deviceClockEndName === "a" ? firstPoint : secondPoint,
    deviceClockEndName,
    device,
    previousAnchorOffsetMs,
    previousUncertaintyMs: anchor.uncertaintyMs,
    note: anchor.note,
  };
}

/**
 * The anchor as if it tied its recordings at another place: both points are the same span later, so the recordings lie
 * to each other as before. Everything fine alignment shows, plays and searches starts from it.
 *
 * @param anchorPlaceOffsetMs How far the place lies after the anchor's own (`anchorPlace.ts`). The device's point may
 *   then lie outside its file; with the outline moved as it was when the place was chosen, it does not.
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
 * The two recordings to listen to as the waveforms lie now: the one that stands still in the left ear, the moved one in
 * the right, both from a moment before the anchor's.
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
