/**
 * Fine alignment of an anchor (“Feinabgleich”): the two recordings of the anchor as two waveforms laid over each other
 * in one area, the lower one moved until the peaks coincide. Which end stands still and which moves, what part of each file the
 * waveforms show, how far the device's clock is off after the move, and how the refined anchor is handed to the main
 * process.
 */
import { roundToMultiple } from "@feldspur/core/round";
import { toMilliseconds } from "@feldspur/core/time";
import { getPeakLevel, MAX_PEAK_BUCKETS, type Peaks, type WaveformScale } from "@feldspur/core/waveform";
import type { AnchorInput, AnchorView, DeviceView, SessionView } from "../../../shared/api.ts";
import { findAnchoredDevice } from "../../platform/index.ts";
import type { AnchorEndName } from "./anchors.ts";
import type { DevicePixelSize } from "./devicePixelSize.ts";
import { isRecording, toMediaPosition, type AnchorPoint } from "./anchorPoints.ts";
import { getStereoPairSide, type StereoPair } from "./stereoPair.ts";

/** How much time the waveforms show from edge to edge, per choice of “Ausschnitt”, the closest first. */
export const VISIBLE_DURATIONS_MS = {
  fifthOfASecond: toMilliseconds({ milliseconds: 200 }),
  oneSecond: toMilliseconds({ seconds: 1 }),
  fiveSeconds: toMilliseconds({ seconds: 5 }),
  thirtySeconds: toMilliseconds({ seconds: 30 }),
} as const satisfies Record<string, number>;

/** A choice of “Ausschnitt”: the keys of `VISIBLE_DURATIONS_MS`. */
export type VisibleDuration = keyof typeof VISIBLE_DURATIONS_MS;

/**
 * A waveform is drawn over five times what is visible, two parts to each side of it, so that moving the waveform shifts
 * a finished picture instead of drawing a new one.
 */
export const WAVEFORM_PICTURE_OVERSCAN_FACTOR = 5;

/**
 * The visible part of a picture is this many pixel columns wide while the size of the area is not known (before it is
 * laid out, and in tests without layout).
 */
const UNMEASURED_VISIBLE_COLUMN_COUNT = 600;

/** A picture is this many pixels high while the size of the area is not known. */
const UNMEASURED_PICTURE_HEIGHT_PX = 160;

/**
 * The visible part of a picture grows in steps of this many pixel columns, so resizing the window by a little does not
 * fetch every waveform anew.
 */
const VISIBLE_COLUMN_COUNT_STEP = 256;

/**
 * How many pixels the picture of a waveform has, so that it is as sharp as the screen: a column for every device pixel
 * of the area (rounded up to the next `VISIBLE_COLUMN_COUNT_STEP`), times `WAVEFORM_PICTURE_OVERSCAN_FACTOR`, and the
 * area's height.
 *
 * @param areaSize The size of the area the waveforms lie in, in device pixels; `null` or zeros while it is not known.
 * @returns `columnCount`: the picture's width, at most `MAX_PEAK_BUCKETS`, since each column asks for a peak of its
 *   own; `heightPx`: its height.
 */
export function getWaveformPictureSize(areaSize: DevicePixelSize | null) {
  const visibleColumnCount =
    areaSize && areaSize.widthPx > 0
      ? Math.ceil(areaSize.widthPx / VISIBLE_COLUMN_COUNT_STEP) * VISIBLE_COLUMN_COUNT_STEP
      : UNMEASURED_VISIBLE_COLUMN_COUNT;
  return {
    columnCount: Math.min(MAX_PEAK_BUCKETS, visibleColumnCount * WAVEFORM_PICTURE_OVERSCAN_FACTOR),
    heightPx: areaSize && areaSize.heightPx > 0 ? Math.round(areaSize.heightPx) : UNMEASURED_PICTURE_HEIGHT_PX,
  };
}

/** How exactly a finely aligned anchor hits the moment: the “two hundredths of a second” the result names. */
const REFINED_UNCERTAINTY_MS = toMilliseconds({ milliseconds: 20 });

/** From this distinctness on, the match found by “Automatisch ausrichten” counts as clear (`AlignResult`). */
export const CLEAR_DISTINCTNESS = 1.5;

/** Listening starts this long before the anchor's moment and ends as long after it. */
const LISTEN_MARGIN_DURATION_MS = toMilliseconds({ milliseconds: 1500 });

