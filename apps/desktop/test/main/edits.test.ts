/**
 * Changes to a session as triggered by the “Abgleichen” (sync) and “Durchsehen” (review) steps
 * (`apps/desktop/src/main/session/edits.ts`, `decisions.ts`): confirm positions, times by hand, fine alignment, volume, resolve
 * conflicts, accept suggestions. Checked against the main process without UI; the expectation is mostly the session's
 * new view (`SessionView`).
 */
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { toPlainTimeString, ProjectStore, resolveTimeline, type TimeEvidence } from "@feldspur/core";
import { afterEach, beforeEach, describe, expect, it } from "vite-plus/test";
import {
  addTimeEvidence,
  findDeviceSyncedByTimeEvidence,
  removeEvidence,
  setVolumeSetting,
  toggleEvidence,
} from "../../src/main/session/edits.ts";
import {
  clearDeviceChecks,
  confirmPlacement,
  decideMany,
  decidePlacement,
} from "../../src/main/time-evidence/decisions.ts";
import {
  parseMediaPosition,
  parsePlainTimeString,
  parsePlainTimeStringNear,
} from "../../src/main/time-evidence/typed-times.ts";
import {
  addManualAnchor,
  confirmAnchors,
  pickBestPerDevice,
  replaceAnchor,
} from "../../src/main/time-evidence/anchors.ts";
import { createDiaryEntry, patchDiaryEntry } from "../../src/main/diary/diary.ts";
import { updateSessionDetails } from "../../src/main/session/session.ts";
import { setDeviceOffsetByHand } from "../../src/main/time-evidence/device-clock.ts";
import { getSessionView } from "../../src/main/view/view.ts";
import { findHistoryTarget } from "../../src/main/project/history-target.ts";
import type { TimeEvidenceInput } from "../../src/shared/api/index.ts";
import { addDays } from "@feldspur/core/time";
import {
  createObservedTimeEvidenceInput,
  getAnchorOffsetMsFromObservedTime,
} from "../../src/renderer/rooms/timeline/model/anchorPoints.ts";

let folder: string;
let store: ProjectStore;
beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), "feldspur-edits-"));
  store = ProjectStore.create(join(folder, "t.feldspur"), { projectName: "Test" });
});
afterEach(() => {
  store.close();
  rmSync(folder, { recursive: true, force: true });
});

describe("checking positions", () => {
  it("remove a device's confirmations all at once", () => {
    const { session, cam, video } = seed();
    // Given: a position of the camera is confirmed
    confirmPlacement(store, video.id, getSourceView(session.id, video.id).startPlainDateTimeMs!);
    const getDevice = () => getSessionView(store, session.id).allDevices.find((device) => device.id === cam.id)!;
    expect(getDevice().checkedCount).toBe(1);
    // When: the camera's confirmations are removed, the position needs checking again
    expect(clearDeviceChecks(store, cam.id)).toBe(session.id);
    expect(getDevice().checkedCount).toBe(0);
    expect(getSourceView(session.id, video.id).placementStatus).toBe("check");
  });

  it("leads “Zeigen” after undoing a confirmation to its point in “Zu entscheiden”, not to the file", () => {
    // Given: an uncertain position confirmed as one step
    const { session, video } = seed();
    const startPlainDateTimeMs = getSourceView(session.id, video.id).startPlainDateTimeMs!;
    store.history.record("Lage bestätigt", () => confirmPlacement(store, video.id, startPlainDateTimeMs));
    // When
    store.history.undo();
    // Then
    expect(findHistoryTarget(store.history.getLastTouchedRows(), getSessionView(store, session.id))).toEqual({
      kind: "decision",
      sourceId: video.id,
    });
  });

  it("confirm an uncertain position, withdraw it and replace it with a manual entry", () => {
    const { session, video } = seed();
    // Given: the video's position is uncertain because the camera clock is unknown
    const before = getSourceView(session.id, video.id);
    expect(before.placementStatus).toBe("check"); // camera clock unknown
    // When: it is confirmed, it counts as certain, at the same place, with its own “geprüft” (checked) evidence
    confirmPlacement(store, video.id, before.startPlainDateTimeMs!);
    const after = getSourceView(session.id, video.id);
    expect(after.placementStatus).toBe("ok");
    expect(after.startPlainDateTimeMs).toBe(before.startPlainDateTimeMs);
    const checkedEvidence = after.evidence[0]!;
    expect(checkedEvidence).toMatchObject({ evidenceKind: "checked", chosen: true, own: true });

    // When: the confirmation is removed, it needs checking again
    removeEvidence(store, checkedEvidence.id);
    expect(getSourceView(session.id, video.id).placementStatus).toBe("check");

    // When: a time by hand comes after a renewed confirmation, it replaces the confirmation
    confirmPlacement(store, video.id, before.startPlainDateTimeMs!);
    addTimeEvidence(store, {
      sourceId: video.id,
      evidenceKind: "manual",
      plainTimeString: "10:30",
      atMediaPosition: "",
      precision: "exact",
      note: "",
    });
    const manual = getSourceView(session.id, video.id);
    expect(manual.evidence.some((evidence) => evidence.evidenceKind === "checked")).toBe(false);
    expect(toPlainTimeString(manual.startPlainDateTimeMs!)).toBe("10:30:00");
  });

  it("keeps where a time by hand comes from and how precise it is", () => {
    // Given: a photo of the session
    const { session, photo } = seed();

    // When: a time is entered as estimated, within five minutes
    addTimeEvidence(store, {
      sourceId: photo.id,
      evidenceKind: "manual",
      plainTimeString: "11:05",
      atMediaPosition: "",
      precision: "near",
      origin: "estimated",
      note: "",
    });

    // Then: the evidence says so in the log, and the photo is placed there with that uncertainty
    const placed = getSourceView(session.id, photo.id);
    const manual = placed.evidence.find((evidence) => evidence.evidenceKind === "manual")!;
    expect(store.getEvidence(manual.id).detail).toBe("Von Hand, geschätzt");
    expect(manual.uncertaintyMs).toBe(5 * 60_000);
    expect(toPlainTimeString(placed.startPlainDateTimeMs!)).toBe("11:05:00");
  });

  it("confirms nothing if the position has moved in the meantime", () => {
    const { session, video } = seed();
    const result = getSourceView(session.id, video.id);
    expect(() => confirmPlacement(store, video.id, result.startPlainDateTimeMs! + 1000)).toThrow(
      "main/decisions.placementChanged",
    );
  });
});

describe("changing the session date", () => {
  it("a checked position from metadata stays on the file's day, a check of a manual entry moves along", () => {
    const { session, video, photo } = seed();
    // Given: the video is confirmed by metadata, the photo by a time by hand
    const before = getSourceView(session.id, video.id);
    confirmPlacement(store, video.id, before.startPlainDateTimeMs!);
    addTimeEvidence(store, {
      sourceId: photo.id,
      evidenceKind: "manual",
      plainTimeString: "10:40",
      atMediaPosition: "",
      precision: "approx",
      note: "",
    });
    const photoBefore = getSourceView(session.id, photo.id);
    confirmPlacement(store, photo.id, photoBefore.startPlainDateTimeMs!);

    // When: the session date is set one day later
    updateSessionDetails(store, session.id, { plainDateString: "2026-09-15" });

    // Then: the video stays on its file's day, the photo moves along
    const videoAfter = getSourceView(session.id, video.id);
    expect(videoAfter.startPlainDateTimeMs).toBe(before.startPlainDateTimeMs);
    expect(videoAfter.evidence.find((evidence) => evidence.chosen)?.evidenceKind).toBe("checked");
    expect(getSourceView(session.id, photo.id).startPlainDateTimeMs).toBe(
      addDays(photoBefore.startPlainDateTimeMs!, 1),
    );
  });
});

