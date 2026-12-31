/**
 * Room “Zeitachse”, the reckoning of the strip on which fine alignment lets one choose another place for an anchor
 * (`apps/desktop/src/renderer/rooms/timeline/tasks/deviceClocks/anchorRefinement/anchorPlace.ts`), where a click lands (`loudSpot.ts`), what the strip
 * draws (`envelope.ts`) and what is kept of the changes (`refinementDraft.ts`). The strip in the task panel is tested
 * in `room-timeline-anchor-place.test.tsx`.
 */
import { describe, expect, it } from "vite-plus/test";
import { SESSION_VIEW } from "../../../../../../src/renderer/gallery/fixtures/session-fixture.ts";
import {
  clampAnchorPlaceOffsetMs,
  findAnchorPlaceLimits,
  getAnchorPlaceFrame,
  getAnchorPlaceStripRange,
  getPlaceOffsetMsAtStripFraction,
  getStripFraction,
} from "../../../../../../src/renderer/rooms/timeline/tasks/deviceClocks/anchorRefinement/anchorPlace.ts";
import {
  findAnchorRefinement,
  type AnchorRefinement,
} from "../../../../../../src/renderer/rooms/timeline/tasks/deviceClocks/anchorRefinement/anchorRefinement.ts";
import {
  findLoudSpotNear,
  getLoudSpotPeakPlaceOffsetMs,
} from "../../../../../../src/renderer/rooms/timeline/tasks/deviceClocks/anchorRefinement/loudSpot.ts";
import { getEnvelopePartShape, type Envelope } from "../../../../../../src/renderer/session/envelope.ts";
import {
  hasUnsavedAnchorChanges,
  getDraftMovedByHand,
  getDraftUncertaintyMs,
  getDraftWithMatch,
  getDraftWithPlace,
  UNCHANGED_REFINEMENT_DRAFT,
} from "../../../../../../src/renderer/rooms/timeline/tasks/deviceClocks/anchorRefinement/refinementDraft.ts";

const HOUR_MS = 3_600_000;

describe("where the place of an anchor can lie", () => {
  it.each`
    situation                                  | reference             | device               | refinementOffsetMs | start      | end
    ${"the device's file lies inside"}         | ${[370_000, HOUR_MS]} | ${[60_000, 782_000]} | ${0}               | ${-60_000} | ${722_000}
    ${"the device's file begins earlier"}      | ${[2_000, HOUR_MS]}   | ${[60_000, 782_000]} | ${0}               | ${-2_000}  | ${722_000}
    ${"the reference ends first"}              | ${[370_000, 400_000]} | ${[60_000, 782_000]} | ${0}               | ${-60_000} | ${30_000}
    ${"the outline is moved to a later point"} | ${[370_000, HOUR_MS]} | ${[60_000, 782_000]} | ${137}             | ${-60_137} | ${721_863}
    ${"the outline is moved by a fraction"}    | ${[370_000, HOUR_MS]} | ${[60_000, 782_000]} | ${0.4}             | ${-60_000} | ${721_999}
    ${"one length is not known"}               | ${[370_000, null]}    | ${[60_000, 782_000]} | ${0}               | ${-60_000} | ${722_000}
    ${"they share less than a second"}         | ${[59_300, 60_000]}   | ${[100, HOUR_MS]}    | ${0}               | ${-100}    | ${700}
  `("reaches from $start to $end ms when $situation", ({ reference, device, refinementOffsetMs, start, end }) => {
    const limits = findAnchorPlaceLimits(createRefinement({ reference, device }), refinementOffsetMs);
    expect(limits).toEqual({ startPlaceOffsetMs: start, endPlaceOffsetMs: end });
  });

  it("is not to be chosen when neither length is known, or nothing is shared", () => {
    expect(findAnchorPlaceLimits(createRefinement({ reference: [0, null], device: [0, null] }), 0)).toBeNull();
    expect(findAnchorPlaceLimits(createRefinement({ reference: [0, 5_000], device: [9_000, 9_000] }), 0)).toBeNull();
  });

  it("keeps a wanted place inside, in whole ms", () => {
    const limits = { startPlaceOffsetMs: -100, endPlaceOffsetMs: 700 };
    expect(clampAnchorPlaceOffsetMs(limits, -5_000)).toBe(-100);
    expect(clampAnchorPlaceOffsetMs(limits, 5_000)).toBe(700);
    expect(clampAnchorPlaceOffsetMs(limits, 300.4)).toBe(300);
    expect(clampAnchorPlaceOffsetMs(limits, -0.2)).toBe(0);
  });
});

