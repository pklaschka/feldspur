/**
 * Time resolution (`packages/core/src/resolve.ts`) at the made-up test market from `packages/core/test/scenario.ts`:
 * the normal case, special cases (anchors, manual entries, announced times …), follow-up recordings and pages from
 * several images.
 * Contradictions between pieces of time evidence are in `conflicts.test.ts`, context in `context.test.ts`.
 */
import { describe, expect, it } from "vite-plus/test";
import type { TimeEvidence } from "../src/model.ts";
import {
  combineUncertainty,
  differsByWholeDaysOnly,
  findDeviceClockEvidence,
  getClockOffsetMs,
  getDeviceClockStartPlainDateTimeMs,
  resolveTimeline,
} from "../src/resolve.ts";
import { addDays, toMilliseconds, toPlainTimeString } from "../src/time.ts";
import { CONTEXT_DEFAULTS, getPlainDateTimeMsAt, createTestMarket } from "./scenario.ts";

describe("Time resolution on the test market", () => {
  // Given: the made-up market day from scenario.ts (recorder as reference, camera with sharp sound, two phones)
  const input = createTestMarket();
  const timeline = resolveTimeline(input);
  const getPlacement = (id: string) => timeline.placements.get(id)!;

  it("reference clock: recorder from metadata, certain", () => {
    expect(toOptionalPlainTimeString(getPlacement("ZOOM0004.m4a").startPlainDateTimeMs)).toBe("10:15:00");
    expect(toOptionalPlainTimeString(getPlacement("ZOOM0004.m4a").endPlainDateTimeMs)).toBe("10:41:30");
    expect(getPlacement("ZOOM0004.m4a").status).toBe("ok");
  });

  it("camera: offset +2:47 from the sharp sound, applies to both clips", () => {
    const cam = timeline.deviceClocks.get("camA")!;
    expect(cam.offsetMs).toBe(167_000);
    expect(cam.basis).toBe("anchor");
    expect(toOptionalPlainTimeString(getPlacement("C0012.MP4").startPlainDateTimeMs)).toBe("10:16:00");
    expect(toOptionalPlainTimeString(getPlacement("C0013.MP4").startPlainDateTimeMs)).toBe("10:40:10");
    expect(getPlacement("C0013.MP4").deviceCorrectionMs).toBe(-167_000);
    expect(getPlacement("C0012.MP4").status).toBe("ok");
    expect(getPlacement("C0013.MP4").status).toBe("ok");
  });

  it("Handy A: manuell bekannte Abweichung −0:04", () => {
    expect(toOptionalPlainTimeString(getPlacement("IMG_0231.jpg").startPlainDateTimeMs)).toBe("10:12:30");
    expect(toOptionalPlainTimeString(getPlacement("IMG_0232.jpg").startPlainDateTimeMs)).toBe("10:16:45");
    expect(getPlacement("IMG_0231.jpg").status).toBe("ok");
  });

  it("phone B: file name only, clock unknown → check", () => {
    expect(toOptionalPlainTimeString(getPlacement("IMG_20260914_104050.jpg").startPlainDateTimeMs)).toBe("10:40:50");
    expect(getPlacement("IMG_20260914_104050.jpg").status).toBe("check");
    expect(getPlacement("IMG_20260914_104050.jpg").notes).toContain("Uhr weicht ab?");
  });

  it("diary: lookback reaches back before the noted-at time", () => {
    expect(toOptionalPlainTimeString(timeline.diaryEntryPlacements.get("d1")!.startPlainDateTimeMs)).toBe("10:05:00");
    expect(toOptionalPlainTimeString(timeline.diaryEntryPlacements.get("d2")!.startPlainDateTimeMs)).toBe("10:17:00");
    expect(toOptionalPlainTimeString(getPlacement("Tagebuch_S01.jpg").startPlainDateTimeMs)).toBe("10:12:00");
    expect(toOptionalPlainTimeString(getPlacement("Tagebuch_S01.jpg").endPlainDateTimeMs)).toBe("10:12:00");
  });

  it("there are no contradictions at the test market", () => {
    expect(timeline.anchorConflicts).toEqual([]);
    for (const pl of timeline.placements.values()) expect(pl.conflicts).toEqual([]);
  });
});

