/**
 * Where a click on the strip of fine alignment lands (“Stelle”): on the peak of a loud spot next to the pointer. The
 * envelope, which is there for the whole recording, says roughly where that is (`findLoudSpotNear`); the peaks read
 * from the file around it say where exactly (`getLoudSpotPeakPlaceOffsetMs`).
 */
import { SECOND_DURATION_MS, toMilliseconds } from "@feldspur/core/time";
import type { Peaks } from "@feldspur/core/waveform";
import { TIMELINE_ENVELOPE_RATE } from "../../../../../shared/api/index.ts";
import {
  type AnchorPlaceEnvelopes,
  type AnchorPlaceRange,
  findAnchorPlaceLimits,
  SMALLEST_FRAME_WIDTH_PX,
} from "./anchorPlace.ts";
import { type Envelope, getLoudnessValueAt } from "../../../../model/index.ts";
import { getPeakAmplitude } from "./waveformShape.ts";
import type { MediaRange } from "./waveformTiles.ts";
import type { AnchorPoint } from "../anchorPoints.ts";
import type { AnchorRefinement } from "./anchorRefinement.ts";

/** A loud spot of one of the two recordings, as far as its envelope tells; its peak is within the range. */
export interface LoudSpot extends MediaRange {
  sourceId: string;
  /** Where the recording is at the place the anchor ties now, the outline's move included. */
  mediaMsAtAnchor: number;
  /** The place in the middle of the envelope's value. */
  placeOffsetMs: number;
}

/** A recording as the search for loud spots sees it. */
interface SearchedRecording {
  anchorPoint: AnchorPoint;
  mediaMsAtAnchor: number;
  envelope: Envelope | null;
}

/** A click looks for a loud spot this far to each side of the pointer: as far as half the smallest frame reaches. */
const SEARCH_RADIUS_PX = SMALLEST_FRAME_WIDTH_PX / 2;

/** On the strip of a long recording a few pixels are minutes: the search never goes further than this to each side. */
const LONGEST_SEARCH_DURATION_MS = toMilliseconds({ seconds: 30 });

/** A recording has a loud spot when it rises this many envelope steps above its quietest value within reach (8 dB). */
const SMALLEST_LOUDNESS_RISE_ENVELOPE_STEPS = 20;

/** The peak is read from this fraction of an envelope value more on each side: a bang may start right at its edge. */
const PEAK_MARGIN_VALUE_FRACTION = 0.25;

/** The peak is found this exactly: so much time one of the peaks read around a loud spot stands for. */
const PEAK_BUCKET_DURATION_MS = toMilliseconds({ milliseconds: 1 });

/** Into so many peaks the range of a loud spot is read: one envelope value with the margin on both sides. */
export const PEAK_BUCKET_COUNT = Math.round(
  ((1 + 2 * PEAK_MARGIN_VALUE_FRACTION) * SECOND_DURATION_MS) / TIMELINE_ENVELOPE_RATE / PEAK_BUCKET_DURATION_MS,
);

/** What reaches this fraction of the loudest sample (−1 dB) is as loud: the first such moment is the peak. */
const PEAK_AMPLITUDE_FRACTION = 0.9;

/**
 * Finds the loud spot a click on the strip means: a pixel can stand for many seconds, so it is looked for within a few
 * pixels of the pointer. It is always a spot of one recording, never one between the two: as long as they are not
 * aligned, the same bang is at two places. The recording that stays still is searched first, and among its loud spots
 * one that the other recording has as well (no further off than the anchor may be) is preferred; the device's recording
 * is used where the first has none. Between equals the nearest is taken.
 *
 * @param pointed.pointedPlaceOffsetMs The place under the pointer.
 * @param pointed.pxDurationMs How much time a pixel of the strip stands for.
 * @returns `null` where nothing stands out, without an envelope, and on a strip so short that one can aim closer than
 *   the envelope tells spots apart: then the pointed place itself is meant.
 */
export function findLoudSpotNear(
  anchorRefinement: Pick<AnchorRefinement, "referencePoint" | "deviceClockPoint" | "previousUncertaintyMs">,
  refinementOffsetMs: number,
  envelopes: AnchorPlaceEnvelopes,
  pointed: { pointedPlaceOffsetMs: number; pxDurationMs: number },
): LoudSpot | null {
  const { referencePoint, deviceClockPoint, previousUncertaintyMs } = anchorRefinement;
  const anchorPlaceLimits = findAnchorPlaceLimits(anchorRefinement, refinementOffsetMs);
  if (!anchorPlaceLimits) return null;
  const searchDurationMs = Math.min(LONGEST_SEARCH_DURATION_MS, SEARCH_RADIUS_PX * pointed.pxDurationMs);
  const reference: SearchedRecording = {
    anchorPoint: referencePoint,
    mediaMsAtAnchor: referencePoint.atMediaMs,
    envelope: envelopes.reference,
  };
  const deviceClock: SearchedRecording = {
    anchorPoint: deviceClockPoint,
    mediaMsAtAnchor: deviceClockPoint.atMediaMs + refinementOffsetMs,
    envelope: envelopes.deviceClock,
  };
  const spotSearch = {
    anchorPlaceLimits,
    pointedPlaceOffsetMs: pointed.pointedPlaceOffsetMs,
    searchDurationMs,
    toleranceDurationMs: Math.min(LONGEST_SEARCH_DURATION_MS, previousUncertaintyMs),
  };
  return findLoudSpotOf(reference, deviceClock, spotSearch) ?? findLoudSpotOf(deviceClock, reference, spotSearch);
}