describe("Times by hand", () => {
  it.each`
    input        | ms           | scenario
    ${""}        | ${0}         | ${"empty is the start"}
    ${"3:20"}    | ${200_000}   | ${"minutes and seconds"}
    ${"1:03:20"} | ${3_800_000} | ${"Stunden"}
    ${"12,5"}    | ${12_500}    | ${"seconds with a comma"}
    ${"320"}     | ${200_000}   | ${"digits without a colon"}
    ${"10320"}   | ${3_800_000} | ${"digits with hours"}
    ${"45"}      | ${45_000}    | ${"seconds only"}
  `("point “$input” in a recording is $ms ms: $scenario", ({ input, ms }) => {
    expect(parseMediaPosition(input)).toBe(ms);
  });

  it.each`
    input     | error                                 | scenario
    ${"390"}  | ${"main/typed-times.positionSeconds"} | ${"90 seconds do not exist"}
    ${"drei"} | ${"main/typed-times.positionFormat"}  | ${"words"}
  `("point “$input” is rejected: $scenario", ({ input, error }) => {
    expect(() => parseMediaPosition(input)).toThrow(error);
  });

  it("photo without time gets a time of day by hand", () => {
    const { session, photo } = seed();
    expect(getSourceView(session.id, photo.id).placementStatus).toBe("unplaced");
    // When: the photo without time gets an approximate time of day by hand
    addTimeEvidence(store, {
      sourceId: photo.id,
      evidenceKind: "manual",
      plainTimeString: "10:40",
      atMediaPosition: "",
      precision: "approx",
      note: "",
    });
    // Then: it is placed there, exact to the minute
    const result = getSourceView(session.id, photo.id);
    expect(toPlainTimeString(result.startPlainDateTimeMs!)).toBe("10:40:00");
    expect(result.evidence[0]).toMatchObject({
      evidenceKind: "manual",
      own: true,
      chosen: true,
      uncertaintyMs: 60_000,
    });
  });

  it("an announced time of day in the video syncs the camera", () => {
    const { session, video, cam } = seed();
    // When: at 0:20 someone says “sixteen minutes and twenty seconds past ten” (the camera shows 10:19:07 there)
    addTimeEvidence(store, {
      sourceId: video.id,
      evidenceKind: "spoken",
      plainTimeString: "10:16:20",
      atMediaPosition: "0:20",
      precision: "exact",
      note: "",
    });
    // Then: the camera is off by 2:47, and the video starts at 10:16
    const sessionView = getSessionView(store, session.id);
    const device = sessionView.devices.find((deviceView) => deviceView.id === cam.id)!;
    expect(device.offsetBasis).toBe("spoken");
    expect(device.offsetMs).toBe(167_000);
    expect(toPlainTimeString(sessionView.sources.find((source) => source.id === video.id)!.startPlainDateTimeMs!)).toBe(
      "10:16:00",
    );
  });

  it("a time by hand in one clip sets the device's clock, the other clips follow", () => {
    const { session, video, cam } = seed();
    // Given: a second clip from the same camera
    const second = store.addSource({
      sessionId: session.id,
      originalPath: "/x",
      sizeBytes: 1,
      metadata: {},
      deviceId: cam.id,
      sourceKind: "video",
      fileName: "C2.MP4",
      sha256: fakeSha256(9),
      durationMs: 60_000,
    });
    store.addEvidence({
      sourceId: second.id,
      evidenceKind: "metadata",
      clock: "device",
      plainDateTimeMs: Date.UTC(2026, 8, 14, 10, 42, 57),
      uncertaintyMs: 1000,
      detail: "Metadaten",
    });
    // When: a time is entered by hand without device sync, it applies only to that one clip
    const timeEntry = {
      plainTimeString: "10:16:20",
      precision: "exact" as const,
      note: "",
      atMediaPosition: "0:20",
      evidenceKind: "manual" as const,
    };
    addTimeEvidence(store, { ...timeEntry, sourceId: video.id });
    expect(
      getSessionView(store, session.id).devices.find((deviceView) => deviceView.id === cam.id)!.offsetMs,
    ).toBeNull();
    // When: it is entered with device sync, it becomes the camera's offset (clock showed 10:19:07, real 10:16:20), and
    // the second clip moves along
    addTimeEvidence(store, { ...timeEntry, sourceId: video.id, syncDevice: true });
    const sessionView = getSessionView(store, session.id);
    const device = sessionView.devices.find((deviceView) => deviceView.id === cam.id)!;
    expect(device).toMatchObject({ offsetBasis: "manual", offsetMs: 167_000 });
    expect(
      toPlainTimeString(sessionView.sources.find((source) => source.id === second.id)!.startPlainDateTimeMs!),
    ).toBe("10:40:10");
  });

  it("device sync by hand only with a device clock and not on the reference device", () => {
    const { audio, photo } = seed();
    const timeEntry = {
      plainTimeString: "10:00",
      precision: "exact" as const,
      note: "",
      atMediaPosition: "",
      evidenceKind: "manual" as const,
    };
    // When: the sync is attempted on the reference device or on a source without a device clock, the app rejects it
    expect(() => addTimeEvidence(store, { ...timeEntry, sourceId: audio.id, syncDevice: true })).toThrow(
      "main/edits.referenceHasNoOffset",
    );
    expect(() => addTimeEvidence(store, { ...timeEntry, sourceId: photo.id, syncDevice: true })).toThrow(
      "main/edits.noDeviceTime",
    );
  });

  it("announced time only in audio and video, point not beyond the end", () => {
    const { photo, video } = seed();
    const timeEntry = { plainTimeString: "10:00", precision: "exact" as const, note: "" };
    // When: a photo is to get an announced time, a point beyond the end or 25 o'clock, the app rejects it
    expect(() =>
      addTimeEvidence(store, { ...timeEntry, sourceId: photo.id, evidenceKind: "spoken", atMediaPosition: "" }),
    ).toThrow("main/edits.spokenTimeNeedsSound");
    expect(() =>
      addTimeEvidence(store, { ...timeEntry, sourceId: video.id, evidenceKind: "manual", atMediaPosition: "5:00" }),
    ).toThrow("main/edits.positionPastEnd");
    expect(() =>
      addTimeEvidence(store, {
        ...timeEntry,
        sourceId: video.id,
        evidenceKind: "manual",
        atMediaPosition: "",
        plainTimeString: "25:00",
      }),
    ).toThrow();
  });

  it("evidence read from files can be switched off but not deleted", () => {
    const { session, video } = seed();
    const evidence = getSourceView(session.id, video.id).evidence[0]!;
    // When: the evidence from the metadata is to be deleted, the app rejects it
    expect(() => removeEvidence(store, evidence.id)).toThrow("main/edits.readEvidenceOnlyDisable");
    // When: it is switched off, the video no longer has a position
    toggleEvidence(store, evidence.id, false);
    expect(getSourceView(session.id, video.id).placementStatus).toBe("unplaced");
    // When: it is switched on again, it is placed again
    toggleEvidence(store, evidence.id, true);
    expect(getSourceView(session.id, video.id).startPlainDateTimeMs).not.toBeNull();
  });

  it("own evidence can be deleted", () => {
    const { session, photo } = seed();
    // Given: the photo has a rough time by hand with a note
    addTimeEvidence(store, {
      sourceId: photo.id,
      evidenceKind: "manual",
      plainTimeString: "10:40",
      atMediaPosition: "",
      precision: "rough",
      note: "geschätzt",
    });
    const evidence = getSourceView(session.id, photo.id).evidence[0]!;
    expect(store.getEvidence(evidence.id).detail).toBe("Von Hand: geschätzt");
    // When: it is deleted, the photo no longer has a position
    removeEvidence(store, evidence.id);
    expect(getSourceView(session.id, photo.id).placementStatus).toBe("unplaced");
  });

  it("deleting a time by hand lets the file's own time hold again, with no check left at the wrong place", () => {
    // Given: a video whose metadata name a time, a wrong time by hand on top, and that place confirmed
    const { session, video } = seed();
    const before = getSourceView(session.id, video.id);
    const wrongTime = addTimeByHand(video.id, "11:30");
    confirmPlacement(store, video.id, getSourceView(session.id, video.id).startPlainDateTimeMs!);
    // When
    removeEvidence(store, wrongTime.id);
    // Then: everything is as before the time by hand
    expect(getSourceView(session.id, video.id)).toEqual(before);
  });

  it("deleting a time by hand keeps the decision that another piece of evidence holds", () => {
    // Given: metadata and a time by hand contradict each other, and the metadata were chosen
    const { session, video } = seed();
    const [metadata] = getSourceView(session.id, video.id).evidence;
    const wrongTime = addTimeByHand(video.id, "11:30");
    decidePlacement(store, {
      sourceId: video.id,
      evidenceId: metadata!.id,
      expectedStartPlainDateTimeMs: getSourceView(session.id, video.id).startPlainDateTimeMs!,
      reason: "",
    });
    // When
    removeEvidence(store, wrongTime.id);
    // Then: the decision still applies, and nothing contradicts it any more
    expect(getSourceView(session.id, video.id)).toMatchObject({
      placementBasisKind: "checked",
      decision: { placementBasisId: metadata!.id },
      conflict: { state: "none" },
    });
  });

  it("deleting the time that set the device's clock leaves the clock unsynced, and undo brings both back", () => {
    // Given: a time seen in the video that set the camera's clock
    const { session, cam, video } = seed();
    const devicesBefore = getSessionView(store, session.id).devices;
    const seenTime = addTimeByHand(video.id, "10:16:20", { syncDevice: true });
    const synced = getSessionView(store, session.id);
    expect(store.getDevice(cam.id).offsetBasis).toBe("manual");
    expect(findDeviceSyncedByTimeEvidence(store, seenTime)?.id).toBe(cam.id);
    // When
    store.history.record("Zeitbeleg gelöscht", () => removeEvidence(store, seenTime.id));
    // Then
    expect(getSessionView(store, session.id).devices).toEqual(devicesBefore);
    // When: undone, then everything is as before
    store.history.undo();
    expect(getSessionView(store, session.id)).toEqual(synced);
  });

  it("deleting the time that set the device's clock is recognised after the session moved to another day", () => {
    // Given: a time seen in the video set the camera's clock; then the date is corrected, and the time moves along
    const { session, cam, video } = seed();
    const seenTime = addTimeByHand(video.id, "10:16:20", { syncDevice: true });
    updateSessionDetails(store, session.id, { plainDateString: "2026-09-16" });
    expect(store.getEvidence(seenTime.id).plainDateTimeMs).toBe(addDays(seenTime.plainDateTimeMs, 2));
    // When
    removeEvidence(store, seenTime.id);
    // Then
    expect(store.getDevice(cam.id)).toMatchObject({ offsetBasis: "unknown", clockOffsetMs: 0 });
  });

  it("deleting a time leaves alone a clock that was set another way since", () => {
    // Given: a time that set the camera's clock, which was then set by hand
    const { cam, video } = seed();
    const seenTime = addTimeByHand(video.id, "10:16:20", { syncDevice: true });
    setDeviceOffsetByHand(store, cam.id, 60_000);
    // When
    removeEvidence(store, seenTime.id);
    // Then
    expect(store.getDevice(cam.id)).toMatchObject({ offsetBasis: "manual", clockOffsetMs: 60_000 });
  });

  it("deleting a time leaves alone the clock another file's time had set to the same offset", () => {
    // Given: a time seen in the first video set the camera's clock, and one in the second says the same to the second
    const { session, cam, video } = seed();
    const secondVideo = store.addSource({
      sessionId: session.id,
      deviceId: cam.id,
      sourceKind: "video",
      fileName: "C2.MP4",
      sha256: fakeSha256(4),
      durationMs: 60_000,
      originalPath: "/x",
      sizeBytes: 1,
      metadata: {},
    });
    const [firstMetadata] = store.listEvidence(session.id).filter((evidence) => evidence.sourceId === video.id);
    store.addEvidence({
      sourceId: secondVideo.id,
      evidenceKind: "metadata",
      clock: "device",
      plainDateTimeMs: firstMetadata!.plainDateTimeMs + 300_000,
      uncertaintyMs: firstMetadata!.uncertaintyMs,
      detail: "Metadaten",
    });
    const settingTime = addTimeByHand(video.id, "10:16:20", { precision: "exact", syncDevice: true });
    const agreeingTime = addTimeByHand(secondVideo.id, "10:21:20", { precision: "exact" });
    const syncedCamera = store.getDevice(cam.id);

    // When
    removeEvidence(store, agreeingTime.id);
    // Then: the first video's time still holds, and so does the clock
    expect(store.getDevice(cam.id)).toEqual(syncedCamera);

    // When: that one goes as well
    removeEvidence(store, settingTime.id);
    // Then
    expect(store.getDevice(cam.id).offsetBasis).toBe("unknown");
  });

  it("of times equally precise the one entered last holds, and deleting it brings the one before back", () => {
    // Given: a photo with a time by hand
    const { session, photo } = seed();
    const getPlainTimeString = () => toPlainTimeString(getSourceView(session.id, photo.id).startPlainDateTimeMs!);
    addTimeByHand(photo.id, "10:40");
    // When: another one is entered, as precise as the first
    const lastTime = addTimeByHand(photo.id, "11:05");
    expect(getPlainTimeString()).toBe("11:05:00");
    // When: it is deleted
    removeEvidence(store, lastTime.id);
    expect(getPlainTimeString()).toBe("10:40:00");
  });

  it("a more precise time still holds when a less precise one is entered after it", () => {
    // Given
    const { session, photo } = seed();
    addTimeByHand(photo.id, "10:40", { precision: "exact" });
    // When
    addTimeByHand(photo.id, "11:05", { precision: "rough" });
    // Then
    expect(toPlainTimeString(getSourceView(session.id, photo.id).startPlainDateTimeMs!)).toBe("10:40:00");
  });

  it("of times equally precise the one entered last still holds after undo and redo, and in a backup", () => {
    // Given: three times by hand, equally precise, and the middle one deleted and brought back
    const { session, photo } = seed();
    const enterTime = (plainTimeString: string) =>
      store.history.record(plainTimeString, () => addTimeByHand(photo.id, plainTimeString));
    const getPlainTimeString = (projectStore: ProjectStore) =>
      toPlainTimeString(
        getSessionView(projectStore, session.id).sources.find((source) => source.id === photo.id)!
          .startPlainDateTimeMs!,
      );
    enterTime("10:40");
    const middleTime = enterTime("11:05");
    enterTime("11:20");
    store.history.record("gelöscht", () => removeEvidence(store, middleTime.id));
    store.history.undo();
    expect(getPlainTimeString(store)).toBe("11:20:00");

    // When: the last one is undone and redone
    store.history.undo();
    expect(getPlainTimeString(store)).toBe("11:05:00");
    store.history.redo();
    // Then
    expect(getPlainTimeString(store)).toBe("11:20:00");

    // When: the project is copied as for a backup, which rewrites every row
    const copyPath = join(folder, "Sicherung.feldspur");
    store.backupTo(copyPath);
    const copiedStore = ProjectStore.open(copyPath);
    // Then
    expect(getPlainTimeString(copiedStore)).toBe("11:20:00");
    copiedStore.close();
  });

  it("says for each anchor how far the clock is off by it alone, when a device has two", () => {
    const { session, audio, video, cam } = seed();
    // Given: two anchors for the camera that disagree by half a second
    const anchorInputs = [
      {
        aSourceId: audio.id,
        aAtMediaPosition: "1:20",
        bSourceId: video.id,
        bAtMediaPosition: "0:20",
        precision: "exact" as const,
        note: "",
      },
      {
        aSourceId: audio.id,
        aAtMediaPosition: "1:40",
        bSourceId: video.id,
        bAtMediaPosition: "40.5",
        precision: "exact" as const,
        note: "",
      },
    ];
    for (const anchorInput of anchorInputs) addManualAnchor(store, anchorInput);

    // When
    const sessionView = getSessionView(store, session.id);

    // Then: the clock follows the first; each anchor says its own offset
    expect(sessionView.devices.find((device) => device.id === cam.id)!.offsetMs).toBe(167_000);
    expect(sessionView.anchors.map((anchor) => anchor.anchorOffsetMs)).toEqual([167_000, 167_500]);
    // And: each says how exactly its points meet, as a value the card of the anchor writes out
    expect(sessionView.anchors.map((anchor) => anchor.uncertaintyMs)).toEqual([1_000, 1_000]);
  });

  it("a manual anchor connects recorder and camera", () => {
    const { session, audio, video, cam } = seed();
    // When: 1:20 in the audio and 0:20 in the video are set as the same moment
    addManualAnchor(store, {
      aSourceId: audio.id,
      aAtMediaPosition: "1:20",
      bSourceId: video.id,
      bAtMediaPosition: "0:20",
      precision: "exact",
      note: "Tür knallt",
    });
    // Then: the camera is off by 2:47, and the anchor names its two points
    const sessionView = getSessionView(store, session.id);
    expect(sessionView.devices.find((device) => device.id === cam.id)!.offsetMs).toBe(167_000);
    expect(sessionView.anchors).toEqual([
      expect.objectContaining({
        kind: "manual",
        a: { sourceId: audio.id, atMediaMs: 80_000 },
        b: { sourceId: video.id, atMediaMs: 20_000 },
        note: "Tür knallt",
        conflictDifferenceMs: null,
      }),
    ]);
    // When: an anchor connects the same source twice, the app rejects it
    expect(() =>
      addManualAnchor(store, {
        aSourceId: audio.id,
        aAtMediaPosition: "0",
        bSourceId: audio.id,
        bAtMediaPosition: "1",
        precision: "exact",
        note: "",
      }),
    ).toThrow("main/anchors.anchorSameSource");
  });
});

