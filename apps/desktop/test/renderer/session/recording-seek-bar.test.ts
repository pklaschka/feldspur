/**
 * The times above the seek bar of a recording in the lightbox of a video
 * (`apps/desktop/src/renderer/session/model/recordingSeekBarTicks.ts`), and its transcript lines
 * (`recordingSeekBarTranscriptLines.ts`).
 */
import { toMilliseconds } from "@feldspur/core/time";
import { getTranscriptLinesOfRecording } from "../../../src/renderer/model/transcriptLines.ts";
import { describe, expect, it } from "vite-plus/test";
import { getSessionPlainDateTimeMs } from "../../../src/renderer/gallery/fixtures/material-fixture.ts";
import { getRecordingSeekBarTicks } from "../../../src/renderer/session/model/recordingSeekBarTicks.ts";
import {
  findTranscriptLineNear,
  formatTranscriptLineBeginning,
} from "../../../src/renderer/session/model/recordingSeekBarTranscriptLines.ts";

describe("the times above the seek bar of a recording", () => {
  it("are round times of day, two minutes apart for a quarter of an hour", () => {
    // Given: a recording from 10:33:12, 14:10 long
    const ticks = getRecordingSeekBarTicks(
      getSessionPlainDateTimeMs(10, 33, 12),
      toMilliseconds({ minutes: 14, seconds: 10 }),
    );
    // Then
    expect(ticks.map((tick) => tick.text)).toEqual(["10:34", "10:36", "10:38", "10:40", "10:42", "10:44", "10:46"]);
    expect(ticks[0]!.recordingFraction).toBeCloseTo(48 / 850);
  });

  it("name the seconds where they are less than a minute apart", () => {
    const ticks = getRecordingSeekBarTicks(getSessionPlainDateTimeMs(10, 0, 5), toMilliseconds({ seconds: 40 }));
    expect(ticks.map((tick) => tick.text)).toEqual(["10:00:10", "10:00:20", "10:00:30", "10:00:40"]);
  });

  it("are round points in the file for a recording without a place on the time axis", () => {
    const ticks = getRecordingSeekBarTicks(null, toMilliseconds({ minutes: 5 }));
    expect(ticks.map((tick) => tick.text)).toEqual(["1:00", "2:00", "3:00", "4:00"]);
    expect(ticks.map((tick) => tick.recordingFraction)).toEqual([0.2, 0.4, 0.6, 0.8]);
  });

  it.each`
    recordingDuration | maxTickCount
    ${{ seconds: 3 }} | ${0}
    ${{ hours: 3 }}   | ${8}
    ${{ hours: 40 }}  | ${8}
  `("are never more than a handful, for $recordingDuration", ({ recordingDuration, maxTickCount }) => {
    const ticks = getRecordingSeekBarTicks(getSessionPlainDateTimeMs(10, 0, 1), toMilliseconds(recordingDuration));
    expect(ticks.length).toBeLessThanOrEqual(maxTickCount);
  });

  it("are none for a recording without a length", () => {
    expect(getRecordingSeekBarTicks(getSessionPlainDateTimeMs(10, 0), 0)).toEqual([]);
  });
});

describe("the transcript lines of the seek bar of a recording", () => {
  const createTranscriptLine = (sourceId: string, atMediaMs: number, speaker = "IV", text = "Ja.") => ({
    id: `${sourceId}-${atMediaMs}`,
    sourceId,
    atMediaMs,
    plainDateTimeMs: null,
    speaker,
    text,
    isUnreadImport: false,
  });

  it("are those of the recording, in the order of their points", () => {
    const transcriptLines = [
      createTranscriptLine("v2", 9000),
      createTranscriptLine("a1", 1000),
      createTranscriptLine("v2", 2000),
    ];
    expect(getTranscriptLinesOfRecording(transcriptLines, "v2").map((line) => line.atMediaMs)).toEqual([2000, 9000]);
  });

  it("finds the line whose stroke is nearest to a point, within reach only", () => {
    const transcriptLines = [createTranscriptLine("v2", 2000), createTranscriptLine("v2", 2600)];
    expect(findTranscriptLineNear(transcriptLines, 2400, 500)?.atMediaMs).toBe(2600);
    expect(findTranscriptLineNear(transcriptLines, 2100, 500)?.atMediaMs).toBe(2000);
    expect(findTranscriptLineNear(transcriptLines, 3200, 500)).toBeNull();
    expect(findTranscriptLineNear([], 0, 500)).toBeNull();
  });

  it("names the speaker and the first words of a line, cut after 60 characters", () => {
    expect(formatTranscriptLineBeginning({ speaker: "B2", text: "Drei Meter.\nWegen der  Zufahrt." })).toBe(
      "B2: Drei Meter. Wegen der Zufahrt.",
    );
    expect(formatTranscriptLineBeginning({ speaker: "", text: "Ohne Kürzel" })).toBe("Ohne Kürzel");
    const longLineStart = formatTranscriptLineBeginning({ speaker: "IV", text: "Wort ".repeat(30) });
    expect(longLineStart).toBe(`IV: ${"Wort ".repeat(12).trimEnd()}…`);
  });
});