/**
 * The place of a loud spot's peak: the first moment that is as loud as its loudest one. The waveform has its tip there,
 * from which the sound fades.
 *
 * @param peaks The peaks of the spot's range (`PEAK_BUCKET_COUNT`).
 */
export function getLoudSpotPeakPlaceOffsetMs({ mediaMsAtAnchor, placeOffsetMs }: LoudSpot, peaks: Peaks): number {
  const amplitudes = Array.from(peaks.max, (_, peakIndex) => getPeakAmplitude(peaks, peakIndex));
  const loudestAmplitude = amplitudes.reduce((loudest, amplitude) => Math.max(loudest, amplitude), 0);
  if (loudestAmplitude === 0) return placeOffsetMs;
  const peakIndex = amplitudes.findIndex((amplitude) => amplitude >= loudestAmplitude * PEAK_AMPLITUDE_FRACTION);
  return Math.round(peaks.fromMediaMs + (peakIndex + 0.5) * peaks.bucketMs - mediaMsAtAnchor);
}

/**
 * The best loud spot of one recording within reach: a value of its envelope that no neighbour exceeds, so never the
 * slope of a bang.
 */
function findLoudSpotOf(
  recording: SearchedRecording,
  otherRecording: SearchedRecording,
  spotSearch: {
    anchorPlaceLimits: AnchorPlaceRange;
    pointedPlaceOffsetMs: number;
    searchDurationMs: number;
    /** How far off the same bang may be in the other recording. */
    toleranceDurationMs: number;
  },
): LoudSpot | null {
  const { envelope, mediaMsAtAnchor } = recording;
  if (!envelope) return null;
  const { anchorPlaceLimits, pointedPlaceOffsetMs, searchDurationMs, toleranceDurationMs } = spotSearch;
  const valueDurationMs = SECOND_DURATION_MS / envelope.rate;
  const isAimedCloserThanValues = searchDurationMs < valueDurationMs;
  if (isAimedCloserThanValues) return null;

  const pointedMediaMs = mediaMsAtAnchor + pointedPlaceOffsetMs;
  const firstValueIndex = Math.ceil((pointedMediaMs - searchDurationMs) / valueDurationMs - 0.5);
  const lastValueIndex = Math.floor((pointedMediaMs + searchDurationMs) / valueDurationMs - 0.5);
  const getLoudness = (valueIndex: number) => envelope.loudnessValues[valueIndex] ?? 0;
  const reachedValues = Array.from({ length: Math.max(0, lastValueIndex - firstValueIndex + 1) }, (_, index) => {
    const valueIndex = firstValueIndex + index;
    const placeOffsetMs = Math.round((valueIndex + 0.5) * valueDurationMs - mediaMsAtAnchor);
    return { valueIndex, placeOffsetMs, loudness: getLoudness(valueIndex) };
  }).filter(
    ({ placeOffsetMs }) =>
      placeOffsetMs >= anchorPlaceLimits.startPlaceOffsetMs && placeOffsetMs <= anchorPlaceLimits.endPlaceOffsetMs,
  );
  const quietestLoudness = reachedValues.reduce((quietest, { loudness }) => Math.min(quietest, loudness), Infinity);
  const [bestSpot] = reachedValues
    .filter(
      ({ valueIndex, loudness }) =>
        loudness - quietestLoudness >= SMALLEST_LOUDNESS_RISE_ENVELOPE_STEPS &&
        loudness >= getLoudness(valueIndex - 1) &&
        loudness >= getLoudness(valueIndex + 1),
    )
    .map((spot) => ({
      ...spot,
      loudnessInBoth: spot.loudness + getLoudestValueNear(otherRecording, spot.placeOffsetMs, toleranceDurationMs),
      distanceMs: Math.abs(spot.placeOffsetMs - pointedPlaceOffsetMs),
    }))
    .toSorted((a, b) => b.loudnessInBoth - a.loudnessInBoth || a.distanceMs - b.distanceMs);
  if (!bestSpot) return null;
  return {
    sourceId: recording.anchorPoint.source.id,
    mediaMsAtAnchor,
    placeOffsetMs: bestSpot.placeOffsetMs,
    fromMediaMs: Math.max(0, (bestSpot.valueIndex - PEAK_MARGIN_VALUE_FRACTION) * valueDurationMs),
    toMediaMs: (bestSpot.valueIndex + 1 + PEAK_MARGIN_VALUE_FRACTION) * valueDurationMs,
  };
}

/** The loudest value of a recording's envelope around a place; 0 without an envelope. */
function getLoudestValueNear(recording: SearchedRecording, placeOffsetMs: number, toleranceDurationMs: number): number {
  const { envelope, mediaMsAtAnchor } = recording;
  if (!envelope) return 0;
  const valueDurationMs = SECOND_DURATION_MS / envelope.rate;
  const stepCount = Math.ceil(toleranceDurationMs / valueDurationMs);
  return Array.from({ length: 2 * stepCount + 1 }, (_, index) =>
    getLoudnessValueAt(envelope, mediaMsAtAnchor + placeOffsetMs + (index - stepCount) * valueDurationMs),
  ).reduce((loudest, loudness) => Math.max(loudest, loudness), 0);
}