describe("time resolution: special cases", () => {
  it("a source without its own time inherits the position via an anchor", () => {
    // Given: a borrowed device without its own time, connected to the second camera clip by a sharp sound
    const input = createTestMarket();
    input.sources.push({ ...input.sources[1]!, id: "LEIH.MP4", label: "V-03", deviceId: "leih" });
    input.anchors.push({
      id: "sharp-sound-2",
      sessionId: "s1",
      kind: "sharp-sound",
      a: { sourceId: "C0013.MP4", atMediaMs: 20_000 }, // 10:40:30
      b: { sourceId: "LEIH.MP4", atMediaMs: 5_000 },
      uncertaintyMs: 50,
      note: "",
      enabled: true,
      proposed: false,
      confidence: null,
      matchingSharpSoundCount: null,
    });
    // When: Feldspur computes the timeline
    const timeline = resolveTimeline(input);
    const pl = timeline.placements.get("LEIH.MP4")!;
    // Then: it is placed 5 s before the sharp sound via the anchor
    expect(toPlainTimeString(pl.startPlainDateTimeMs)).toBe("10:40:25");
    expect(pl.basis.kind).toBe("anchor");
    expect(pl.basis.detail).toBe("Tonspur-Vergleich mit V-02");
    expect(pl.status).toBe("ok");
  });

  it("without evidence a source stays unplaced", () => {
    // Given: the same borrowed device, but without an anchor
    const input = createTestMarket();
    input.sources.push({ ...input.sources[1]!, id: "LEIH.MP4", label: "V-03", deviceId: "leih" });
    // Then: it gets no place on the timeline
    expect(resolveTimeline(input).placements.has("LEIH.MP4")).toBe(false);
  });

  it("manual placement wins, contradiction is reported", () => {
    // Given: a photo with metadata 10:12:30 gets 10:20 by hand
    const input = createTestMarket();
    input.evidence.push({
      id: "man",
      sourceId: "IMG_0231.jpg",
      evidenceKind: "manual",
      clock: "reference",
      atMediaMs: 0,
      plainDateTimeMs: getPlainDateTimeMsAt(10, 20),
      isDateUnknown: false,
      epochMs: null,
      uncertaintyMs: 60_000,
      detail: "von Hand",
      raw: "",
      enabled: true,
    });
    // When: Feldspur computes the timeline
    const pl = resolveTimeline(input).placements.get("IMG_0231.jpg")!;
    // Then: the manual entry applies, and the difference to the metadata is reported
    expect(toPlainTimeString(pl.startPlainDateTimeMs)).toBe("10:20:00");
    expect(pl.status).toBe("check");
    expect(pl.conflicts).toHaveLength(1);
    expect(pl.conflicts[0]!.differenceMs).toBe(getPlainDateTimeMsAt(10, 12, 30) - getPlainDateTimeMsAt(10, 20));
  });

  it("an announced time of day in one clip syncs the whole camera", () => {
    // Given: no sharp sound, but an announced time of day in the second camera clip
    const input = createTestMarket();
    input.anchors = [];
    // In the second clip someone says “ten forty and forty seconds” at 0:30.
    input.evidence.push({
      id: "ansage",
      sourceId: "C0013.MP4",
      evidenceKind: "spoken",
      clock: "reference",
      atMediaMs: 30_000,
      plainDateTimeMs: getPlainDateTimeMsAt(10, 40, 40),
      isDateUnknown: false,
      epochMs: null,
      uncertaintyMs: 2_000,
      detail: "angesagt",
      raw: "",
      enabled: true,
    });
    // When: Feldspur computes the timeline
    const timeline = resolveTimeline(input);
    // Then: the offset applies to the whole camera, also to the first clip
    const cam = timeline.deviceClocks.get("camA")!;
    expect(cam.basis).toBe("spoken");
    expect(cam.offsetMs).toBe(167_000);
    // The first clip has no announcement, but is placed correctly via the synced clock.
    expect(toPlainTimeString(timeline.placements.get("C0012.MP4")!.startPlainDateTimeMs)).toBe("10:16:00");
    expect(timeline.placements.get("C0012.MP4")!.status).toBe("check"); // ± 2,2 s
  });

  it("an anchor beats an announcement of the same camera exact to the minute (#117)", () => {
    // Given: a sharp sound and an announcement rounded to the minute in the same camera
    const input = createTestMarket();
    // Announced “ten forty” at 0:30, rounded to the minute: 20 s off from the sharp sound.
    input.evidence.push({
      id: "ansage",
      sourceId: "C0013.MP4",
      evidenceKind: "spoken",
      clock: "reference",
      atMediaMs: 30_000,
      plainDateTimeMs: getPlainDateTimeMsAt(10, 40, 20),
      isDateUnknown: false,
      epochMs: null,
      uncertaintyMs: 60_000,
      detail: "angesagt",
      raw: "",
      enabled: true,
    });
    // When: Feldspur computes the timeline
    const timeline = resolveTimeline(input);
    // Then: the more precise anchor applies, without contradiction
    const cam = timeline.deviceClocks.get("camA")!;
    expect(cam.basis).toBe("anchor");
    expect(cam.offsetMs).toBe(167_000);
    expect(toPlainTimeString(timeline.placements.get("C0012.MP4")!.startPlainDateTimeMs)).toBe("10:16:00");
    expect(toPlainTimeString(timeline.placements.get("C0013.MP4")!.startPlainDateTimeMs)).toBe("10:40:10");
    expect(timeline.anchorConflicts).toEqual([]);
  });

  it("an anchor still applies if the anchored clip itself is confirmed (#117)", () => {
    // Given: a sharp sound, an announcement exact to the minute and “Lage passt” (position fits) on the anchored clip
    const input = createTestMarket();
    input.evidence.push(
      {
        id: "ansage",
        sourceId: "C0013.MP4",
        evidenceKind: "spoken",
        clock: "reference",
        atMediaMs: 30_000,
        plainDateTimeMs: getPlainDateTimeMsAt(10, 40, 20),
        isDateUnknown: false,
        epochMs: null,
        uncertaintyMs: 60_000,
        detail: "angesagt",
        raw: "",
        enabled: true,
      },
      // “Lage passt” (position fits) on the anchored clip: follows the metadata, so it still depends on the camera
      // clock.
      {
        id: "chk",
        sourceId: "C0012.MP4",
        evidenceKind: "checked",
        clock: "reference",
        atMediaMs: 0,
        plainDateTimeMs: getPlainDateTimeMsAt(10, 16),
        isDateUnknown: false,
        epochMs: null,
        uncertaintyMs: 1_000,
        detail: "Geprüft: Lage passt",
        raw: "",
        enabled: true,
        decision: {
          at: "2026-11-19T16:00:00.000Z",
          placementBasisId: "ev:C0012.MP4:metadata",
          placementBasisKind: "metadata",
          reason: "",
          seen: [{ id: "ev:C0012.MP4:metadata", evidenceKind: "metadata", differenceMs: 0 }],
        },
      },
    );
    // When: Feldspur computes the timeline
    const timeline = resolveTimeline(input);
    // Then: the camera stays at the anchor, the confirmed clip keeps its position
    expect(timeline.deviceClocks.get("camA")!.basis).toBe("anchor");
    expect(toPlainTimeString(timeline.placements.get("C0012.MP4")!.startPlainDateTimeMs)).toBe("10:16:00");
    expect(timeline.placements.get("C0012.MP4")!.basis.kind).toBe("checked");
    expect(toPlainTimeString(timeline.placements.get("C0013.MP4")!.startPlainDateTimeMs)).toBe("10:40:10");
  });

  it("an anchor beats an offset entered by hand for the same camera", () => {
    // Given: the camera offset is estimated by hand at +2:45, the sharp sound measures +2:47
    const input = createTestMarket();
    const cam = input.devices.find((device) => device.id === "camA")!;
    Object.assign(cam, { clockOffsetMs: 165_000, clockOffsetUncertaintyMs: 1_000, offsetBasis: "manual" });
    // When: Feldspur computes the timeline
    const timeline = resolveTimeline(input);
    // Then: the anchor applies to the whole camera, without contradiction
    expect(timeline.deviceClocks.get("camA")!.basis).toBe("anchor");
    expect(timeline.deviceClocks.get("camA")!.offsetMs).toBe(167_000);
    expect(toPlainTimeString(timeline.placements.get("C0013.MP4")!.startPlainDateTimeMs)).toBe("10:40:10");
    expect(timeline.anchorConflicts).toEqual([]);
  });

  it("an anchor beats the manual entry even if the anchored clip is placed via an announcement", () => {
    // Given: offset by hand +2:45, an announcement exact to the second in the anchored clip (as on 08.09.)
    const input = createTestMarket();
    const cam = input.devices.find((device) => device.id === "camA")!;
    Object.assign(cam, { clockOffsetMs: 165_000, clockOffsetUncertaintyMs: 1_000, offsetBasis: "manual" });
    input.evidence.push({
      id: "ansage",
      sourceId: "C0012.MP4",
      evidenceKind: "spoken",
      clock: "reference",
      atMediaMs: 10_000,
      plainDateTimeMs: getPlainDateTimeMsAt(10, 16, 10),
      isDateUnknown: false,
      epochMs: null,
      uncertaintyMs: 1_000,
      detail: "angesagt",
      raw: "",
      enabled: true,
    });
    // When: Feldspur computes the timeline
    const timeline = resolveTimeline(input);
    // Then: the anchor sets the camera clock, and the second clip follows it
    expect(timeline.deviceClocks.get("camA")!.basis).toBe("anchor");
    expect(timeline.deviceClocks.get("camA")!.offsetMs).toBe(167_000);
    expect(toPlainTimeString(timeline.placements.get("C0013.MP4")!.startPlainDateTimeMs)).toBe("10:40:10");
  });

  /** Camera estimated by hand 28 s off, plus an anchor from the first clip to a photo from phone B (#228). */
  const createPhotoOnCamera = (
    options: { swap?: boolean; photoFirst?: boolean; sharpSound?: boolean; withoutTime?: boolean } = {},
  ) => {
    const input = createTestMarket();
    // Without its own time: the photo carries neither metadata nor a time in the file name; only the anchor places it.
    if (options.withoutTime)
      input.evidence = input.evidence.filter((evidence) => evidence.sourceId !== "IMG_20260914_104050.jpg");
    const cam = input.devices.find((device) => device.id === "camA")!;
    Object.assign(cam, { clockOffsetMs: 195_000, clockOffsetUncertaintyMs: 1_000, offsetBasis: "manual" });
    const clip = { sourceId: "C0012.MP4", atMediaMs: 5_000 };
    const photo = { sourceId: "IMG_20260914_104050.jpg", atMediaMs: 0 };
    const anchor = {
      ...input.anchors[0]!,
      id: "foto",
      kind: "manual" as const,
      a: options.swap ? photo : clip,
      b: options.swap ? clip : photo,
    };
    if (options.sharpSound === false) input.anchors[0]!.enabled = false;
    input.anchors = options.photoFirst ? [anchor, ...input.anchors] : [...input.anchors, anchor];
    return input;
  };

  it.each`
    order                                               | swap     | photoFirst | withoutTime
    ${"sharp sound first"}                              | ${false} | ${false}   | ${false}
    ${"photo anchor first"}                             | ${false} | ${true}    | ${false}
    ${"sides swapped"}                                  | ${true}  | ${true}    | ${false}
    ${"photo without its own time, sharp sound first"}  | ${false} | ${false}   | ${true}
    ${"photo without its own time, photo anchor first"} | ${false} | ${true}    | ${true}
  `(
    "an anchor chain via a camera estimated by hand pulls the photo along ($order, #228)",
    ({ swap, photoFirst, withoutTime }) => {
      // Given: camera by hand +3:15 (true +2:47), photo from phone B anchored to clip V-01 at 0:05
      const input = createPhotoOnCamera({ swap, photoFirst, withoutTime });
      // When: the sharp sound binds the camera to the reference
      const timeline = resolveTimeline(input);
      // Then: the photo moves with the camera, and no anchor contradicts
      expect(timeline.deviceClocks.get("camA")!.offsetMs).toBe(167_000);
      expect(toOptionalPlainTimeString(timeline.placements.get("IMG_20260914_104050.jpg")!.startPlainDateTimeMs)).toBe(
        "10:16:05",
      );
      expect(timeline.placements.get("IMG_20260914_104050.jpg")!.status).toBe("ok");
      expect(timeline.anchorConflicts).toEqual([]);
    },
  );

  it("an anchor to a photo without a synced clock does not measure the camera estimated by hand (#228)", () => {
    // Given: camera by hand +3:15, no sharp sound, only the anchor photo = V-01 at 0:05
    const input = createPhotoOnCamera({ sharpSound: false });
    // When: Feldspur computes the timeline
    const timeline = resolveTimeline(input);
    // Then: the camera stays at the manual entry, the photo follows it, the second clip is placed as without the anchor
    const without = resolveTimeline({ ...input, anchors: [] });
    expect(timeline.deviceClocks.get("camA")!.basis).toBe("manual");
    expect(timeline.deviceClocks.get("phoneB")!.basis).toBe("anchor");
    expect(toOptionalPlainTimeString(timeline.placements.get("IMG_20260914_104050.jpg")!.startPlainDateTimeMs)).toBe(
      "10:15:37",
    );
    expect(timeline.placements.get("C0013.MP4")).toEqual(without.placements.get("C0013.MP4"));
  });

  it("without the anchor the manual entry applies again", () => {
    // Given: offset by hand +2:45, the sharp sound is switched off
    const input = createTestMarket();
    const cam = input.devices.find((device) => device.id === "camA")!;
    Object.assign(cam, { clockOffsetMs: 165_000, clockOffsetUncertaintyMs: 1_000, offsetBasis: "manual" });
    input.anchors[0]!.enabled = false;
    // When: Feldspur computes the timeline
    const timeline = resolveTimeline(input);
    // Then: the entered offset counts
    expect(timeline.deviceClocks.get("camA")!.basis).toBe("manual");
    expect(toPlainTimeString(timeline.placements.get("C0013.MP4")!.startPlainDateTimeMs)).toBe("10:40:12");
  });

  it("switched-off evidence does not count", () => {
    // Given: a photo's only evidence is switched off
    const input = createTestMarket();
    input.evidence.find((evidence) => evidence.sourceId === "IMG_0231.jpg")!.enabled = false;
    // Then: the photo has no place on the timeline
    expect(resolveTimeline(input).placements.has("IMG_0231.jpg")).toBe(false);
  });

  it("device setting “Zeitstempel sind UTC” converts into local time", () => {
    // Given: phone B writes UTC, and the device has “Zeitstempel sind UTC” (timestamps are UTC) set
    const input = createTestMarket();
    const evidence = input.evidence.find((sourceEvidence) => sourceEvidence.sourceId === "IMG_20260914_104050.jpg")!;
    evidence.epochMs = Date.UTC(2026, 8, 14, 8, 40, 50);
    input.devices.find((device) => device.id === "phoneB")!.timestampsAreUTC = true;
    // When: Feldspur computes the timeline
    const pl = resolveTimeline(input).placements.get("IMG_20260914_104050.jpg")!;
    // Then: the photo is placed in Berlin local time
    expect(toPlainTimeString(pl.startPlainDateTimeMs)).toBe("10:40:50");
  });

  it("time zone of the device clock: local-time evidence is converted into session time", () => {
    // Given: phone B is set to UTC and the device has the time zone UTC
    const input = createTestMarket();
    const evidence = input.evidence.find((sourceEvidence) => sourceEvidence.sourceId === "IMG_20260914_104050.jpg")!;
    evidence.plainDateTimeMs = Date.UTC(2026, 8, 14, 8, 40, 50); // phone set to UTC
    input.devices.find((device) => device.id === "phoneB")!.timeZone = "UTC";
    // When: Feldspur computes the timeline
    const pl = resolveTimeline(input).placements.get("IMG_20260914_104050.jpg")!;
    // Then: the photo is placed in session time
    expect(toPlainTimeString(pl.startPlainDateTimeMs)).toBe("10:40:50");
  });

  it("the time zone does not apply to announced or manually set times", () => {
    // Given: the device is set to New York, but the time of day was set by hand
    const input = createTestMarket();
    input.devices.find((device) => device.id === "phoneB")!.timeZone = "America/New_York";
    const evidence = input.evidence.find((sourceEvidence) => sourceEvidence.sourceId === "IMG_20260914_104050.jpg")!;
    evidence.evidenceKind = "manual";
    evidence.clock = "reference";
    // When: Feldspur computes the timeline
    const pl = resolveTimeline(input).placements.get("IMG_20260914_104050.jpg")!;
    // Then: the manual entry stays unchanged
    expect(toPlainTimeString(pl.startPlainDateTimeMs)).toBe("10:40:50");
  });

  it("without a reference clock no position is certain", () => {
    // Given: no device is the reference, no offset is known
    const input = createTestMarket();
    for (const device of input.devices) {
      device.isReference = false;
      device.offsetBasis = "unknown";
    }
    // When: Feldspur computes the timeline
    const timeline = resolveTimeline(input);
    // Then: it points this out, and no camera clock is synced
    expect(timeline.placements.get("ZOOM0004.m4a")!.notes).toContain("Keine Referenzuhr gewählt");
    expect(timeline.deviceClocks.get("camA")!.offsetMs).toBeNull();
  });

  it("a contradicting second anchor is reported", () => {
    // Given: a second anchor that is 10 s off the sharp sound
    const input = createTestMarket();
    input.anchors.push({
      id: "bad",
      sessionId: "s1",
      kind: "manual",
      a: { sourceId: "ZOOM0004.m4a", atMediaMs: 1_530_000 }, // 10:40:30
      b: { sourceId: "C0013.MP4", atMediaMs: 30_000 }, // according to the camera 10:40:40
      uncertaintyMs: 50,
      note: "",
      enabled: true,
      proposed: false,
      confidence: null,
      matchingSharpSoundCount: null,
    });
    // When: Feldspur computes the timeline
    const timeline = resolveTimeline(input);
    // Then: it is reported with the difference
    expect(timeline.anchorConflicts).toEqual([{ anchorId: "bad", differenceMs: 10_000 }]);
    // and: both anchored recordings are no longer “certain”
    for (const id of ["ZOOM0004.m4a", "C0013.MP4"]) {
      expect(timeline.placements.get(id)!.status).toBe("check");
      expect(timeline.placements.get(id)!.notes).toContain("Anker widerspricht um 0:10");
    }
    // and: recordings without this anchor stay as they were
    expect(timeline.placements.get("C0012.MP4")!.status).toBe("ok");
  });

  it("uncertainties add up quadratically", () => {
    expect(combineUncertainty(3000, 4000)).toBe(5000);
  });
});

