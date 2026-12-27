// @vitest-environment happy-dom
/**
 * Room “Zeitachse”, the reckoning of fine alignment (`apps/desktop/src/renderer/rooms/timeline/anchorRefinement.ts`):
 * which waveform stands still, what the waveforms show, and what a move comes to. The flow in the task panel is tested in
 * `room-timeline-refinement.test.tsx`.
 */
import { describe, expect, it } from "vite-plus/test";
import type { Peaks } from "@feldspur/core/waveform";
import type { AnchorView } from "../src/shared/api.ts";
import { SESSION_VIEW } from "../src/renderer/gallery/fixtures.ts";
import { formatDurationDigits } from "../src/renderer/i18n/index.ts";
import {
  findAnchorRefinement,
  getPictureMediaRange,
  getRefinedAnchorOffsetMs,
  getRefinementStereoPair,
  getStretchesOutsideRecording,
  getWaveformPictureSize,
  VISIBLE_DURATIONS_MS,
  isRefinedPointInFile,
  toRefinedAnchorInput,
} from "../src/renderer/rooms/timeline/anchorRefinement.ts";
import { fillNarrowDips, getWaveformShape } from "../src/renderer/rooms/timeline/waveformShape.ts";
import { showsUndoMessage } from "../src/renderer/shell/history.ts";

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

  it("hands on the same two files in the same order, the device's point moved, exact to 20 ms", () => {
    // When
    const anchorInput = toRefinedAnchorInput(INNER_REFINEMENT, 347);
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
    expect(toRefinedAnchorInput(turnedRound, -347)).toMatchObject({
      aSourceId: ANCHOR.b.sourceId,
      aAtMediaPosition: "59.653",
      bSourceId: ANCHOR.a.sourceId,
      bAtMediaPosition: "370.000",
    });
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
    // Only 300 ms of the device's file lie before the moment.
    expect(atFileStart.left.startMediaMs).toBe(369_700);
    expect(atFileStart.right.startMediaMs).toBe(0);
  });
});

