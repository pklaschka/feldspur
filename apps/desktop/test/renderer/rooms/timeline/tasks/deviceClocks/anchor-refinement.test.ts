// @vitest-environment happy-dom
/**
 * Room “Zeitachse”, the calculations for fine alignment
 * (`apps/desktop/src/renderer/rooms/timeline/model/anchorRefinement/refinementOffset.ts`): which waveform stays fixed,
 * what the waveforms show, and what offset a move results in. The flow in the task panel is tested in
 * `room-timeline-refinement.test.tsx`.
 */
import { describe, expect, it } from "vite-plus/test";
import type { Peaks } from "@feldspur/core/waveform";
import type { AnchorView } from "../../../../../../src/shared/api/index.ts";
import { SESSION_VIEW } from "../../../../../../src/renderer/gallery/fixtures/session-fixture.ts";
import { formatDurationDigits } from "../../../../../../src/renderer/i18n/format.ts";
import {
  clampRefinementOffsetMs,
  getAnchorRefinementAtPlace,
  getEmptyViewFractions,
  getRefinedAnchorOffsetMs,
  getRefinementStereoPair,
  isRefinedPointInFile,
  isWaveformMoved,
  toRefinedAnchorInput,
  VISIBLE_DURATIONS_MS,
} from "../../../../../../src/renderer/rooms/timeline/model/anchorRefinement/refinementOffset.ts";
import { getRefinementTicks } from "../../../../../../src/renderer/rooms/timeline/model/anchorRefinement/anchorRefinementTicks.ts";
import { getWaveformShape } from "../../../../../../src/renderer/rooms/timeline/model/anchorRefinement/waveformShape.ts";
import {
  getReachableMediaRange,
  getTilePeakCount,
  getWaveformTileRanges,
} from "../../../../../../src/renderer/rooms/timeline/model/anchorRefinement/waveformTiles.ts";
import { showsUndoMessage } from "../../../../../../src/renderer/shell/history.ts";
import { findAnchorRefinement } from "../../../../../../src/renderer/rooms/timeline/model/anchorRefinement/anchorRefinement.ts";

/** Ties the recorder's A-01 (6:10 in) to the start of the tripod camera's V-01. */
const ANCHOR = SESSION_VIEW.anchors[0]!;

/** The anchor at a point well inside both files, so the device's waveform can move both ways. */
const INNER_ANCHOR = createAnchor({ b: { sourceId: ANCHOR.b.sourceId, atMediaMs: 60_000 } });
const INNER_REFINEMENT = findAnchorRefinement(INNER_ANCHOR, SESSION_VIEW, 167_000)!;