describe("follow-up recordings and pages from several images", () => {
  it("a follow-up recording begins at the end of the previous file, also across several links", () => {
    // Given: two follow-up recordings hang one after the other on A-01
    const input = createTestMarket();
    const base = input.sources.find((source) => source.id === "ZOOM0004.m4a")!;
    input.sources.push(
      {
        ...base,
        id: "ZOOM0004_002.m4a",
        label: "A-02",
        fileName: "ZOOM0004_002.m4a",
        durationMs: 600_000,
        continuesSourceId: "ZOOM0004.m4a",
      },
      {
        ...base,
        id: "ZOOM0004_003.m4a",
        label: "A-03",
        fileName: "ZOOM0004_003.m4a",
        durationMs: 60_000,
        continuesSourceId: "ZOOM0004_002.m4a",
      },
    );
    // When: Feldspur computes the timeline
    const timeline = resolveTimeline(input);
    // Then: each begins at the end of the previous one
    const two = timeline.placements.get("ZOOM0004_002.m4a")!;
    expect(toOptionalPlainTimeString(two.startPlainDateTimeMs)).toBe("10:41:30");
    expect(two.basis.kind).toBe("follows");
    expect(two.basis.detail).toBe("Folgeaufnahme von A-01");
    expect(two.status).toBe("ok");
    expect(toOptionalPlainTimeString(timeline.placements.get("ZOOM0004_003.m4a")!.startPlainDateTimeMs)).toBe(
      "10:51:30",
    );
  });

  it("an own manual entry takes precedence over the chaining", () => {
    // Given: a follow-up recording additionally has a time of day by hand
    const input = createTestMarket();
    const base = input.sources.find((source) => source.id === "ZOOM0004.m4a")!;
    input.sources.push({
      ...base,
      id: "Z2",
      label: "A-02",
      fileName: "Z2",
      durationMs: 60_000,
      continuesSourceId: "ZOOM0004.m4a",
    });
    input.evidence.push({
      id: "ev:Z2",
      sourceId: "Z2",
      evidenceKind: "manual",
      clock: "reference",
      atMediaMs: 0,
      plainDateTimeMs: getPlainDateTimeMsAt(11, 0),
      isDateUnknown: false,
      epochMs: null,
      uncertaintyMs: 1000,
      detail: "Von Hand",
      raw: "",
      enabled: true,
    });
    // Then: the manual entry applies
    expect(toOptionalPlainTimeString(resolveTimeline(input).placements.get("Z2")!.startPlainDateTimeMs)).toBe(
      "11:00:00",
    );
  });

  /** Market test data with a follow-up recording A-02 of A-01 that also carries an announced time of day. */
  const createFollowUpWithSpokenTime = (spokenUncertaintyMs: number) => {
    const input = createTestMarket();
    const base = input.sources.find((source) => source.id === "ZOOM0004.m4a")!;
    input.sources.push({
      ...base,
      id: "Z2",
      label: "A-02",
      fileName: "Z2",
      durationMs: 60_000,
      continuesSourceId: "ZOOM0004.m4a",
    });
    input.evidence.push({
      id: "ev:Z2",
      sourceId: "Z2",
      evidenceKind: "spoken",
      clock: "reference",
      atMediaMs: 0,
      plainDateTimeMs: getPlainDateTimeMsAt(10, 42),
      isDateUnknown: false,
      epochMs: null,
      uncertaintyMs: spokenUncertaintyMs,
      detail: "Angesagt",
      raw: "10:42",
      enabled: true,
    });
    return input;
  };

  it.each`
    announcedAs        | spokenUncertaintyMs | basis        | start
    ${"to the minute"} | ${60_000}           | ${"follows"} | ${"10:41:30"}
    ${"exactly"}       | ${0}                | ${"spoken"}  | ${"10:42:00"}
  `(
    "a follow-up recording with a time announced $announcedAs rests on the more precise of the two ($basis)",
    ({ spokenUncertaintyMs, basis, start }) => {
      const placement = resolveTimeline(createFollowUpWithSpokenTime(spokenUncertaintyMs)).placements.get("Z2")!;
      expect(placement.basis.kind).toBe(basis);
      expect(toOptionalPlainTimeString(placement.startPlainDateTimeMs)).toBe(start);
    },
  );

  it("a further image of a page lies like its main image, frames on it count for it", () => {
    // Given: a second image of diary page 2, with a frame noted at 10:35
    const input = createTestMarket();
    const page = input.sources.find((source) => source.id === "Tagebuch_S02.jpg")!;
    input.sources.push({ ...page, id: "S02b", label: "T-03", fileName: "S02b.jpg", mainImageId: "Tagebuch_S02.jpg" });
    input.diaryEntries.push({
      id: "d9",
      sessionId: "s1",
      frames: [{ sourceId: "S02b", scanPageIndex: 0, x: 0, y: 0, width: 1, height: 0.5 }],
      notedAtPlainDateTimeMs: getPlainDateTimeMsAt(10, 35),
      lookbackMs: null,
      diaryEntryMode: "short",
      shortText: "",
      fullText: "",
      ...CONTEXT_DEFAULTS,
    });
    // When: Feldspur computes the timeline
    const timeline = resolveTimeline(input);
    // Then: the frame counts for the page, and the image is placed like the page
    const main = timeline.placements.get("Tagebuch_S02.jpg")!;
    const part = timeline.placements.get("S02b")!;
    expect(toOptionalPlainTimeString(main.endPlainDateTimeMs)).toBe("10:35:00");
    expect([part.startPlainDateTimeMs, part.endPlainDateTimeMs]).toEqual([
      main.startPlainDateTimeMs,
      main.endPlainDateTimeMs,
    ]);
    expect(part.basis.kind).toBe("mainImage");
  });

  it("a margin note neither places its scan page nor lies on the axis, and is no context item", () => {
    // Given: a margin note on page 1 that belongs to entry d1, with a time left over from before
    const input = createTestMarket();
    const before = resolveTimeline(input).placements.get("Tagebuch_S01.jpg")!;
    input.diaryEntries.push({
      id: "note",
      sessionId: "s1",
      frames: [{ sourceId: "Tagebuch_S01.jpg", scanPageIndex: 0, x: 0.7, y: 0, width: 0.3, height: 0.2 }],
      notedAtPlainDateTimeMs: getPlainDateTimeMsAt(11, 59),
      lookbackMs: null,
      diaryEntryMode: "short",
      shortText: "",
      fullText: "",
      ...CONTEXT_DEFAULTS,
      marginNoteOfDiaryEntryId: "d1",
    });
    // When: Feldspur computes the timeline
    const timeline = resolveTimeline(input);
    // Then: the page is placed as before, and the note has neither a place on the axis nor in the context
    expect(timeline.placements.get("Tagebuch_S01.jpg")).toEqual(before);
    expect(timeline.diaryEntryPlacements.has("note")).toBe(false);
    expect(timeline.context.some((contextItem) => contextItem.diaryEntryId === "note")).toBe(false);
  });
});