describe("Fine alignment", () => {
  it("replaces an anchor with a finely adjusted one with milliseconds", () => {
    const { session, cam, audio, video } = seed();
    // Given: a manual anchor on whole seconds
    addManualAnchor(store, {
      aSourceId: audio.id,
      aAtMediaPosition: "1:20",
      bSourceId: video.id,
      bAtMediaPosition: "0:20",
      precision: "exact",
      note: "",
    });
    const old = getSessionView(store, session.id).anchors[0]!;
    expect(old.a).toEqual({ sourceId: audio.id, atMediaMs: 80_000 });
    // When: it is replaced by one finely adjusted to milliseconds
    replaceAnchor(store, old.id, {
      aSourceId: audio.id,
      aAtMediaPosition: "80.000",
      bSourceId: video.id,
      bAtMediaPosition: "20.347",
      precision: "exact",
      uncertaintyMs: 20,
      note: "Feinabgleich",
    });
    // Then: it stays an anchor, with milliseconds in position and offset
    const sessionView = getSessionView(store, session.id);
    expect(sessionView.anchors).toHaveLength(1);
    expect(sessionView.anchors[0]!.b.atMediaMs).toBe(20_347);
    expect(store.listAnchors(session.id)[0]!.uncertaintyMs).toBe(20);
    expect(sessionView.devices.find((device) => device.id === cam.id)!.offsetMs).toBe(167_000 + 347);
  });

  it("leaves the clock with the anchor it follows when a device has several and one only gets another place", () => {
    const { session, cam, audio, video } = seed();
    // Given: a camera whose clock drifts; the first anchor sets it, the second disagrees by 40 ms
    const setAnchor = (aAtMediaPosition: string, bAtMediaPosition: string) =>
      addManualAnchor(store, {
        aSourceId: audio.id,
        aAtMediaPosition,
        bSourceId: video.id,
        bAtMediaPosition,
        precision: "exact",
        uncertaintyMs: 20,
        note: "",
      });
    setAnchor("70.000", "10.000");
    setAnchor("110.000", "50.040");
    const getCameraOffsetMs = () =>
      getSessionView(store, session.id).devices.find((device) => device.id === cam.id)!.offsetMs;
    const offsetMs = getCameraOffsetMs();
    const firstAnchor = getSessionView(store, session.id).anchors[0]!;

    // When: the first anchor ties both recordings five seconds later
    store.history.record("Anker geändert", () =>
      replaceAnchor(store, firstAnchor.id, {
        aSourceId: audio.id,
        aAtMediaPosition: "75.000",
        bSourceId: video.id,
        bAtMediaPosition: "15.000",
        precision: "exact",
        uncertaintyMs: 20,
        note: "",
      }),
    );

    // Then: the clock is off by the very same, and the anchor is the same one
    expect(getCameraOffsetMs()).toBe(offsetMs);
    expect(getSessionView(store, session.id).anchors[0]).toMatchObject({
      id: firstAnchor.id,
      a: { atMediaMs: 75_000 },
      b: { atMediaMs: 15_000 },
      anchorOffsetMs: offsetMs,
    });

    // When: undone, then everything is as before
    store.history.undo();
    expect(getSessionView(store, session.id).anchors[0]).toEqual(firstAnchor);
  });

  it("an adjusted suggestion settles the device's other suggestions", () => {
    const { session, audio, video } = seed();
    // Given: two sharp sound suggestions between audio and video
    store.replaceProposedAnchors(session.id, [
      {
        sessionId: session.id,
        kind: "sharp-sound",
        a: { sourceId: audio.id, atMediaMs: 80_000 },
        b: { sourceId: video.id, atMediaMs: 20_000 },
        uncertaintyMs: 20,
        note: "",
      },
      {
        sessionId: session.id,
        kind: "sharp-sound",
        a: { sourceId: audio.id, atMediaMs: 90_000 },
        b: { sourceId: video.id, atMediaMs: 30_100 },
        uncertaintyMs: 20,
        note: "",
      },
    ]);
    const [firstProposal] = getSessionView(store, session.id).proposals;
    // When: the first one is accepted finely adjusted
    replaceAnchor(store, firstProposal!.anchorId, {
      aSourceId: audio.id,
      aAtMediaPosition: "80",
      bSourceId: video.id,
      bAtMediaPosition: "20.010",
      precision: "exact",
      uncertaintyMs: 20,
      note: "",
    });
    // Then: the second one is settled too
    const sessionView = getSessionView(store, session.id);
    expect(sessionView.proposals).toHaveLength(0);
    expect(sessionView.anchors).toHaveLength(1);
  });
});