describe("the strip of the places", () => {
  it("shows the shared stretch with a little beside it, and every place also once the outline is moved far", () => {
    // Given
    const unmovedLimits = { startPlaceOffsetMs: 0, endPlaceOffsetMs: 10_000 };

    // Then
    expect(getAnchorPlaceStripRange(unmovedLimits, unmovedLimits)).toEqual({
      startPlaceOffsetMs: -250,
      endPlaceOffsetMs: 10_250,
    });
    const movedLimits = { startPlaceOffsetMs: -4_000, endPlaceOffsetMs: 6_000 };
    expect(getAnchorPlaceStripRange(unmovedLimits, movedLimits)).toEqual({
      startPlaceOffsetMs: -4_350,
      endPlaceOffsetMs: 10_350,
    });
  });

  it("reads the same place off the strip that it draws there", () => {
    const stripRange = { startPlaceOffsetMs: -250, endPlaceOffsetMs: 10_250 };
    expect(getStripFraction(stripRange, 5_000)).toBe(0.5);
    expect(getPlaceOffsetMsAtStripFraction(stripRange, getStripFraction(stripRange, 1_234))).toBeCloseTo(1_234);
  });

  it.each`
    situation                                      | stripDurationMs | placeMs    | visibleMs | leftPx | widthPx
    ${"a second of three hours is 16 pixels wide"} | ${3 * HOUR_MS}  | ${HOUR_MS} | ${1_000}  | ${192} | ${16}
    ${"five of ten seconds are half the strip"}    | ${10_000}       | ${5_000}   | ${5_000}  | ${150} | ${300}
    ${"it ends where the strip ends"}              | ${10_000}       | ${9_000}   | ${5_000}  | ${390} | ${210}
    ${"the view is longer than what is shared"}    | ${10_000}       | ${4_000}   | ${30_000} | ${0}   | ${600}
  `("frames the visible stretch: $situation", ({ stripDurationMs, placeMs, visibleMs, leftPx, widthPx }) => {
    const stripRange = { startPlaceOffsetMs: 0, endPlaceOffsetMs: stripDurationMs };
    const frame = getAnchorPlaceFrame(stripRange, placeMs, visibleMs, 600);
    expect(frame.leftPx).toBeCloseTo(leftPx);
    expect(frame.widthPx).toBeCloseTo(widthPx);
  });
});