describe("an anchor as fine alignment sees it", () => {
  it("lets the recording of the anchored device move and the other stand still, whichever end it is", () => {
    // When
    const refinement = findAnchorRefinement(ANCHOR, SESSION_VIEW, null)!;
    const turnedRound = findAnchorRefinement(createAnchor({ a: ANCHOR.b, b: ANCHOR.a }), SESSION_VIEW, null)!;

    // Then
    expect(refinement.device.id).toBe("tripod");
    expect(refinement.deviceClockPoint.source.id).toBe(ANCHOR.b.sourceId);
    expect(refinement.referencePoint).toEqual({
      source: SESSION_VIEW.sources.find((source) => source.id === ANCHOR.a.sourceId),
      atMediaMs: ANCHOR.a.atMediaMs,
    });
    expect(refinement.deviceClockEndName).toBe("b");
    expect(turnedRound.deviceClockEndName).toBe("a");
    expect(turnedRound.deviceClockPoint.source.id).toBe(ANCHOR.b.sourceId);
  });

  it("finds nothing to align when a file is gone or is no recording", () => {
    // Given
    const photo = SESSION_VIEW.sources.find((source) => source.sourceKind === "photo")!;

    // Then
    expect(
      findAnchorRefinement(createAnchor({ b: { sourceId: "gone", atMediaMs: 0 } }), SESSION_VIEW, null),
    ).toBeNull();
    expect(
      findAnchorRefinement(createAnchor({ b: { sourceId: photo.id, atMediaMs: 0 } }), SESSION_VIEW, null),
    ).toBeNull();
  });

  it.each`
    previousAnchorOffsetMs | refinementOffsetMs | refinedAnchorOffsetMs
    ${167_000}             | ${300}             | ${167_300}
    ${167_000}             | ${-300}            | ${166_700}
    ${-63_000}             | ${300}             | ${-62_700}
  `(
    "puts a clock that was $previousAnchorOffsetMs ms off at $refinedAnchorOffsetMs ms after a move of $refinementOffsetMs ms",
    ({ previousAnchorOffsetMs, refinementOffsetMs, refinedAnchorOffsetMs }) => {
      expect(getRefinedAnchorOffsetMs(previousAnchorOffsetMs, refinementOffsetMs)).toBe(refinedAnchorOffsetMs);
    },
  );

  it("hands on the same two files in the same order, the device's point moved, as exact as it is told", () => {
    // When
    const anchorInput = toRefinedAnchorInput(INNER_REFINEMENT, 347, 20);
    const turnedRound = findAnchorRefinement(
      createAnchor({ a: INNER_ANCHOR.b, b: INNER_ANCHOR.a }),
      SESSION_VIEW,
      null,
    )!;

    // Then
    expect(anchorInput).toEqual({
      aSourceId: ANCHOR.a.sourceId,
      aAtMediaPosition: "370.000",
      bSourceId: ANCHOR.b.sourceId,
      bAtMediaPosition: "60.347",
      precision: "exact",
      uncertaintyMs: 20,
      note: "",
    });
    expect(toRefinedAnchorInput(turnedRound, -347, 20)).toMatchObject({
      aSourceId: ANCHOR.b.sourceId,
      aAtMediaPosition: "59.653",
      bSourceId: ANCHOR.a.sourceId,
      bAtMediaPosition: "370.000",
    });
  });

  it("ties both recordings later at another place, so they lie to each other as before", () => {
    // When
    const refinementAtPlace = getAnchorRefinementAtPlace(INNER_REFINEMENT, 251_000);

    // Then
    expect(toRefinedAnchorInput(refinementAtPlace, 347, 1_000)).toMatchObject({
      aAtMediaPosition: "621.000",
      bAtMediaPosition: "311.347",
      uncertaintyMs: 1_000,
    });
    expect(refinementAtPlace.previousAnchorOffsetMs).toBe(167_000);
  });

  it("calls a point before the start or after the end of the device's recording outside the file", () => {
    // Given
    const fileDurationMs = INNER_REFINEMENT.deviceClockPoint.source.durationMs!;

    // Then
    expect(isRefinedPointInFile(INNER_REFINEMENT, -60_000)).toBe(true);
    expect(isRefinedPointInFile(INNER_REFINEMENT, -60_001)).toBe(false);
    expect(isRefinedPointInFile(INNER_REFINEMENT, fileDurationMs - 60_000 + 1)).toBe(false);
  });

  it("lets both recordings sound from the same span before the moment, the moved one from its moved point", () => {
    // When
    const pair = getRefinementStereoPair(INNER_REFINEMENT, 300);
    const atFileStart = getRefinementStereoPair(findAnchorRefinement(ANCHOR, SESSION_VIEW, null)!, 300);

    // Then
    expect(pair.left).toMatchObject({ sourceId: ANCHOR.a.sourceId, startMediaMs: 368_500 });
    expect(pair.right).toMatchObject({ sourceId: ANCHOR.b.sourceId, startMediaMs: 58_800 });
    // Only 300 ms of the device's file come before the moment.
    expect(atFileStart.left.startMediaMs).toBe(369_700);
    expect(atFileStart.right.startMediaMs).toBe(0);
  });
});