describe("volume", () => {
  it("stores the setting and shows the applicable gain", () => {
    const { session, audio, photo } = seed();
    // Given: the audio is set to automatic, a photo has no volume
    expect(getSourceView(session.id, audio.id).volume).toMatchObject({
      volumeSetting: { volumeMode: "auto", isVolumeCompressed: true },
      appliedGainDb: 0,
      isVolumeLevelMeasured: false,
    });
    expect(getSourceView(session.id, photo.id).volume).toBeNull();
    // When: 55 dB is set by hand, at most 40 apply
    setVolumeSetting(store, audio.id, { volumeMode: "manual", volumeManualGainDb: 55, isVolumeCompressed: false });
    expect(getSourceView(session.id, audio.id).volume).toMatchObject({
      volumeSetting: { volumeMode: "manual", volumeManualGainDb: 40, isVolumeCompressed: false },
      appliedGainDb: 40,
    });
    // When: a photo is to get a volume setting, the app rejects it
    expect(() =>
      setVolumeSetting(store, photo.id, { volumeMode: "auto", volumeManualGainDb: 0, isVolumeCompressed: true }),
    ).toThrow("main/edits.noSound");
  });

  it("automatic: by the measured volume level, old analyses are recomputed", () => {
    const { session, audio } = seed();
    // Given: an analysis from an older version, without level, envelope −38 dBFS (1 byte per value)
    const byte = Math.round(((-38 + 100) / 100) * 250);
    store.saveAudioAnalysis({
      sourceId: audio.id,
      envelope: new Uint8Array(500).fill(byte),
      envelopeRate: 100,
      noiseFloorDb: -60,
      idle: [],
      loudInIdle: [],
      version: 1,
      analyzedAt: new Date().toISOString(),
    });
    // Then: the volume level counts as measured, and the gain brings it to −20 dB
    const volume = getSourceView(session.id, audio.id).volume!;
    expect(volume.isVolumeLevelMeasured).toBe(true);
    expect(volume.volumeLevelDb).toBeCloseTo(-38, 0);
    expect(volume.appliedGainDb).toBeCloseTo(18, 0);
    expect(store.listAudioAnalyses(session.id)[0]!.volumeLevelDb).toBeCloseTo(-38, 0);
  });
});