describe("a click on the strip", () => {
  // The device's file starts 300 s into the reference; both ten minutes and more, four values a second.
  const REFINEMENT = createRefinement({ reference: [300_000, 900_000], device: [0, 600_000] });
  const LIMITS = { startPlaceOffsetMs: 0, endPlaceOffsetMs: 600_000 };

  it("lands on the loudest spot within eight pixels of the pointer", () => {
    // Given: a bang both recorded 100 s after the anchor, a pixel is one second
    const envelopes = {
      reference: createEnvelope(900, { 400: 220 }),
      deviceClock: createEnvelope(600, { 100: 240 }),
    };
    const click = (pointedPlaceOffsetMs: number) =>
      findLoudSpotNear(REFINEMENT, 0, envelopes, { pointedPlaceOffsetMs, pxDurationMs: 1_000 })?.placeOffsetMs;

    // Then: in the middle of its quarter of a second; further away nothing stands out and the pointer counts
    expect(click(102_600)).toBe(100_125);
    expect(click(97_000)).toBe(100_125);
    expect(click(109_000)).toBeUndefined();
  });

  it("prefers the spot that is loud in both recordings to the one only one of them heard", () => {
    // Given
    const envelopes = {
      reference: createEnvelope(900, { 398: 250, 401: 200 }),
      deviceClock: createEnvelope(600, { 101: 200 }),
    };

    // Then
    expect(
      findLoudSpotNear(REFINEMENT, 0, envelopes, { pointedPlaceOffsetMs: 99_000, pxDurationMs: 1_000 })?.placeOffsetMs,
    ).toBe(101_125);
  });

  it("lands on the bang of one recording while they are not aligned, never where both fade", () => {
    // Given: the same bang, half a second later in the device's recording; it fades over a second and more
    const envelopes = {
      reference: createEnvelope(900, { 400: 240, 400.25: 215, 400.5: 190, 400.75: 165, 401: 140 }),
      deviceClock: createEnvelope(600, { 100.5: 240, 100.75: 215, 101: 190, 101.25: 165, 101.5: 140 }),
    };
    const pointed = { pointedPlaceOffsetMs: 102_000, pxDurationMs: 1_000 };

    // Then: where the reference has it, and in the device's recording where only that one can be read
    expect(findLoudSpotNear(REFINEMENT, 0, envelopes, pointed)).toMatchObject({
      sourceId: REFINEMENT.referencePoint.source.id,
      placeOffsetMs: 100_125,
    });
    expect(findLoudSpotNear(REFINEMENT, 0, { ...envelopes, reference: null }, pointed)).toMatchObject({
      sourceId: REFINEMENT.deviceClockPoint.source.id,
      placeOffsetMs: 100_625,
    });
  });

  it("does not land on the slope of a bang whose peak is out of reach", () => {
    const envelopes = { reference: createEnvelope(900, { 400: 240, 400.25: 215, 400.5: 190 }), deviceClock: null };
    const pointed = { pointedPlaceOffsetMs: 108_300, pxDurationMs: 1_000 };
    expect(findLoudSpotNear(REFINEMENT, 0, envelopes, pointed)).toBeNull();
  });

  it("moves on to the first moment that is as loud as the loudest one", () => {
    // Given: the peaks of 400 ms from 399.9 s on, the bang starts 120 ms in, is even louder 3 ms later, and fades
    const loudSpot = findLoudSpotNear(
      REFINEMENT,
      0,
      { reference: createEnvelope(900, { 400: 240 }), deviceClock: null },
      { pointedPlaceOffsetMs: 102_000, pxDurationMs: 1_000 },
    )!;
    const max = Float32Array.from({ length: 400 }, (_, index) =>
      index < 120 ? 0.01 : 0.76 * Math.exp(-(index - 120) / 50),
    );
    const min = max.map((amplitude) => -amplitude);
    min[123] = -0.8;
    const peaks = { fromMediaMs: 399_900, toMediaMs: 400_300, bucketMs: 1, min, max, rms: max };

    // Then
    expect(getLoudSpotPeakPlaceOffsetMs(loudSpot, peaks)).toBe(100_021);
    const silence = new Float32Array(400);
    expect(getLoudSpotPeakPlaceOffsetMs(loudSpot, { ...peaks, min: silence, max: silence })).toBe(100_125);
  });

  it("looks where the moved outline lies", () => {
    // Given: only the device has an envelope, its bang at 100 s, the outline 2 s further
    const envelopes = { reference: null, deviceClock: createEnvelope(600, { 100: 240 }) };

    // Then
    expect(
      findLoudSpotNear(REFINEMENT, 2_000, envelopes, { pointedPlaceOffsetMs: 99_000, pxDurationMs: 1_000 })
        ?.placeOffsetMs,
    ).toBe(98_125);
  });

  it("looks no further than half a minute on the strip of a recording of hours", () => {
    // Given: a pixel is a minute, the bang 90 s away
    const envelopes = { reference: null, deviceClock: createEnvelope(600, { 390: 250 }) };

    // Then
    expect(
      findLoudSpotNear(REFINEMENT, 0, envelopes, { pointedPlaceOffsetMs: 300_000, pxDurationMs: 60_000 })
        ?.placeOffsetMs,
    ).toBeUndefined();
  });

  it("never lands outside the stretch both share, however loud it is there", () => {
    // Given: the reference has a bang right before the device's file starts
    const envelopes = { reference: createEnvelope(900, { 299: 250 }), deviceClock: createEnvelope(600, { 2: 150 }) };

    // When
    const { placeOffsetMs } = findLoudSpotNear(REFINEMENT, 0, envelopes, {
      pointedPlaceOffsetMs: 500,
      pxDurationMs: 1_000,
    })!;

    // Then
    expect(placeOffsetMs).toBe(2_125);
    expect(clampAnchorPlaceOffsetMs(LIMITS, placeOffsetMs)).toBe(placeOffsetMs);
  });

  it.each`
    situation                                            | loudSpots       | pxDurationMs
    ${"without an envelope"}                             | ${null}         | ${1_000}
    ${"where the sound is even"}                         | ${{}}           | ${1_000}
    ${"where one aims closer than the envelope can say"} | ${{ 100: 240 }} | ${20}
  `("means the pointed place itself $situation", ({ loudSpots, pxDurationMs }) => {
    const envelopes = { reference: null, deviceClock: loudSpots && createEnvelope(600, loudSpots) };
    const pointed = { pointedPlaceOffsetMs: 100_500, pxDurationMs };
    expect(findLoudSpotNear(REFINEMENT, 0, envelopes, pointed)).toBeNull();
  });
});

