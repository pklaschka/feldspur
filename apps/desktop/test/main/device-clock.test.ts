/**
 * How a device's clock is read (`apps/desktop/src/main/time-evidence/device-clock.ts`): a clock that stood on a wrong day, and
 * whether the creation time of its recordings means their start or their end. Checked against the main process.
 */
import { createHash } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ProjectStore } from "@feldspur/core";
import { addDays, toMilliseconds, toPlainDateTimeMs } from "@feldspur/core/time";
import { applyImport, getEvidenceFromFilename, getEvidenceFromMediaTags, type ImportCandidate } from "@feldspur/media";
import { afterEach, beforeEach, describe, expect, it } from "vite-plus/test";
import {
  setDeviceDateShift,
  setDeviceOffsetByHand,
  setDeviceStampMeaning,
} from "../../src/main/time-evidence/device-clock.ts";
import { findAnchoredDevice, getDeviceClockState } from "../../src/renderer/platform/device-clock.ts";
import { splitAheadOfReferenceMs } from "../../src/renderer/rooms/timeline/tasks/deviceClocks/table/deviceClockOffset.ts";
import { getSessionView } from "../../src/main/view/view.ts";

let folder: string;
let store: ProjectStore;
beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), "feldspur-clock-"));
  store = ProjectStore.create(join(folder, "t.feldspur"), { projectName: "Test" });
});
afterEach(() => {
  store.close();
  rmSync(folder, { recursive: true, force: true });
});

describe("setDeviceDateShift", () => {
  it("moves everything the device clock shows by whole days and keeps the times of day", () => {
    const { session, device } = seed();
    const before = getStarts(session.id);
    setDeviceDateShift(store, device.id, 3);
    expect(getStarts(session.id)).toEqual(before.map((ms) => addDays(ms, 3)));
    expect(getSessionView(store, session.id).allDevices[0]).toMatchObject({ dateShiftDays: 3 });
  });

  it("takes the correction back with 0", () => {
    const { session, device } = seed();
    const before = getStarts(session.id);
    setDeviceDateShift(store, device.id, -2);
    setDeviceDateShift(store, device.id, 0);
    expect(getStarts(session.id)).toEqual(before);
  });

  it("leaves a time entered by hand where it is", () => {
    const { session, device } = seed();
    const [source] = store.listSources(session.id);
    const at = toPlainDateTimeMs(Temporal.PlainDateTime.from("2026-09-14T11:00"));
    store.addEvidence({
      sourceId: source!.id,
      evidenceKind: "manual",
      clock: "reference",
      plainDateTimeMs: at,
      uncertaintyMs: 0,
      detail: "",
    });
    setDeviceDateShift(store, device.id, 5);
    expect(
      getSessionView(store, session.id).sources.find((candidate) => candidate.id === source!.id)!.startPlainDateTimeMs,
    ).toBe(at);
  });

  it("refuses half days and more than a century", () => {
    const { device } = seed();
    expect(() => setDeviceDateShift(store, device.id, 1.5)).toThrow(/daysNotWhole/);
    expect(() => setDeviceDateShift(store, device.id, 40_000)).toThrow(/daysNotWhole/);
  });
});