describe("Deciding a contradiction", () => {
  const getPlainDateTimeMsAt = (hours: number, minutes: number, seconds = 0) =>
    Date.UTC(2026, 8, 14, hours, minutes, seconds);
  /** Photo on the recorder device (reference): EXIF 10:32:07, file name 10:45 (to the minute). */
  function seedConflicted() {
    const seeded = seed();
    const rec = store.listDevices(seeded.session.id).find((device) => device.isReference)!;
    const addPhoto = (number: number) => {
      const source = store.addSource({
        sessionId: seeded.session.id,
        deviceId: rec.id,
        sourceKind: "photo",
        fileName: `IMG_${number}.jpg`,
        sha256: fakeSha256(100 + number),
        durationMs: null,
        originalPath: "/x",
        sizeBytes: 1,
        metadata: {},
      });
      const exif = store.addEvidence({
        sourceId: source.id,
        evidenceKind: "metadata",
        clock: "device",
        plainDateTimeMs: getPlainDateTimeMsAt(10, 32, 7 + number),
        uncertaintyMs: 1000,
        detail: "EXIF DateTimeOriginal",
      });
      const name = store.addEvidence({
        sourceId: source.id,
        evidenceKind: "filename",
        clock: "device",
        plainDateTimeMs: getPlainDateTimeMsAt(10, 45, 30),
        uncertaintyMs: 30_000,
        detail: "Dateiname",
      });
      return { src: source, exif, name };
    };
    return { ...seeded, mk: addPhoto };
  }

  it("confirm the evidence used: certain, traceable, also after reopening", () => {
    const { session, mk } = seedConflicted();
    const { src, exif } = mk(0);
    // Given: a photo whose EXIF time and file name strongly contradict each other
    const before = getSourceView(session.id, src.id);
    expect(before.placementStatus).toBe("check");
    expect(before.conflict).toMatchObject({ state: "open", severity: "strong" });
    // When: the EXIF time is confirmed with a reason
    decidePlacement(store, {
      sourceId: src.id,
      evidenceId: exif.id,
      expectedStartPlainDateTimeMs: before.startPlainDateTimeMs!,
      reason: "umbenannt",
    });
    // Then: the position is certain and the decision including the reason can be read
    const after = getSourceView(session.id, src.id);
    expect(after.placementStatus).toBe("ok");
    expect(after.conflict.state).toBe("decided");
    expect(after.decision).toMatchObject({
      reason: "umbenannt",
      placementBasisKind: "metadata",
      placementBasisId: exif.id,
    });
    expect(store.getEvidence(after.decision!.evidenceId).detail).toBe(
      "Entschieden: Metadaten gelten (10:32:07). Dateiname weicht ab (+13:23). Begründung: umbenannt",
    );

    // When: the project is reopened, the decision still applies
    const path = store.path;
    store.close();
    store = ProjectStore.open(path);
    const sourceAfterReopening = getSourceView(session.id, src.id);
    expect(sourceAfterReopening.conflict.state).toBe("decided");
    expect(sourceAfterReopening.decision?.reason).toBe("umbenannt");
  });

  it("choose other evidence: the source moves and takes over its precision", () => {
    const { session, mk } = seedConflicted();
    const { src, name } = mk(0);
    const before = getSourceView(session.id, src.id);
    // When: the file name is chosen in the conflict
    decidePlacement(store, {
      sourceId: src.id,
      evidenceId: name.id,
      expectedStartPlainDateTimeMs: before.startPlainDateTimeMs!,
      reason: "",
    });
    // Then: the photo moves to 10:45:30, only exact to the minute, and counts as resolved
    const after = getSourceView(session.id, src.id);
    expect(toPlainTimeString(after.startPlainDateTimeMs!)).toBe("10:45:30");
    expect(after.uncertaintyMs).toBe(30_000);
    expect(after.placementStatus).toBe("ok");
    expect(store.getEvidence(after.decision!.evidenceId).detail).toContain("Dateiname gilt");
  });

  it("new contradicting evidence: check the decision again", () => {
    const { session, mk } = seedConflicted();
    const { src, exif } = mk(0);
    // Given: the conflict is resolved in favour of the EXIF time
    decidePlacement(store, {
      sourceId: src.id,
      evidenceId: exif.id,
      expectedStartPlainDateTimeMs: getSourceView(session.id, src.id).startPlainDateTimeMs!,
      reason: "",
    });
    // When: an announced time is added that contradicts again
    store.addEvidence({
      sourceId: src.id,
      evidenceKind: "spoken",
      clock: "reference",
      plainDateTimeMs: getPlainDateTimeMsAt(10, 31, 10),
      uncertaintyMs: 1000,
      detail: "angesagt",
    });
    // Then: the decision needs checking again
    const result = getSourceView(session.id, src.id);
    expect(result.placementStatus).toBe("check");
    expect(result.conflict.state).toBe("stale");
  });

  it("a decision looked at anew replaces the earlier one; taking it back leaves the contradiction open", () => {
    const { session, mk } = seedConflicted();
    const { src, exif } = mk(0);
    // Given: a decision for the EXIF time, then an announced time that contradicts it
    decidePlacement(store, {
      sourceId: src.id,
      evidenceId: exif.id,
      expectedStartPlainDateTimeMs: getSourceView(session.id, src.id).startPlainDateTimeMs!,
      reason: "alt",
    });
    const spoken = store.addEvidence({
      sourceId: src.id,
      evidenceKind: "spoken",
      clock: "reference",
      plainDateTimeMs: getPlainDateTimeMsAt(10, 31, 10),
      uncertaintyMs: 1000,
      detail: "angesagt",
    });
    const stale = getSourceView(session.id, src.id);
    expect(stale.conflict.state).toBe("stale");
    // When: the announced time is chosen in a new decision
    decidePlacement(store, {
      sourceId: src.id,
      evidenceId: spoken.id,
      expectedStartPlainDateTimeMs: stale.startPlainDateTimeMs!,
      reason: "neu",
    });
    // Then: only the new decision is stored, and it applies
    const checked = store.listEvidence(session.id).filter((evidence) => evidence.evidenceKind === "checked");
    expect(checked).toHaveLength(1);
    const decided = getSourceView(session.id, src.id);
    expect(decided.conflict.state).toBe("decided");
    expect(decided.decision).toMatchObject({
      reason: "neu",
      placementBasisKind: "spoken",
      placementBasisId: spoken.id,
    });
    expect(toPlainTimeString(decided.startPlainDateTimeMs!)).toBe("10:31:10");
    // When: it is taken back, the earlier decision does not come back: the contradiction is open
    store.deleteEvidence(decided.decision!.evidenceId);
    const takenBack = getSourceView(session.id, src.id);
    expect(takenBack.decision).toBeNull();
    expect(takenBack.conflict.state).toBe("open");
  });

  it("a moved position is not resolved", () => {
    const { session, mk } = seedConflicted();
    const { src, exif } = mk(0);
    const start = getSourceView(session.id, src.id).startPlainDateTimeMs!;
    // When: the position has moved in the meantime, the app rejects the decision
    expect(() =>
      decidePlacement(store, {
        sourceId: src.id,
        evidenceId: exif.id,
        expectedStartPlainDateTimeMs: start + 1,
        reason: "",
      }),
    ).toThrow("main/decisions.placementChanged");
    expect(getSourceView(session.id, src.id).decision).toBeNull();
  });

  it("similar conflicts of one device form a group and can be resolved at once", () => {
    const { session, mk } = seedConflicted();
    // Given: three photos from the same device with the same conflict
    const ids = [0, 1, 2].map((photoNumber) => mk(photoNumber).src.id);
    // Then: they form a group
    const sessionView = getSessionView(store, session.id);
    expect(sessionView.conflictGroups).toHaveLength(1);
    expect(sessionView.conflictGroups[0]).toMatchObject({
      placementBasisKind: "metadata",
      otherEvidenceKind: "filename",
      sourceIds: ids,
    });
    // When: the group is resolved at once, all three are resolved
    decideMany(store, { sourceIds: ids, evidenceKind: "metadata", reason: "Kamera benennt beim Kopieren um" });
    const after = getSessionView(store, session.id);
    expect(after.conflictGroups).toHaveLength(0);
    for (const id of ids) expect(getSourceView(session.id, id).conflict.state).toBe("decided");
  });
});