describe("the curve on the strip", () => {
  it("keeps a short bang visible, however long the recording is, and stays empty outside the file", () => {
    // Given: a minute with a bang at 30 s, drawn in seven columns from ten seconds before the file on
    const envelope = createEnvelope(60, { 30: 250 });

    // When
    const columnHeights = getEnvelopePartShape(envelope, { fromMediaMs: -10_000, toMediaMs: 60_000, columnCount: 7 });

    // Then
    expect(columnHeights[0]).toBeNull();
    expect(columnHeights[4]).toBe(1);
    expect(columnHeights[3]).toBeLessThan(0.05);
  });

  it("runs evenly between two values where the strip is finer than the envelope", () => {
    // Given: a quarter of a second loud, the next silent
    const envelope: Envelope = { rate: 4, loudnessValues: Uint8Array.from([250, 0, 0, 0]) };

    // When
    const columnHeights = getEnvelopePartShape(envelope, { fromMediaMs: 0, toMediaMs: 500, columnCount: 50 });

    // Then: falls from column to column between the middles of both
    const betweenMiddles = columnHeights.slice(13, 37).map((columnHeight) => columnHeight!);
    expect(betweenMiddles.every((height, column) => column === 0 || height < betweenMiddles[column - 1]!)).toBe(true);
  });

  it("leaves near silence low", () => {
    const columnHeights = getEnvelopePartShape(createEnvelope(10, { 5: 40 }), {
      fromMediaMs: 0,
      toMediaMs: 10_000,
      columnCount: 10,
    });
    expect(Math.max(...columnHeights.map((columnHeight) => columnHeight ?? 0))).toBeLessThan(0.2);
  });
});