describe("which clock a position follows", () => {
  /** A piece of evidence of the photo IMG_0231.jpg of phone A, with what the test sets. */
  const createPhotoEvidence = (extra: Partial<TimeEvidence> & Pick<TimeEvidence, "id" | "evidenceKind" | "clock">) => ({
    sourceId: "IMG_0231.jpg",
    atMediaMs: 0,
    plainDateTimeMs: getPlainDateTimeMsAt(10, 20),
    isDateUnknown: false,
    epochMs: null,
    uncertaintyMs: 1_000,
    detail: "",
    raw: "",
    enabled: true,
    ...extra,
  });

  it.each`
    file                  | clock
    ${"ZOOM0004.m4a"}     | ${"device"}
    ${"C0012.MP4"}        | ${"device"}
    ${"IMG_0231.jpg"}     | ${"device"}
    ${"Tagebuch_S01.jpg"} | ${"reference"}
  `("$file lies by the $clock clock at the test market", ({ file, clock }) => {
    expect(resolveTimeline(createTestMarket()).placements.get(file)!.clock).toBe(clock);
  });

  it("a time entered by hand is reference time: a new offset of the device does not move the file", () => {
    // Given: the photo of phone A gets a time by hand
    const input = createTestMarket();
    input.evidence.push(createPhotoEvidence({ id: "man", evidenceKind: "manual", clock: "reference" }));
    // Then: its position follows no device clock
    expect(resolveTimeline(input).placements.get("IMG_0231.jpg")!.clock).toBe("reference");
  });

  it.each`
    case                                     | placementBasisId              | clock
    ${"follows the metadata of the device"}  | ${"ev:IMG_0231.jpg:metadata"} | ${"device"}
    ${"confirms the position without basis"} | ${null}                       | ${"reference"}
  `("a confirmation that $case lies by the $clock clock", ({ placementBasisId, clock }) => {
    // Given: the photo of phone A is confirmed
    const input = createTestMarket();
    const decision = {
      at: "2026-11-18T16:00:00.000Z",
      placementBasisId,
      placementBasisKind: "metadata",
      reason: "",
      seen: [],
    };
    input.evidence.push(createPhotoEvidence({ id: "chk", evidenceKind: "checked", clock: "reference", decision }));
    // When: Feldspur computes the timeline
    const placement = resolveTimeline(input).placements.get("IMG_0231.jpg")!;
    // Then: the position rests on the confirmation and follows the clock of what it confirmed
    expect(placement.basis.kind).toBe("checked");
    expect(placement.clock).toBe(clock);
  });

  it("a follow-up recording lies by the clock of the file it continues", () => {
    // Given: a follow-up recording of the second camera clip
    const input = createTestMarket();
    const clip = input.sources.find((source) => source.id === "C0013.MP4")!;
    input.sources.push({ ...clip, id: "C0014.MP4", label: "V-03", continuesSourceId: "C0013.MP4" });
    // Then: it follows the camera's clock like the clip
    expect(resolveTimeline(input).placements.get("C0014.MP4")!.clock).toBe("device");
  });
});