describe("checking times of day", () => {
  it.each`
    input           | plainTimeString
    ${"9:05"}       | ${"09:05:00"}
    ${" 23.59.59 "} | ${"23:59:59"}
    ${"00:00"}      | ${"00:00:00"}
  `("reads “$input” as $plainTimeString", ({ input, plainTimeString }) => {
    expect(parsePlainTimeString(input).toString()).toBe(plainTimeString);
  });

  it.each`
    input
    ${"99:99"}
    ${"24:00"}
    ${"12:60"}
    ${"12:30:60"}
    ${"abc"}
  `("rejects “$input” and names the input and the expected form", ({ input }) => {
    expect(() => parsePlainTimeString(input)).toThrow(
      expect.objectContaining({
        code: "main/typed-times.plainTimeInvalid",
        params: { given: input, format: "hh:mm[:ss]" },
      }),
    );
  });

  it("allows no seconds for noted-at times", () => {
    expect(parsePlainTimeString("10:15", { seconds: false }).toString()).toBe("10:15:00");
    // When: a noted-at time has seconds, the app rejects it, pointing to hh:mm
    expect(() => parsePlainTimeString("10:15:30", { seconds: false })).toThrow(
      expect.objectContaining({
        code: "main/typed-times.plainTimeInvalid",
        params: { given: "10:15:30", format: "hh:mm" },
      }),
    );
    expect(() => parsePlainTimeString("99:99", { seconds: false })).toThrow(
      expect.objectContaining({
        code: "main/typed-times.plainTimeInvalid",
        params: { given: "99:99", format: "hh:mm" },
      }),
    );
  });
});

describe("accept all unambiguous suggestions", () => {
  it("the most confident per device, without errors and as one history step", () => {
    const { session, cam, audio, video } = seed();
    // Given: two suggestions for two clips of the same camera, one weak, one strong
    const video2 = store.addSource({
      sessionId: session.id,
      deviceId: cam.id,
      originalPath: "/x",
      sizeBytes: 1,
      metadata: {},
      sourceKind: "video",
      fileName: "C2.MP4",
      sha256: fakeSha256(4),
      durationMs: 60_000,
    });
    const createProposal = (sourceId: string, confidence: number) => ({
      sessionId: session.id,
      kind: "sharp-sound" as const,
      a: { sourceId: audio.id, atMediaMs: 20_000 },
      b: { sourceId, atMediaMs: 0 },
      confidence,
    });
    const [weak, strong] = store.replaceProposedAnchors(session.id, [
      createProposal(video.id, 0.6),
      createProposal(video2.id, 0.9),
    ]);
    const before = store.history.getState().serial;

    // When: all are accepted, plus one that does not exist
    const recordedCount = store.history.record("2 Vorschläge übernommen", () =>
      confirmAnchors(store, session.id, [weak!.id, strong!.id, "does-not-exist"]),
    );

    // Then: only the strong one applies, in one history step
    expect(recordedCount).toBe(1);
    const anchors = store.listAnchors(session.id);
    expect(anchors.map((anchor) => [anchor.id, anchor.proposed])).toEqual([[strong!.id, false]]);
    expect(store.history.getState().serial).toBe(before + 1);
    // When: undone, both are suggestions again
    expect(store.history.undo()).toBe("2 Vorschläge übernommen");
    expect(store.listAnchors(session.id).filter((anchor) => anchor.proposed)).toHaveLength(2);
  });

  it("keeps how many sharp sounds matched when a suggestion is accepted, undone and redone", () => {
    const { session, audio, video } = seed();
    // Given: a sharp sound suggestion on which three sharp sounds agree, without a note
    const [proposal] = store.replaceProposedAnchors(session.id, [
      {
        sessionId: session.id,
        kind: "sharp-sound",
        a: { sourceId: audio.id, atMediaMs: 20_000 },
        b: { sourceId: video.id, atMediaMs: 0 },
        confidence: 0.9,
        matchingSharpSoundCount: 3,
      },
    ]);
    const getStoredAnchor = () =>
      store
        .listAnchors(session.id)
        .map(({ proposed, note, matchingSharpSoundCount }) => ({ proposed, note, matchingSharpSoundCount }));

    // When: it is accepted
    store.history.record("Vorschlag übernommen", () => confirmAnchors(store, session.id, [proposal!.id]));
    // Then: the anchor counts and keeps the number
    expect(getStoredAnchor()).toEqual([{ proposed: false, note: "", matchingSharpSoundCount: 3 }]);
    // And: the view of the session hands the number to the card of the anchor
    expect(getSessionView(store, session.id).anchors.map((anchor) => anchor.matchingSharpSoundCount)).toEqual([3]);

    // When: undone, it is a suggestion again with the number
    store.history.undo();
    expect(getStoredAnchor()).toEqual([{ proposed: true, note: "", matchingSharpSoundCount: 3 }]);
    // When: redone, it is accepted again with the number
    store.history.redo();
    expect(getStoredAnchor()).toEqual([{ proposed: false, note: "", matchingSharpSoundCount: 3 }]);
  });

  it("chooses the highest confidence per device, suggestions without a device count individually", () => {
    expect(
      // Given: two suggestions from the camera, one from the phone without confidence, two without a device
      pickBestPerDevice([
        { id: "a", deviceId: "cam", confidence: 0.6 },
        { id: "b", deviceId: "cam", confidence: 0.8 },
        { id: "c", deviceId: "phone", confidence: null },
        { id: "d", deviceId: null, confidence: 0.7 },
        { id: "e", deviceId: null, confidence: 0.7 },
      ]),
    ).toEqual(["b", "c", "d", "e"]);
  });
});