describe("the picture of a waveform", () => {
  it("draws five views around a centre that jumps in steps of one view", () => {
    expect(getPictureMediaRange(60_000, 5_000)).toEqual({ startMediaMs: 47_500, pictureDurationMs: 25_000 });
    // Moved by less than half a view: the same picture.
    expect(getPictureMediaRange(62_400, 5_000)).toEqual({ startMediaMs: 47_500, pictureDurationMs: 25_000 });
    expect(getPictureMediaRange(62_600, 5_000)).toEqual({ startMediaMs: 52_500, pictureDurationMs: 25_000 });
    // Near the start of a file the picture reaches before it.
    expect(getPictureMediaRange(300, 1_000).startMediaMs).toBe(-2_500);
  });

  it.each`
    areaSize                            | columnCount | heightPx | reason
    ${{ widthPx: 1736, heightPx: 332 }} | ${8960}     | ${332}   | ${"a column per device pixel, rounded up to the next 256, times five"}
    ${{ widthPx: 1792, heightPx: 332 }} | ${8960}     | ${332}   | ${"the same picture after a small resize"}
    ${{ widthPx: 5120, heightPx: 400 }} | ${16384}    | ${400}   | ${"never more columns than peaks can be asked for"}
    ${{ widthPx: 0, heightPx: 0 }}      | ${3000}     | ${160}   | ${"a default while the area is not laid out"}
    ${null}                             | ${3000}     | ${160}   | ${"a default while the area is not measured"}
  `("is $columnCount by $heightPx pixels for an area of $areaSize: $reason", ({ areaSize, columnCount, heightPx }) => {
    expect(getWaveformPictureSize(areaSize)).toEqual({ columnCount, heightPx });
  });

  it("offers a fifth of a second as the closest view", () => {
    expect(Object.values(VISIBLE_DURATIONS_MS)).toEqual([200, 1_000, 5_000, 30_000]);
    // One view around the point, two more to each side.
    expect(getPictureMediaRange(60_000, VISIBLE_DURATIONS_MS.fifthOfASecond)).toEqual({
      startMediaMs: 59_500,
      pictureDurationMs: 1_000,
    });
  });

  it("puts each peak in its column, the loudest at full height, and leaves empty what the peaks do not cover", () => {
    // Given: peaks from 1 s on, the picture from 0 s on
    const peaks = createPeaks(1_000, [0.25, 0.5], 1_000);

    // When
    const columns = getWaveformShape(peaks, { startMediaMs: 0, pictureDurationMs: 4_000 }, 4, "linear");

    // Then
    expect([...columns]).toEqual([0, 0.5, 1, 0]);
  });

  it("shows quiet speech next to a loud clap taller on the logarithmic scale than on the linear one", () => {
    // Given: speech at a hundredth of the loudness of a clap
    const peaks = createPeaks(0, [0.01, 1], 1_000);
    const pictureMediaRange = { startMediaMs: 0, pictureDurationMs: 2_000 };

    // When
    const [linearSpeechHeight, linearClapHeight] = getWaveformShape(peaks, pictureMediaRange, 2, "linear");
    const [logSpeechHeight, logClapHeight] = getWaveformShape(peaks, pictureMediaRange, 2, "log");

    // Then: linear, the speech nearly vanishes; logarithmic (−40 dB of −50), a fifth of the clap
    expect(linearClapHeight).toBe(1);
    expect(logClapHeight).toBe(1);
    expect(linearSpeechHeight).toBeCloseTo(0.01);
    expect(logSpeechHeight).toBeCloseTo(0.2);
  });

  it("stays empty while the peaks load, and for silence", () => {
    const pictureMediaRange = { startMediaMs: 0, pictureDurationMs: 4_000 };
    expect([...getWaveformShape(null, pictureMediaRange, 2, "log")]).toEqual([0, 0]);
    expect([...getWaveformShape(createPeaks(0, [0, 0], 2_000), pictureMediaRange, 2, "log")]).toEqual([0, 0]);
  });

  it("raises a quiet recording to the full height by itself, but leaves near silence low", () => {
    // Given: a loud camera, a recorder that took the same sound at a twentieth, and one that hears only its own hiss
    const pictureMediaRange = { startMediaMs: 0, pictureDurationMs: 2_000 };
    const loudPeaks = createPeaks(0, [0.1, 1], 1_000);
    const quietPeaks = createPeaks(0, [0.005, 0.05], 1_000);
    const hissPeaks = createPeaks(0, [0.0002, 0.0003], 1_000);

    // When
    const getShape = (peaks: Peaks) => getWaveformShape(peaks, pictureMediaRange, 2, "log");

    // Then: the same sound has the same shape, however loud it was recorded
    expect(getShape(quietPeaks)[0]).toBeCloseTo(getShape(loudPeaks)[0]!);
    expect(getShape(quietPeaks)[1]).toBeCloseTo(1);
    expect(getShape(hissPeaks)[1]).toBeLessThan(0.25);
  });

  it("is not pressed down by a bang that cannot come into view", () => {
    // Given: five views, a bang in the first, quiet speech in the others
    const peaks = createPeaks(0, [1, 0.05, 0.05, 0.05, 0.05], 1_000);

    // When
    const [bangHeight, , speechHeight] = getWaveformShape(
      peaks,
      { startMediaMs: 0, pictureDurationMs: 5_000 },
      5,
      "linear",
    );

    // Then
    expect(speechHeight).toBe(1);
    expect(bangHeight).toBe(1);
  });

  it("fills the dips between two swings and leaves the edges and the wide gaps where they are", () => {
    const shape = Float32Array.from([0, 0, 1, 0, 1, 0, 0, 0, 0, 1, 0, 0]);
    expect([...fillNarrowDips(shape, 3)]).toEqual([0, 0, 1, 1, 1, 0, 0, 0, 0, 1, 0, 0]);
    expect([...fillNarrowDips(shape, 1)]).toEqual([...shape]);
  });

  it.each`
    pointMediaMs | durationMs | beforeStartAreaFraction | afterEndAreaFraction
    ${0}         | ${60_000}  | ${0.5}                  | ${0}
    ${300}       | ${60_000}  | ${0.2}                  | ${0}
    ${30_000}    | ${60_000}  | ${0}                    | ${0}
    ${60_000}    | ${60_000}  | ${0}                    | ${0.5}
    ${60_000}    | ${null}    | ${0}                    | ${0}
    ${100}       | ${200}     | ${0.4}                  | ${0.4}
  `(
    "shows $beforeStartAreaFraction of a second before and $afterEndAreaFraction after a file of $durationMs ms at $pointMediaMs ms",
    ({ pointMediaMs, durationMs, beforeStartAreaFraction, afterEndAreaFraction }) => {
      const outside = getStretchesOutsideRecording(pointMediaMs, VISIBLE_DURATIONS_MS.oneSecond, durationMs);
      expect(outside.beforeStartAreaFraction).toBeCloseTo(beforeStartAreaFraction);
      expect(outside.afterEndAreaFraction).toBeCloseTo(afterEndAreaFraction);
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