describe("several times entered by hand for one file", () => {
  it.each`
    evidenceKind | earlierUncertaintyMs | laterUncertaintyMs | plainTimeString | reason
    ${"manual"}  | ${1_000}             | ${60_000}          | ${"10:20:00"}   | ${"genaueste von Hand eingetragene Zeit"}
    ${"manual"}  | ${60_000}            | ${1_000}           | ${"10:30:00"}   | ${"genaueste von Hand eingetragene Zeit"}
    ${"manual"}  | ${60_000}            | ${60_000}          | ${"10:30:00"}   | ${"zuletzt von Hand eingetragen, bei gleicher Genauigkeit"}
    ${"spoken"}  | ${1_000}             | ${60_000}          | ${"10:20:00"}   | ${"genaueste Angabe (sekundengenau statt auf 1 Minute genau)"}
    ${"spoken"}  | ${1_000}             | ${1_000}           | ${"10:30:00"}   | ${"zuletzt eingetragen, bei gleicher Genauigkeit"}
  `(
    "$evidenceKind times within $earlierUncertaintyMs ms, then $laterUncertaintyMs ms: $plainTimeString holds, $reason",
    ({ evidenceKind, earlierUncertaintyMs, laterUncertaintyMs, plainTimeString, reason }) => {
      // Given: 10:20 entered for a photo, then 10:30
      const input = createTestMarket();
      const enteredTime = {
        sourceId: "IMG_0231.jpg",
        evidenceKind,
        clock: "reference",
        atMediaMs: 0,
        isDateUnknown: false,
        epochMs: null,
        detail: "",
        raw: "",
        enabled: true,
      } as const;
      input.evidence = [
        {
          ...enteredTime,
          id: "earlier",
          plainDateTimeMs: getPlainDateTimeMsAt(10, 20),
          uncertaintyMs: earlierUncertaintyMs,
        },
        {
          ...enteredTime,
          id: "later",
          plainDateTimeMs: getPlainDateTimeMsAt(10, 30),
          uncertaintyMs: laterUncertaintyMs,
        },
      ];
      // When
      const placement = resolveTimeline(input).placements.get("IMG_0231.jpg")!;
      // Then
      expect(toPlainTimeString(placement.startPlainDateTimeMs)).toBe(plainTimeString);
      expect(JSON.stringify(placement)).toContain(reason);
    },
  );

  it.each`
    earlierUncertaintyMs | laterUncertaintyMs | offsetMinutes
    ${1_000}             | ${60_000}          | ${1}
    ${60_000}            | ${1_000}           | ${2}
    ${1_000}             | ${1_000}           | ${2}
  `(
    "announced within $earlierUncertaintyMs ms, then $laterUncertaintyMs ms, set the clock $offsetMinutes min off",
    ({ earlierUncertaintyMs, laterUncertaintyMs, offsetMinutes }) => {
      // Given: a camera without an anchor that is one minute ahead by the first announcement, two by the second
      const input = createTestMarket();
      input.anchors = [];
      const shownEvidence = findDeviceClockEvidence(input.evidence.filter(({ sourceId }) => sourceId === "C0013.MP4"))!;
      const announce = (id: string, minutesAhead: number, uncertaintyMs: number): TimeEvidence => ({
        ...shownEvidence,
        id,
        evidenceKind: "spoken",
        clock: "reference",
        plainDateTimeMs: shownEvidence.plainDateTimeMs - toMilliseconds({ minutes: minutesAhead }),
        uncertaintyMs,
      });
      input.evidence.push(announce("earlier", 1, earlierUncertaintyMs), announce("later", 2, laterUncertaintyMs));
      // When
      const clock = resolveTimeline(input).deviceClocks.get("camA")!;
      // Then
      expect(clock).toMatchObject({ basis: "spoken", offsetMs: toMilliseconds({ minutes: offsetMinutes }) });
    },
  );
});