describe("session past midnight (issue #152)", () => {
  const getPlainDateTimeMsAt = (day: number, hours: number, minutes: number, sec = 0) =>
    Date.UTC(2026, 8, day, hours, minutes, sec);

  it("assigns times of day without a date to the day that fits the recordings", () => {
    // When: the recordings run past midnight, the day that fits them applies
    const night = {
      startPlainDateTimeMs: getPlainDateTimeMsAt(14, 23, 55),
      endPlainDateTimeMs: getPlainDateTimeMsAt(15, 0, 5),
    };
    expect(parsePlainTimeStringNear("2026-09-14", "00:02", night)).toBe(getPlainDateTimeMsAt(15, 0, 2));
    expect(parsePlainTimeStringNear("2026-09-14", "23:58", night)).toBe(getPlainDateTimeMsAt(14, 23, 58));
    // When: the old day is still announced at a point shortly after midnight, the old day applies
    const point = {
      startPlainDateTimeMs: getPlainDateTimeMsAt(15, 0, 0, 5),
      endPlainDateTimeMs: getPlainDateTimeMsAt(15, 0, 0, 5),
    };
    expect(parsePlainTimeStringNear("2026-09-14", "23:59:50", point)).toBe(getPlainDateTimeMsAt(14, 23, 59, 50));
    expect(parsePlainTimeStringNear("2026-09-14", "00:03:10", point)).toBe(getPlainDateTimeMsAt(15, 0, 3, 10));
    // When: the recordings do not run past midnight, the session day stays, even far off
    const day = {
      startPlainDateTimeMs: getPlainDateTimeMsAt(14, 8, 0),
      endPlainDateTimeMs: getPlainDateTimeMsAt(14, 9, 0),
    };
    expect(parsePlainTimeStringNear("2026-09-14", "21:00", day)).toBe(getPlainDateTimeMsAt(14, 21, 0));
    expect(parsePlainTimeStringNear("2026-09-14", "00:30", day)).toBe(getPlainDateTimeMsAt(14, 0, 30));
    expect(parsePlainTimeStringNear("2026-09-14", "00:30", null)).toBe(getPlainDateTimeMsAt(14, 0, 30));
  });

  it("noted-at time and announced time after midnight land on the next day", () => {
    // Given: a session on 14 Sep, audio from 23:55, video from 0:03 the next day, one diary page
    const session = store.addSession({ title: "Nacht", date: "2026-09-14", place: "", extra: {} });
    const rec = store.addDevice({ sessionId: session.id, label: "Rekorder" });
    const cam = store.addDevice({ sessionId: session.id, label: "Kamera" });
    const base = { sessionId: session.id, originalPath: "/x", sizeBytes: 1, metadata: {} };
    const audio = store.addSource({
      ...base,
      deviceId: rec.id,
      sourceKind: "audio",
      fileName: "REC.m4a",
      sha256: fakeSha256(11),
      durationMs: 600_000,
    });
    const video = store.addSource({
      ...base,
      deviceId: cam.id,
      sourceKind: "video",
      fileName: "C2.MP4",
      sha256: fakeSha256(12),
      durationMs: 60_000,
    });
    const page = store.addSource({
      ...base,
      deviceId: null,
      sourceKind: "diary",
      fileName: "S01.jpg",
      sha256: fakeSha256(13),
      durationMs: null,
    });
    const evidence = {
      evidenceKind: "metadata" as const,
      clock: "device" as const,
      uncertaintyMs: 1000,
      detail: "Metadaten",
    };
    store.addEvidence({ ...evidence, sourceId: audio.id, plainDateTimeMs: getPlainDateTimeMsAt(14, 23, 55) });
    store.addEvidence({ ...evidence, sourceId: video.id, plainDateTimeMs: getPlainDateTimeMsAt(15, 0, 3) });

    // When: an entry is noted at 00:02, then on the next day
    const diaryEntry = createDiaryEntry(store, page.id, { x: 0, y: 0, width: 1, height: 1 }).diaryEntry.id;
    patchDiaryEntry(store, diaryEntry, { notedAtPlainTimeString: "00:02" });
    expect(store.getDiaryEntry(diaryEntry).notedAtPlainDateTimeMs).toBe(getPlainDateTimeMsAt(15, 0, 2));

    // When: 00:03:10 is announced in the video, the same, without a conflict
    addTimeEvidence(store, {
      sourceId: video.id,
      evidenceKind: "spoken",
      plainTimeString: "00:03:10",
      atMediaPosition: "0:10",
      precision: "exact",
      note: "",
    });
    const spoken = store.listEvidence(session.id).find((storedEvidence) => storedEvidence.evidenceKind === "spoken")!;
    expect(spoken.plainDateTimeMs).toBe(getPlainDateTimeMsAt(15, 0, 3, 10));
    const placed = resolveTimeline(store.loadResolveInput(session.id)).placements.get(video.id)!;
    expect(placed.startPlainDateTimeMs).toBe(getPlainDateTimeMsAt(15, 0, 3));
    expect(placed.conflicts).toEqual([]);
  });
});

describe("what the view says about the clock of a position", () => {
  const getPlainDateTimeMsAt = (hours: number, minutes: number, seconds = 0) =>
    Date.UTC(2026, 8, 14, hours, minutes, seconds);

  it("a file that lies by its device's clock says so, and what the clock showed", () => {
    const { session, video } = seed();
    // Then: the camera's video is placed by the camera's clock, which showed 10:18:47 at its start
    expect(getSourceView(session.id, video.id)).toMatchObject({
      placementClock: "device",
      deviceClockStartPlainDateTimeMs: getPlainDateTimeMsAt(10, 18, 47),
    });
  });

  it("a file placed by a time typed by hand lies by true time and still says what its device's clock showed", () => {
    // Given: the video gets 10:30 by hand, for itself alone
    const { session, video } = seed();
    addTimeEvidence(store, {
      sourceId: video.id,
      evidenceKind: "manual",
      plainTimeString: "10:30",
      atMediaPosition: "",
      precision: "exact",
      note: "",
    });
    // Then: it is at 10:30 by true time, while the camera's clock showed 10:18:47
    expect(getSourceView(session.id, video.id)).toMatchObject({
      startPlainDateTimeMs: getPlainDateTimeMsAt(10, 30),
      placementClock: "reference",
      deviceClockStartPlainDateTimeMs: getPlainDateTimeMsAt(10, 18, 47),
    });
  });

  it("a file without any time has neither", () => {
    const { session, photo } = seed();
    expect(getSourceView(session.id, photo.id)).toMatchObject({
      placementClock: null,
      deviceClockStartPlainDateTimeMs: null,
    });
  });
});

