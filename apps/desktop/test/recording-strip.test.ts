/**
 * The times above the strip of a recording in the large view of a video
 * (`apps/desktop/src/renderer/session/video/recordingStripTicks.ts`).
 */
import { toMilliseconds } from "@feldspur/core/time";
import { describe, expect, it } from "vite-plus/test";
import { getSessionPlainDateTimeMs } from "../src/renderer/gallery/material-fixture.ts";
import { getRecordingStripTicks } from "../src/renderer/session/video/recordingStripTicks.ts";

describe("the times above the strip of a recording", () => {
  it("are round times of day, two minutes apart for a quarter of an hour", () => {
    // Given: a recording from 10:33:12, 14:10 long
    const ticks = getRecordingStripTicks(
      getSessionPlainDateTimeMs(10, 33, 12),
      toMilliseconds({ minutes: 14, seconds: 10 }),
    );
    // Then
    expect(ticks.map((tick) => tick.text)).toEqual(["10:34", "10:36", "10:38", "10:40", "10:42", "10:44", "10:46"]);
    expect(ticks[0]!.recordingFraction).toBeCloseTo(48 / 850);
  });

  it("name the seconds where they are less than a minute apart", () => {
    const ticks = getRecordingStripTicks(getSessionPlainDateTimeMs(10, 0, 5), toMilliseconds({ seconds: 40 }));
    expect(ticks.map((tick) => tick.text)).toEqual(["10:00:10", "10:00:20", "10:00:30", "10:00:40"]);
  });

  it("are round points in the file for a recording without a place on the time axis", () => {
    const ticks = getRecordingStripTicks(null, toMilliseconds({ minutes: 5 }));
    expect(ticks.map((tick) => tick.text)).toEqual(["1:00", "2:00", "3:00", "4:00"]);
    expect(ticks.map((tick) => tick.recordingFraction)).toEqual([0.2, 0.4, 0.6, 0.8]);
  });

  it.each`
    recordingDuration | maxTickCount
    ${{ seconds: 3 }} | ${0}
    ${{ hours: 3 }}   | ${8}
    ${{ hours: 40 }}  | ${8}
  `("are never more than a handful, for $recordingDuration", ({ recordingDuration, maxTickCount }) => {
    const ticks = getRecordingStripTicks(getSessionPlainDateTimeMs(10, 0, 1), toMilliseconds(recordingDuration));
    expect(ticks.length).toBeLessThanOrEqual(maxTickCount);
  });

  it("are none for a recording without a length", () => {
    expect(getRecordingStripTicks(getSessionPlainDateTimeMs(10, 0), 0)).toEqual([]);
  });
});