describe("the offset of a clock when only the time of day is known", () => {
  const HOUR_MS = toMilliseconds({ hours: 1 });
  const DAY_MS = toMilliseconds({ hours: 24 });

  it.each`
    shownAheadMs                 | isDateUnknown | offsetMs
    ${77 * DAY_MS + HOUR_MS}     | ${false}      | ${77 * DAY_MS + HOUR_MS}
    ${77 * DAY_MS + HOUR_MS}     | ${true}       | ${HOUR_MS}
    ${-77 * DAY_MS - HOUR_MS}    | ${true}       | ${-HOUR_MS}
    ${3 * DAY_MS + 23 * HOUR_MS} | ${true}       | ${-HOUR_MS}
    ${12 * HOUR_MS}              | ${true}       | ${-12 * HOUR_MS}
    ${-12 * HOUR_MS}             | ${true}       | ${-12 * HOUR_MS}
    ${0}                         | ${true}       | ${0}
  `("$shownAheadMs ms ahead, date unknown $isDateUnknown: $offsetMs", ({ shownAheadMs, isDateUnknown, offsetMs }) => {
    const applied = getPlainDateTimeMsAt(10, 20);
    expect(getClockOffsetMs(applied + shownAheadMs, applied, isDateUnknown)).toBe(offsetMs);
  });

  it.each`
    differenceMs    | isWholeDays
    ${0}            | ${true}
    ${77 * DAY_MS}  | ${true}
    ${-DAY_MS}      | ${true}
    ${DAY_MS + 1}   | ${false}
    ${12 * HOUR_MS} | ${false}
  `("offsets $differenceMs ms apart differ by whole days only: $isWholeDays", ({ differenceMs, isWholeDays }) => {
    expect(differsByWholeDaysOnly(HOUR_MS + differenceMs, HOUR_MS)).toBe(isWholeDays);
  });
});