describe("the picture of a waveform", () => {
  it("loads only the tiles around the point, however long the recording is", () => {
    const threeHoursMs = 3 * 3_600_000;
    expect(getWaveformTileRanges(5_000_000, 5_000, threeHoursMs)).toEqual([
      { fromMediaMs: 4_990_000, toMediaMs: 4_995_000 },
      { fromMediaMs: 4_995_000, toMediaMs: 5_000_000 },
      { fromMediaMs: 5_000_000, toMediaMs: 5_005_000 },
      { fromMediaMs: 5_005_000, toMediaMs: 5_010_000 },
    ]);
    // Moved by less than half a view: the same tiles.
    expect(getWaveformTileRanges(5_002_400, 5_000, threeHoursMs)[0]!.fromMediaMs).toBe(4_990_000);
    expect(getWaveformTileRanges(5_002_600, 5_000, threeHoursMs)[0]!.fromMediaMs).toBe(4_995_000);
  });

  it("asks for nothing before the start or after the end of the file", () => {
    expect(getWaveformTileRanges(300, 1_000, 1_500)).toEqual([
      { fromMediaMs: 0, toMediaMs: 1_000 },
      { fromMediaMs: 1_000, toMediaMs: 2_000 },
    ]);
  });

  it.each`
    visibleColumnCount | peakCount | reason
    ${1736}            | ${7168}   | ${"four peaks per device pixel, rounded up"}
    ${1790}            | ${7168}   | ${"the same peaks after a small resize"}
    ${5120}            | ${16384}  | ${"never more than can be asked for, still three per pixel"}
  `(
    "asks for $peakCount peaks per tile on $visibleColumnCount pixels: $reason",
    ({ visibleColumnCount, peakCount }) => {
      expect(getTilePeakCount(visibleColumnCount)).toBe(peakCount);
    },
  );

  it("offers a fifth of a second as the closest view", () => {
    expect(Object.values(VISIBLE_DURATIONS_MS)).toEqual([200, 1_000, 5_000, 30_000]);
  });

  it.each(Object.values(VISIBLE_DURATIONS_MS))(
    "shows a click of 2 ms at its full height and no wider than it is when %i ms are visible",
    (visibleDurationMs) => {
      // Given: silence with a click a third of a view after the point
      const clickStartMediaMs = 60_000 + Math.round(visibleDurationMs / 3);
      const getSample = (mediaMs: number) =>
        mediaMs >= clickStartMediaMs && mediaMs < clickStartMediaMs + 2 ? 0.8 * Math.cos(Math.PI * mediaMs) : 0;

      // When
      const { levelAt, columnDurationMs, columnLevels } = getShapeOfSound(getSample, visibleDurationMs);

      // Then
      expect(levelAt(clickStartMediaMs + 0.001)).toBeCloseTo(1);
      const raisedColumnCount = columnLevels.filter((level) => level > 0).length;
      expect(raisedColumnCount).toBeLessThanOrEqual(Math.ceil(2 / columnDurationMs) + 1);
    },
  );

  it.each(Object.values(VISIBLE_DURATIONS_MS).filter((visibleDurationMs) => visibleDurationMs <= 5_000))(
    "keeps a pause of 50 ms a valley down to the middle line when %i ms are visible",
    (visibleDurationMs) => {
      // Given: a tone with a pause right after the point
      const isPause = (mediaMs: number) => mediaMs >= 60_000 && mediaMs < 60_050;
      const getSample = (mediaMs: number) => (isPause(mediaMs) ? 0 : 0.5 * Math.cos((Math.PI * mediaMs) / 2));

      // When
      const { levelAt, columnDurationMs } = getShapeOfSound(getSample, visibleDurationMs);

      // Then: silent over the whole pause, loud right beside it
      for (let mediaMs = 60_000 + columnDurationMs; mediaMs < 60_050 - columnDurationMs; mediaMs += columnDurationMs)
        expect(levelAt(mediaMs)).toBe(0);
      expect(levelAt(60_000 - 2)).toBeGreaterThan(0.9);
      expect(levelAt(60_050 + 2)).toBeGreaterThan(0.9);
    },
  );

  it("gives every pixel column a value of its own from the sound", () => {
    // Given: a sound that gets steadily louder
    const getSample = (mediaMs: number) => 0.2 + Math.abs(mediaMs - 58_000) / 10_000;

    // When
    const { columnLevels } = getShapeOfSound(getSample, VISIBLE_DURATIONS_MS.oneSecond);

    // Then: in the visible stretch no two neighbours are equal, as they would be if columns shared a value
    const visibleLevels = columnLevels.subarray(3 * 500, 4 * 500);
    const isRepeated = visibleLevels.some((level, column) => column > 0 && level === visibleLevels[column - 1]);
    expect(isRepeated).toBe(false);
  });

  it("puts each peak in its column, the loudest at full height, and leaves empty what the peaks do not cover", () => {
    // Given: peaks from 1 s on, and others after a gap
    const tiles = [createPeaks(1_000, [0.25, 0.5], 1_000), createPeaks(4_000, [0.5], 1_000)];

    // When
    const shape = getShape(tiles, "linear", { fromMediaMs: 0, toMediaMs: 5_000 });

    // Then
    expect(shape.firstColumn).toBe(1);
    expect([...shape.columnLevels]).toEqual([0.5, 1, 0, 1]);
  });

  it("fills the columns between coarse peaks, which are shown while the finer ones load", () => {
    const shape = getShape([createPeaks(0, [0.5, 0.25], 3_000)], "linear");
    expect([...shape.columnLevels]).toEqual([1, 1, 1, 0.5, 0.5, 0.5]);
  });

  it("shows quiet speech next to a sharp sound taller on the logarithmic scale than on the linear one", () => {
    // Given: speech with a hundredth of the amplitude of a sharp sound
    const tiles = [createPeaks(0, [0.01, 1], 1_000)];

    // When
    const [linearSpeechHeight, linearSharpSoundHeight] = getShape(tiles, "linear").columnLevels;
    const [logSpeechHeight, logSharpSoundHeight] = getShape(tiles, "log").columnLevels;

    // Then: on the linear scale the speech nearly vanishes; on the logarithmic one (−40 dB in a range of 50 dB) it is a
    // fifth as high as the sharp sound
    expect(linearSharpSoundHeight).toBe(1);
    expect(logSharpSoundHeight).toBe(1);
    expect(linearSpeechHeight).toBeCloseTo(0.01);
    expect(logSpeechHeight).toBeCloseTo(0.2);
  });

  it("stays empty while the peaks load, and for silence", () => {
    expect(getShape([], "log").columnLevels).toHaveLength(0);
    expect([...getShape([createPeaks(0, [0, 0], 1_000)], "log").columnLevels]).toEqual([0, 0]);
  });

  it("raises a quiet recording to the full height by itself, but leaves near silence low", () => {
    // Given: a loud camera, a recorder that took the same sound at a twentieth, and one that recorded only its own hiss
    const getLevels = (levels: number[]) => getShape([createPeaks(0, levels, 1_000)], "log").columnLevels;
    const loudLevels = getLevels([0.1, 1]);
    const quietLevels = getLevels([0.005, 0.05]);

    // Then: the same sound has the same shape, however loud it was recorded
    expect(quietLevels[0]).toBeCloseTo(loudLevels[0]!);
    expect(quietLevels[1]).toBeCloseTo(1);
    expect(getLevels([0.0002, 0.0003])[1]).toBeLessThan(0.25);
  });

  it("is not pressed down by a bang that cannot come into view", () => {
    // Given: a bang in the first tile, quiet speech in the others, the point between the third and the fourth
    const tiles = [1, 0.05, 0.05, 0.05].map((level, tileIndex) => createPeaks(tileIndex * 1_000, [level], 1_000));

    // When
    const [bangHeight, , speechHeight] = getShape(tiles, "linear", getReachableMediaRange(3_100, 1_000)).columnLevels;

    // Then
    expect(speechHeight).toBe(1);
    expect(bangHeight).toBe(1);
  });

  it("moves by fractions of a millisecond, and keeps the anchor until a whole one is reached", () => {
    expect(clampRefinementOffsetMs(INNER_REFINEMENT, 0.3)).toBe(0.3);
    expect(clampRefinementOffsetMs(INNER_REFINEMENT, -60_000.4)).toBe(-60_000);
    expect(isWaveformMoved(-0.3)).toBe(false);
    expect(isWaveformMoved(-0.6)).toBe(true);
    // Half a millisecond counts as it is stored: 59 999.5 becomes 60 000 again, 60 000.5 does not.
    expect(isWaveformMoved(-0.5)).toBe(false);
    expect(toRefinedAnchorInput(INNER_REFINEMENT, -0.5, 20).bAtMediaPosition).toBe("60.000");
    expect(isWaveformMoved(0.5)).toBe(true);
  });

  it.each`
    visibleDurationMs | areaWidthPx | stepMs    | fractionDigits
    ${200}            | ${900}      | ${20}     | ${2}
    ${1_000}          | ${900}      | ${100}    | ${1}
    ${5_000}          | ${900}      | ${500}    | ${1}
    ${30_000}         | ${900}      | ${5_000}  | ${1}
    ${30_000}         | ${300}      | ${10_000} | ${1}
  `(
    "marks every $stepMs ms when $visibleDurationMs ms are visible on $areaWidthPx pixels",
    ({ visibleDurationMs, areaWidthPx, stepMs, fractionDigits }) => {
      // When
      const refinementTicks = getRefinementTicks(
        { middleLineMediaMs: 60_000, visibleDurationMs, durationMs: null },
        areaWidthPx,
      );

      // Then: the moment itself is marked in the middle
      expect(refinementTicks.fractionDigits).toBe(fractionDigits);
      const [firstTick, secondTick] = refinementTicks.ticks;
      expect(secondTick!.atMediaMs - firstTick!.atMediaMs).toBe(stepMs);
      expect(refinementTicks.ticks.find((tick) => tick.atMediaMs === 60_000)!.areaFraction).toBe(0.5);
    },
  );

  it("marks no time outside the file, and leaves out a time that the edge would cut off", () => {
    // When: a file of 700 ms, its point at 200 ms, half a second visible to each side
    const { ticks } = getRefinementTicks({ middleLineMediaMs: 200, visibleDurationMs: 1_000, durationMs: 700 }, 900);

    // Then
    expect(ticks.map((tick) => tick.atMediaMs)).toEqual([0, 100, 200, 300, 400, 500, 600, 700]);
    expect(ticks.filter((tick) => !tick.hasLabel).map((tick) => tick.atMediaMs)).toEqual([700]);
  });

  it.each`
    middleLineMediaMs | durationMs | emptyBeforeStartViewFraction | emptyAfterEndViewFraction
    ${0}              | ${60_000}  | ${0.5}                       | ${0}
    ${300}            | ${60_000}  | ${0.2}                       | ${0}
    ${30_000}         | ${60_000}  | ${0}                         | ${0}
    ${60_000}         | ${60_000}  | ${0}                         | ${0.5}
    ${60_000}         | ${null}    | ${0}                         | ${0}
    ${100}            | ${200}     | ${0.4}                       | ${0.4}
  `(
    "shows $emptyBeforeStartViewFraction of a second before and $emptyAfterEndViewFraction after a file of $durationMs ms at $middleLineMediaMs ms",
    ({ middleLineMediaMs, durationMs, emptyBeforeStartViewFraction, emptyAfterEndViewFraction }) => {
      const outside = getEmptyViewFractions(middleLineMediaMs, VISIBLE_DURATIONS_MS.oneSecond, durationMs);
      expect(outside.emptyBeforeStartViewFraction).toBeCloseTo(emptyBeforeStartViewFraction);
      expect(outside.emptyAfterEndViewFraction).toBeCloseTo(emptyAfterEndViewFraction);
    },
  );

  it.each`
    durationMs  | locale  | digits
    ${167_300}  | ${"de"} | ${"2:47,3"}
    ${167_300}  | ${"en"} | ${"2:47.3"}
    ${-167_040} | ${"de"} | ${"2:47,0"}
    ${59_960}   | ${"de"} | ${"1:00,0"}
  `("writes $durationMs ms to the tenth of a second in $locale: $digits", ({ durationMs, locale, digits }) => {
    expect(formatDurationDigits(durationMs, { fractionDigits: 1, locale: locale })).toBe(digits);
  });

  it("announces the step “Anker geändert” with a message that can undo it", () => {
    expect(showsUndoMessage("Anker geändert: A-01 = V-01")).toBe(true);
  });
});