describe("the offset the UI shows while a time is typed for an anchor", () => {
  /** A camera (not the reference) with one file whose own clock showed `deviceClockPlainDateTimeMs` at its start. */
  function seedCameraFile(
    sourceKind: "photo" | "video",
    deviceClockPlainDateTimeMs: number,
    ownPlainTimeString: string,
  ) {
    const session = store.addSession({ title: "Nachtmarkt", date: "2026-09-14", place: "", extra: {} });
    const camera = store.addDevice({ sessionId: session.id, label: "Kamera" });
    const file = store.addSource({
      sessionId: session.id,
      deviceId: camera.id,
      originalPath: "/x",
      sizeBytes: 1,
      metadata: {},
      sourceKind,
      fileName: sourceKind === "photo" ? "IMG.jpg" : "C1.MP4",
      sha256: fakeSha256(7),
      durationMs: sourceKind === "photo" ? null : 60_000,
    });
    store.addEvidence({
      sourceId: file.id,
      evidenceKind: "metadata",
      clock: "device",
      plainDateTimeMs: deviceClockPlainDateTimeMs,
      uncertaintyMs: 1000,
      detail: "Metadaten",
    });
    // A time typed by hand earlier places the file by itself, away from what its device's clock showed.
    if (ownPlainTimeString)
      addTimeEvidence(store, {
        sourceId: file.id,
        evidenceKind: "manual",
        plainTimeString: ownPlainTimeString,
        atMediaPosition: "",
        precision: "exact",
        note: "",
      });
    return { session, camera, file };
  }

  const getPlainDateTimeMsOn = (day: number, hours: number, minutes: number, seconds = 0) =>
    Date.UTC(2026, 8, day, hours, minutes, seconds);

  it.each`
    sourceKind | observedTimeSense | deviceClockPlainDateTimeMs              | ownPlainTimeString | observedPlainTimeString | case
    ${"photo"} | ${"seen"}         | ${getPlainDateTimeMsOn(12, 10, 19, 44)} | ${""}              | ${"10:20:47"}           | ${"a clock two days behind"}
    ${"video"} | ${"seen"}         | ${getPlainDateTimeMsOn(12, 10, 19, 44)} | ${""}              | ${"10:20:47"}           | ${"a recording of a clock two days behind"}
    ${"photo"} | ${"seen"}         | ${getPlainDateTimeMsOn(14, 23, 50)}     | ${"00:10"}         | ${"23:55"}              | ${"a file placed after midnight by a time of its own"}
    ${"photo"} | ${"seen"}         | ${getPlainDateTimeMsOn(14, 11, 0)}      | ${"23:30"}         | ${"11:05"}              | ${"a file placed half a day away by a time of its own"}
  `(
    "is the one the view shows after setting, for $case",
    ({ sourceKind, observedTimeSense, deviceClockPlainDateTimeMs, ownPlainTimeString, observedPlainTimeString }) => {
      // Given
      const { session, camera, file } = seedCameraFile(sourceKind, deviceClockPlainDateTimeMs, ownPlainTimeString);
      const deviceClockPoint = { source: getSourceView(session.id, file.id), atMediaMs: 0 };

      // When: the UI works out the offset while the time is typed, then sets it
      const shownOffsetMs = getAnchorOffsetMsFromObservedTime(
        deviceClockPoint,
        getSessionView(store, session.id),
        observedPlainTimeString,
      );
      const timeEvidenceInput = createObservedTimeEvidenceInput(
        deviceClockPoint,
        observedTimeSense,
        observedPlainTimeString,
        "exact",
        "",
      );
      addTimeEvidence(store, timeEvidenceInput);

      // Then: the device's clock is off by exactly that
      const device = getSessionView(store, session.id).allDevices.find((deviceView) => deviceView.id === camera.id)!;
      expect(device.offsetMs).toBe(shownOffsetMs);
    },
  );

  it.each`
    observedTimeSense | expectedEvidenceKind | expectedDetail
    ${"seen"}         | ${"manual"}          | ${"Von Hand bei 12.000, abgelesen"}
    ${"heard"}        | ${"spoken"}          | ${"Angesagt bei 12.000"}
  `(
    "records a time $observedTimeSense in a video as $expectedEvidenceKind",
    ({ observedTimeSense, expectedEvidenceKind, expectedDetail }) => {
      // Given
      const { session, file } = seedCameraFile("video", Date.UTC(2026, 8, 14, 10, 19, 44), "");
      const deviceClockPoint = { source: getSourceView(session.id, file.id), atMediaMs: 12_000 };

      // When
      addTimeEvidence(
        store,
        createObservedTimeEvidenceInput(deviceClockPoint, observedTimeSense, "10:20", "exact", ""),
      );

      // Then: the file's evidence says what the time was
      const evidence = store
        .listEvidence(session.id)
        .find((storedEvidence) => storedEvidence.sourceId === file.id && storedEvidence.evidenceKind !== "metadata")!;
      expect(evidence).toMatchObject({ evidenceKind: expectedEvidenceKind, atMediaMs: 12_000, detail: expectedDetail });
    },
  );
});

/** Made-up session: recorder (reference, 10:15), camera with a wrong clock, a photo without time. */
function seed() {
  const session = store.addSession({ title: "Testmarkt", date: "2026-09-14", place: "", extra: {} });
  const rec = store.addDevice({
    sessionId: session.id,
    label: "Rekorder",
    isReference: true,
    offsetBasis: "reference",
  });
  const cam = store.addDevice({ sessionId: session.id, label: "Kamera" });
  const misc = store.addDevice({ sessionId: session.id, label: "Fotos" });
  const base = { sessionId: session.id, originalPath: "/x", sizeBytes: 1, metadata: {} };
  const audio = store.addSource({
    ...base,
    deviceId: rec.id,
    sourceKind: "audio",
    fileName: "REC.m4a",
    sha256: fakeSha256(1),
    durationMs: 600_000,
  });
  const video = store.addSource({
    ...base,
    deviceId: cam.id,
    sourceKind: "video",
    fileName: "C1.MP4",
    sha256: fakeSha256(2),
    durationMs: 60_000,
  });
  const photo = store.addSource({
    ...base,
    deviceId: misc.id,
    sourceKind: "photo",
    fileName: "scan.jpg",
    sha256: fakeSha256(3),
    durationMs: null,
  });
  const getPlainDateTimeMsAt = (hours: number, minutes: number, seconds = 0) =>
    Date.UTC(2026, 8, 14, hours, minutes, seconds);
  store.addEvidence({
    sourceId: audio.id,
    evidenceKind: "metadata",
    clock: "device",
    plainDateTimeMs: getPlainDateTimeMsAt(10, 15),
    uncertaintyMs: 1000,
    detail: "Metadaten",
  });
  store.addEvidence({
    sourceId: video.id,
    evidenceKind: "metadata",
    clock: "device",
    plainDateTimeMs: getPlainDateTimeMsAt(10, 18, 47),
    uncertaintyMs: 1000,
    detail: "Metadaten",
  });
  return { session, cam, audio, video, photo };
}

function fakeSha256(seedNumber: number) {
  return seedNumber.toString(16).padStart(64, "0");
}

function getSourceView(sessionId: string, id: string) {
  return getSessionView(store, sessionId).sources.find((source) => source.id === id)!;
}

/** Enters a time by hand at the start of a file and gives the evidence it became. */
function addTimeByHand(
  sourceId: string,
  plainTimeString: string,
  choices: Partial<Pick<TimeEvidenceInput, "precision" | "syncDevice">> = {},
): TimeEvidence {
  const timeByHand = { evidenceKind: "manual", atMediaPosition: "", precision: "approx", note: "" } as const;
  addTimeEvidence(store, { ...timeByHand, ...choices, sourceId, plainTimeString });
  return store
    .listEvidence(store.getSource(sourceId).sessionId)
    .findLast((evidence) => evidence.sourceId === sourceId)!;
}