describe("what a device's clock showed for a file", () => {
  /** Device-clock evidence of the second camera clip, with what the test sets. */
  const createClipEvidence = (extra: Partial<TimeEvidence> & Pick<TimeEvidence, "id">): TimeEvidence => ({
    sourceId: "C0013.MP4",
    evidenceKind: "metadata",
    clock: "device",
    atMediaMs: 0,
    plainDateTimeMs: getPlainDateTimeMsAt(10, 42, 57),
    isDateUnknown: false,
    epochMs: null,
    uncertaintyMs: 1_000,
    detail: "",
    raw: "",
    enabled: true,
    ...extra,
  });

  it("the most precise switched-on evidence of the device clock counts, at equal precision metadata before file name", () => {
    // Given: a precise file name that is switched off, a rough one, and metadata and file name of equal precision
    const evidence = [
      createClipEvidence({ id: "off", evidenceKind: "filename", uncertaintyMs: 10, enabled: false }),
      createClipEvidence({ id: "rough", evidenceKind: "filename", uncertaintyMs: 30_000 }),
      createClipEvidence({ id: "name", evidenceKind: "filename" }),
      createClipEvidence({ id: "meta", evidenceKind: "metadata" }),
      createClipEvidence({ id: "spoken", evidenceKind: "spoken", clock: "reference", uncertaintyMs: 1 }),
    ];
    // Then: the metadata says what the clock showed
    expect(findDeviceClockEvidence(evidence)?.id).toBe("meta");
  });

  it("a file without switched-on evidence of the device clock has none", () => {
    expect(findDeviceClockEvidence([createClipEvidence({ id: "off", enabled: false })])).toBeUndefined();
  });

  it("the clock's reading at the start of the file takes the point of the evidence and the date correction into account", () => {
    // Given: the camera's clock was a day behind, its time read at 0:30 into the clip
    const input = createTestMarket();
    const camera = { ...input.devices.find((device) => device.id === "camA")!, dateShiftDays: 1 };
    const evidence = createClipEvidence({
      id: "meta",
      atMediaMs: 30_000,
      plainDateTimeMs: addDays(getPlainDateTimeMsAt(10, 43, 27), -1),
    });
    // Then: at the start the clock showed half a minute earlier, on the right day
    expect(getDeviceClockStartPlainDateTimeMs(evidence, camera, "Europe/Berlin")).toBe(
      getPlainDateTimeMsAt(10, 42, 57),
    );
  });
});

function toOptionalPlainTimeString(ms: number | undefined) {
  return ms === undefined ? undefined : toPlainTimeString(ms);
}
