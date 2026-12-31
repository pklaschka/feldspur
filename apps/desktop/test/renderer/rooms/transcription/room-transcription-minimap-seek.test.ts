/**
 * Where a time asked for on the minimap of the room “Transkription” leads
 * (`apps/desktop/src/renderer/rooms/transcription/minimap/minimapSeek.ts`).
 */
import { describe, expect, it } from "vite-plus/test";
import { getSessionPlainDateTimeMs } from "../../../../src/renderer/gallery/fixtures/material-fixture.ts";
import { TRANSCRIPTION_VIEW } from "../../../../src/renderer/gallery/transcription/transcription-fixture.ts";
import {
  findNextRecordingPoint,
  findRecordingPointAtPlainDateTimeMs,
} from "../../../../src/renderer/rooms/transcription/minimap/minimapSeek.ts";

describe("a time asked for on the minimap of the room “Transkription”", () => {
  const findSource = (id: string) => TRANSCRIPTION_VIEW.sources.find((source) => source.id === id)!;
  const AT_10_40 = getSessionPlainDateTimeMs(10, 40);

  it("stays in the open recording if it runs at that time", () => {
    const recordingPoint = findRecordingPointAtPlainDateTimeMs(TRANSCRIPTION_VIEW, AT_10_40, findSource("v2"));
    expect(recordingPoint).toMatchObject({ source: { id: "v2" }, atMediaMs: 6 * 60_000 + 48_000 });
  });

  it("prefers a recording of the same device, otherwise the one with the most lines", () => {
    // Given V-01 open (the tripod camera, over at 10:21); at 10:40 the tripod's V-02 and the recorder's A-01 run
    expect(findRecordingPointAtPlainDateTimeMs(TRANSCRIPTION_VIEW, AT_10_40, findSource("v1"))!.source.id).toBe("v2");
    // Given the phone's V-03 open, or nothing: A-01 has the most lines
    expect(findRecordingPointAtPlainDateTimeMs(TRANSCRIPTION_VIEW, AT_10_40, findSource("v3"))!.source.id).toBe("a1");
    expect(findRecordingPointAtPlainDateTimeMs(TRANSCRIPTION_VIEW, AT_10_40, null)!.source.id).toBe("a1");
  });

  it("leads to the end of a recording at the moment it ends, unless another one runs", () => {
    // Given A-02, the last recording of the session, and V-01, during which A-01 goes on
    const lastRecording = findSource("a2");
    const lastEnd = lastRecording.endPlainDateTimeMs!;
    expect(findRecordingPointAtPlainDateTimeMs(TRANSCRIPTION_VIEW, lastEnd, null)).toMatchObject({
      source: { id: "a2" },
      atMediaMs: lastEnd - lastRecording.startPlainDateTimeMs!,
    });
    const endOfFirstVideo = findSource("v1").endPlainDateTimeMs!;
    expect(findRecordingPointAtPlainDateTimeMs(TRANSCRIPTION_VIEW, endOfFirstVideo, null)!.source.id).toBe("a1");
  });

  it("leads nowhere when no recording runs", () => {
    expect(
      findRecordingPointAtPlainDateTimeMs(TRANSCRIPTION_VIEW, getSessionPlainDateTimeMs(12, 50), findSource("v2")),
    ).toBeNull();
  });

  describe("a key that stepped into a stretch without a recording (12:31 to 13:05)", () => {
    const IN_THE_GAP = getSessionPlainDateTimeMs(12, 50);

    it("goes on to the start of the next recording when it stepped later", () => {
      expect(findNextRecordingPoint(TRANSCRIPTION_VIEW, IN_THE_GAP, "later")).toMatchObject({
        source: { id: "a2" },
        atMediaMs: 0,
      });
    });

    it("goes back to a minute before the end of the recording before when it stepped earlier", () => {
      // A-01 runs until 12:31 and is 2 h 29 min long.
      expect(findNextRecordingPoint(TRANSCRIPTION_VIEW, IN_THE_GAP, "earlier")).toMatchObject({
        source: { id: "a1" },
        atMediaMs: 148 * 60_000,
      });
    });

    it("leads nowhere when no recording lies that way", () => {
      expect(findNextRecordingPoint(TRANSCRIPTION_VIEW, getSessionPlainDateTimeMs(13, 50), "later")).toBeNull();
      expect(findNextRecordingPoint(TRANSCRIPTION_VIEW, getSessionPlainDateTimeMs(9, 0), "earlier")).toBeNull();
    });

    it("lands at the start of a recording shorter than a minute when it stepped earlier", () => {
      const shortRecording = {
        ...findSource("a2"),
        id: "short",
        endPlainDateTimeMs: getSessionPlainDateTimeMs(13, 5) + 20_000,
      };
      const sessionView = { sources: [shortRecording] };
      expect(findNextRecordingPoint(sessionView, getSessionPlainDateTimeMs(13, 30), "earlier")).toMatchObject({
        source: { id: "short" },
        atMediaMs: 0,
      });
    });
  });
});