describe("setDeviceOffsetByHand", () => {
  const offsetAheadMs = toMilliseconds({ hours: 24, seconds: 12 });

  it("takes whole days of an offset typed by hand as the correction of the date, and shows them again", () => {
    // Given: a camera whose clock ran a day and twelve seconds ahead, as typed into the table of clocks
    const { session, device } = seed();
    const before = getStarts(session.id);
    const { offsetMs, dateShiftDays } = splitAheadOfReferenceMs(offsetAheadMs);

    // When
    setDeviceOffsetByHand(store, device.id, offsetMs, dateShiftDays);

    // Then: the files move a day and twelve seconds earlier, with the day stored as the date's correction
    expect(getStarts(session.id)).toEqual(before.map((ms) => ms - offsetAheadMs));
    const sessionView = getSessionView(store, session.id);
    const deviceView = sessionView.allDevices[0]!;
    expect(deviceView).toMatchObject({ offsetMs: 12_000, offsetBasis: "manual", dateShiftDays: -1 });
    // And: the UI reads the whole offset back from both
    expect(getDeviceClockState(deviceView, sessionView).aheadOfReferenceMs).toBe(offsetAheadMs);
  });

  it("settles the open suggestions for the device, and those of other devices stay", () => {
    // Given: a suggestion for the camera and one for the phone
    const { session, camera, cameraClip, phoneClip, recording } = seedThreeDevices();
    const [, phoneProposal] = store.replaceProposedAnchors(
      session.id,
      [cameraClip, phoneClip].map((source) => ({
        sessionId: session.id,
        kind: "audio-correlation" as const,
        a: { sourceId: recording.id, atMediaMs: 0 },
        b: { sourceId: source.id, atMediaMs: 0 },
      })),
    );

    // When: “Uhr stimmt” for the camera
    setDeviceOffsetByHand(store, camera.id, 0);

    // Then
    expect(getSessionView(store, session.id).proposals.map((proposal) => proposal.anchorId)).toEqual([
      phoneProposal!.id,
    ]);
  });

  it("changes nothing when the days are more than a century", () => {
    const { session, device } = seed();
    expect(() => setDeviceOffsetByHand(store, device.id, 0, 40_000)).toThrow(/daysNotWhole/);
    expect(getSessionView(store, session.id).allDevices[0]).toMatchObject({ offsetBasis: "unknown", dateShiftDays: 0 });
  });

  it("leaves the correction of the date alone without days", () => {
    const { session, device } = seed();
    setDeviceDateShift(store, device.id, 2);
    setDeviceOffsetByHand(store, device.id, null);
    expect(getSessionView(store, session.id).allDevices[0]).toMatchObject({ dateShiftDays: 2 });
  });
});

describe("the anchor a clock is synced by", () => {
  it("is named with the device whose clock it sets, also where it ties it to a device that is not the reference", () => {
    // Given: a phone synced by the recorder, and an anchor from the camera (first) to the phone (second)
    const { session, camera, cameraClip, phoneClip, recording } = seedThreeDevices();
    addAnchor(session.id, recording.id, phoneClip.id);
    const cameraAnchor = addAnchor(session.id, cameraClip.id, phoneClip.id);

    // When
    const sessionView = getSessionView(store, session.id);

    // Then: the camera's row can name it, with how far it puts the camera's clock off
    const cameraView = sessionView.allDevices.find((device) => device.id === camera.id)!;
    expect(cameraView).toMatchObject({ offsetBasis: "anchor", offsetAnchorId: cameraAnchor.id });
    const anchorView = sessionView.anchors.find((anchor) => anchor.id === cameraAnchor.id)!;
    expect(findAnchoredDevice(anchorView, sessionView)?.id).toBe(camera.id);
    expect(anchorView.anchorOffsetMs).toBe(cameraView.offsetMs);
    expect(getDeviceClockState(cameraView, sessionView)).toMatchObject({ kind: "synced", anchorCount: 1 });
  });
});

describe("setDeviceStampMeaning", () => {
  it("reads the creation times as the end of the recordings, from the stored metadata", () => {
    const { session, device } = seed();
    expect(getSessionView(store, session.id).allDevices[0]).toMatchObject({
      stampMeaning: "auto",
      detectedStampMeaning: "start",
    });
    setDeviceStampMeaning(store, device.id, "end");
    expect(
      getStamps(session.id)
        .map((stamp) => stamp.atMediaMs)
        .toSorted((a, b) => a - b),
    ).toEqual([46_000, 177_000]);
    expect(getSessionView(store, session.id).allDevices[0]).toMatchObject({
      stampMeaning: "end",
      detectedStampMeaning: "end",
    });
  });

  it("goes back to what the files suggest with “auto”", () => {
    const { session, device } = seed();
    setDeviceStampMeaning(store, device.id, "end");
    setDeviceStampMeaning(store, device.id, "auto");
    expect(getStamps(session.id).map((stamp) => stamp.atMediaMs)).toEqual([0, 0]);
  });

  it("holds for what is collected from the device later", () => {
    const { session, device } = seed();
    setDeviceStampMeaning(store, device.id, "end");
    applyImport(store, session.id, [clip("VID_20260914_103000.mp4", 60_000, "2026-09-14T08:30:00.000000Z")]);
    expect(
      getStamps(session.id)
        .map((stamp) => stamp.atMediaMs)
        .toSorted((a, b) => a - b),
    ).toEqual([46_000, 60_000, 177_000]);
  });

  it("comes back with one undo", () => {
    const { session, device } = seed();
    store.history.record("Lesart der Zeitstempel geändert", () => setDeviceStampMeaning(store, device.id, "end"));
    store.history.undo();
    expect(getStamps(session.id).map((stamp) => stamp.atMediaMs)).toEqual([0, 0]);
    expect(store.getDevice(device.id).stampMeaning).toBe("auto");
  });
});