describe("what fine alignment has changed so far", () => {
  // An anchor exact to a second.
  const REFINEMENT = createRefinement({ reference: [370_000, HOUR_MS], device: [60_000, 782_000] });
  const CLEAR_MATCH = { positionInBMediaMs: 60_137, score: 0.9, distinctness: 2 };
  const AMBIGUOUS_MATCH = { ...CLEAR_MATCH, distinctness: 1.2 };
  const movedByHand = getDraftMovedByHand(UNCHANGED_REFINEMENT_DRAFT, 137);

  it("keeps how exact the anchor is when only its place changes", () => {
    // When
    const draft = getDraftWithPlace(UNCHANGED_REFINEMENT_DRAFT, 5_000);

    // Then
    expect(draft).toMatchObject({ refinementOffsetMs: 0, lastRefinementStep: "placeChosen" });
    expect(getDraftUncertaintyMs(REFINEMENT, draft)).toBe(1_000);
    expect(hasUnsavedAnchorChanges(REFINEMENT, draft)).toBe(true);
    expect(hasUnsavedAnchorChanges(REFINEMENT, UNCHANGED_REFINEMENT_DRAFT)).toBe(false);
  });

  it("keeps the move and what it rests on at another place", () => {
    // When
    const draft = getDraftWithPlace(movedByHand, 5_000);

    // Then
    expect(draft).toMatchObject({ refinementOffsetMs: 137, refinementOffsetBasis: "byHand" });
    expect(getDraftUncertaintyMs(REFINEMENT, draft)).toBe(20);
    expect(getDraftWithPlace(draft, 0)).toEqual(movedByHand);
  });

  it("counts a clear match as exact to 20 ms, an unclear one as no more exact than before", () => {
    // When
    const clearDraft = getDraftWithMatch(UNCHANGED_REFINEMENT_DRAFT, REFINEMENT, CLEAR_MATCH);
    const ambiguousDraft = getDraftWithMatch(UNCHANGED_REFINEMENT_DRAFT, REFINEMENT, AMBIGUOUS_MATCH);

    // Then
    expect(clearDraft.refinementOffsetMs).toBe(137);
    expect(getDraftUncertaintyMs(REFINEMENT, clearDraft)).toBe(20);
    expect(ambiguousDraft.refinementOffsetMs).toBe(137);
    expect(getDraftUncertaintyMs(REFINEMENT, ambiguousDraft)).toBe(1_000);
    // An anchor that was exact is off by the move, if the move is wrong.
    expect(getDraftUncertaintyMs({ previousUncertaintyMs: 20 }, ambiguousDraft)).toBe(137);
  });

  it("has something to store when a clear match confirms an anchor that was less exact, until the place changes", () => {
    // When
    const confirmed = getDraftWithMatch(UNCHANGED_REFINEMENT_DRAFT, REFINEMENT, {
      ...CLEAR_MATCH,
      positionInBMediaMs: 60_000,
    });

    // Then
    expect(hasUnsavedAnchorChanges(REFINEMENT, confirmed)).toBe(true);
    expect(hasUnsavedAnchorChanges({ ...REFINEMENT, previousUncertaintyMs: 20 }, confirmed)).toBe(false);
    expect(getDraftUncertaintyMs(REFINEMENT, getDraftWithPlace(confirmed, 5_000))).toBe(1_000);
  });

  it("stays as it is when nothing matched", () => {
    expect(getDraftWithMatch(movedByHand, REFINEMENT, null)).toEqual({
      ...movedByHand,
      lastRefinementStep: "noMatchFound",
    });
  });
});

/** An anchor between two recordings, each given by its point and its length in ms; exact to a second. */
function createRefinement(points: {
  reference: [atMediaMs: number, durationMs: number | null];
  device: [atMediaMs: number, durationMs: number | null];
}): AnchorRefinement {
  const refinement = findAnchorRefinement(SESSION_VIEW.anchors[0]!, SESSION_VIEW, 167_000)!;
  const [referenceMediaMs, referenceDurationMs] = points.reference;
  const [deviceMediaMs, deviceDurationMs] = points.device;
  return {
    ...refinement,
    previousUncertaintyMs: 1_000,
    referencePoint: {
      source: { ...refinement.referencePoint.source, durationMs: referenceDurationMs },
      atMediaMs: referenceMediaMs,
    },
    deviceClockPoint: {
      source: { ...refinement.deviceClockPoint.source, durationMs: deviceDurationMs },
      atMediaMs: deviceMediaMs,
    },
  };
}

/** An even, quiet envelope of four values a second, with single louder values at the given seconds. */
function createEnvelope(durationSeconds: number, loudSpots: Record<number, number>): Envelope {
  const loudnessValues = new Uint8Array(durationSeconds * 4).fill(30);
  for (const [atSeconds, loudness] of Object.entries(loudSpots)) loudnessValues[Number(atSeconds) * 4] = loudness;
  return { rate: 4, loudnessValues };
}