function createAnchor(more: Partial<AnchorView>): AnchorView {
  return { ...ANCHOR, ...more };
}

/** The shape of a few peaks on a grid of a column per second from the start of the file. */
function getShape(
  tiles: Peaks[],
  scale: "log" | "linear",
  reachableMediaRange = { fromMediaMs: 0, toMediaMs: 10_000 },
) {
  return getWaveformShape(tiles, { originMediaMs: 0, columnDurationMs: 1_000 }, reachableMediaRange, scale);
}

/**
 * The shape of a sound around the point 60 s, on an area of 1417 device pixels, from peaks as the main process makes
 * them of its samples.
 */
function getShapeOfSound(getSample: (mediaMs: number) => number, visibleDurationMs: number) {
  const middleLineMediaMs = 60_000;
  const visibleColumnCount = 1417;
  const samplesPerMs = 48;
  const originMediaMs = middleLineMediaMs - visibleDurationMs / 2;
  const columnDurationMs = visibleDurationMs / visibleColumnCount;
  const peakCount = getTilePeakCount(visibleColumnCount);
  const tiles = getWaveformTileRanges(middleLineMediaMs, visibleDurationMs, null).map(({ fromMediaMs, toMediaMs }) => {
    const levels = Array.from({ length: peakCount }, () => 0);
    const sampleCount = visibleDurationMs * samplesPerMs;
    for (let sampleIndex = 0; sampleIndex < sampleCount; sampleIndex++) {
      const peakIndex = Math.floor((sampleIndex * peakCount) / sampleCount);
      const sample = Math.abs(getSample(fromMediaMs + sampleIndex / samplesPerMs));
      levels[peakIndex] = Math.max(levels[peakIndex]!, sample);
    }
    return createPeaks(fromMediaMs, levels, (toMediaMs - fromMediaMs) / peakCount);
  });
  const { firstColumn, columnLevels } = getWaveformShape(
    tiles,
    { originMediaMs, columnDurationMs },
    getReachableMediaRange(middleLineMediaMs, visibleDurationMs),
    "log",
  );
  const levelAt = (mediaMs: number) =>
    columnLevels[Math.floor((mediaMs - originMediaMs) / columnDurationMs) - firstColumn];
  return { levelAt, columnDurationMs, columnLevels };
}

function createPeaks(fromMediaMs: number, levels: number[], bucketMs: number): Peaks {
  return {
    fromMediaMs,
    toMediaMs: fromMediaMs + levels.length * bucketMs,
    bucketMs,
    max: Float32Array.from(levels),
    min: Float32Array.from(levels, (level) => -level),
    rms: Float32Array.from(levels),
  };
}