/** A session with one camera whose two clips carry their start as creation time. */
function seed() {
  const session = store.addSession({ title: "Markt", date: "2026-09-14", place: "", extra: {} });
  applyImport(store, session.id, [
    clip("VID_20260914_101441.mp4", 177_000, "2026-09-14T08:14:42.000000Z"),
    clip("VID_20260914_101905.mp4", 46_000, "2026-09-14T08:19:05.000000Z"),
  ]);
  const [device] = store.listDevices(session.id);
  return { session, device: device! };
}

/** A recorder as the reference clock, a camera and a phone, each with one recording by its own clock. */
function seedThreeDevices() {
  const session = store.addSession({ title: "Markt", date: "2026-09-14", place: "", extra: {} });
  const createRecording = (label: string, sourceKind: "audio" | "video", plainTimeString: string) => {
    const device = store.addDevice({ sessionId: session.id, label });
    const sha256 = createHash("sha256").update(label).digest("hex");
    const file = { originalPath: `/feld/${label}`, fileName: label, sizeBytes: 1, sha256, metadata: {} };
    const source = store.addSource({
      sessionId: session.id,
      deviceId: device.id,
      sourceKind,
      durationMs: 60_000,
      ...file,
    });
    store.addEvidence({
      sourceId: source.id,
      evidenceKind: "metadata",
      clock: "device",
      plainDateTimeMs: toPlainDateTimeMs(Temporal.PlainDateTime.from(`2026-09-14T${plainTimeString}`)),
      uncertaintyMs: 1_000,
      detail: "",
    });
    return { device, source };
  };
  const recorder = createRecording("Rekorder", "audio", "10:00");
  const camera = createRecording("Kamera", "video", "10:02:03");
  const phone = createRecording("Handy", "video", "10:05");
  store.setReferenceDevice(recorder.device.id);
  return {
    session,
    camera: camera.device,
    recording: recorder.source,
    cameraClip: camera.source,
    phoneClip: phone.source,
  };
}

/** Ties the starts of two recordings together. */
function addAnchor(sessionId: string, aSourceId: string, bSourceId: string) {
  const points = { a: { sourceId: aSourceId, atMediaMs: 0 }, b: { sourceId: bSourceId, atMediaMs: 0 } };
  return store.addAnchor({ sessionId, kind: "manual", ...points });
}

/** A clip as collecting reads it: the name carries local time, the stamp the same moment in UTC. */
function clip(fileName: string, durationMs: number, creationTime: string): ImportCandidate {
  const media = {
    durationMs,
    hasVideo: true,
    hasAudio: true,
    tags: { creation_time: creationTime },
    formatName: "mp4",
  };
  return {
    path: `/feld/${fileName}`,
    fileName,
    sizeBytes: 1,
    sha256: createHash("sha256").update(fileName).digest("hex"),
    sourceKind: "video",
    durationMs,
    metadata: { media },
    deviceKey: "model:kamera",
    deviceLabel: "Kamera",
    evidence: [...getEvidenceFromMediaTags(media), ...getEvidenceFromFilename(fileName)],
    warnings: [],
    pdfPageCount: null,
  };
}

function getStarts(sessionId: string) {
  return getSessionView(store, sessionId).sources.map((source) => source.startPlainDateTimeMs!);
}
function getStamps(sessionId: string) {
  return store.listEvidence(sessionId).filter((evidence) => evidence.raw.startsWith("creation_time="));
}