/** How long the two recordings sound for one listen: the margin before the moment and the same after it. */
export const LISTEN_DURATION_MS = 2 * LISTEN_MARGIN_DURATION_MS;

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
  note: string;
}

/**
 * What fine alignment needs to know of an anchor or a suggestion.
 *
 * @param previousAnchorOffsetMs How far the device's clock is off as the anchor stands.
 * @returns `null` when one of the two files is gone, is no recording, or the device the anchor sets is not known.
 */
export function findAnchorRefinement(
  anchor: Pick<AnchorView, "id" | "a" | "b" | "note">,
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
    note: anchor.note,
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
 * The part of a file the picture of a waveform covers: `WAVEFORM_PICTURE_OVERSCAN_FACTOR` times what is visible, around
 * a centre that jumps in steps of what is visible. So the picture is fetched anew only when the waveform was moved a
 * whole view further.
 *
 * @param pointMediaMs The point of the file under the middle line.
 * @returns Start and length of that part, in ms from the start of the file; the start may lie before the file.
 */
export function getPictureMediaRange(pointMediaMs: number, visibleDurationMs: number) {
  const centerMediaMs = roundToMultiple(pointMediaMs, visibleDurationMs);
  const pictureDurationMs = WAVEFORM_PICTURE_OVERSCAN_FACTOR * visibleDurationMs;
  return { startMediaMs: centerMediaMs - pictureDurationMs / 2, pictureDurationMs };
}

/**
 * The shape of a waveform as its picture shows it: how high the waveform stands in each pixel column, 0 … 1, the
 * loudest column at 1, so devices that record at different levels compare equally well.
 *
 * @param peaks The peaks of the file around the picture; `null` while they load.
 * @param pictureMediaRange The part of the file the picture covers (`getPictureMediaRange`); pixel columns outside
 *   the peaks stay empty.
 * @param pixelWidth How many pixel columns the picture is wide.
 */
export function getWaveformShape(
  peaks: Peaks | null,
  pictureMediaRange: ReturnType<typeof getPictureMediaRange>,
  pixelWidth: number,
  scale: WaveformScale,
): Float32Array {
  const { startMediaMs, pictureDurationMs } = pictureMediaRange;
  const waveformShape = new Float32Array(pixelWidth);
  if (!peaks || peaks.bucketMs <= 0) return waveformShape;
  const columnDurationMs = pictureDurationMs / pixelWidth;
  for (let bucket = 0; bucket < peaks.max.length; bucket++) {
    const bucketStartMediaMs = peaks.fromMediaMs + bucket * peaks.bucketMs;
    const firstColumn = Math.floor((bucketStartMediaMs - startMediaMs) / columnDurationMs);
    const lastColumn = Math.ceil((bucketStartMediaMs + peaks.bucketMs - startMediaMs) / columnDurationMs) - 1;
    const level = getPeakLevel(Math.max(-peaks.min[bucket]!, peaks.max[bucket]!), scale);
    for (let column = Math.max(0, firstColumn); column <= Math.min(pixelWidth - 1, lastColumn); column++) {
      if (level > waveformShape[column]!) waveformShape[column] = level;
    }
  }
  const highestLevel = waveformShape.reduce((highest, level) => Math.max(highest, level), 0);
  return highestLevel > 0 ? waveformShape.map((level) => level / highestLevel) : waveformShape;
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
 * How far the lower waveform can be moved: as far as its recording reaches under the middle line.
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

/** A move of the lower waveform kept inside its recording (`getRefinementOffsetLimits`), in whole ms. */
export function clampRefinementOffsetMs(refinement: AnchorRefinement, refinementOffsetMs: number): number {
  const { minRefinementOffsetMs, maxRefinementOffsetMs } = getRefinementOffsetLimits(refinement);
  const atLeastMinimum = Math.max(minRefinementOffsetMs, Math.round(refinementOffsetMs));
  return maxRefinementOffsetMs === null ? atLeastMinimum : Math.min(maxRefinementOffsetMs, atLeastMinimum);
}

/**
 * The refined anchor as the main process takes it (`platform.replaceAnchor`): the same two files in the same order,
 * the device's point moved, exact to two hundredths of a second.
 */
export function toRefinedAnchorInput(refinement: AnchorRefinement, refinementOffsetMs: number): AnchorInput {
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
    uncertaintyMs: REFINED_UNCERTAINTY_MS,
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
