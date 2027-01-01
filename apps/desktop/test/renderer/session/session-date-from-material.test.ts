/**
 * The date of a session that follows its material (`FieldSession.isDateFollowingMaterial`, `main/time-evidence/material-date.ts`):
 * a session created without a date takes the day of its earliest placed recording, moves when earlier material comes
 * in, and goes back with undo; once a date is set by hand it stays. A time of day typed on a recording names no day:
 * the date stays open, and once the day is known, the times typed before move along.
 */
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { restoreFromWire } from "@feldspur/core/errors";
import {
  createPlainDateTimeMs,
  toMilliseconds,
  toPlainDateString,
  toPlainTimeString,
  type PlainDateTimeMs,
} from "@feldspur/core/time";
import type { ImportCandidate } from "@feldspur/media";
import { afterAll, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import {
  IPC,
  type HistoryResult,
  type IpcReply,
  type LastPlace,
  type PlaceInProject,
  type ProjectInfo,
  type RecentProject,
  type SessionExportOverview,
  type SessionView,
} from "../../../src/shared/api/index.ts";
import { mockWebContents } from "../../mock-webcontents.ts";

const folder = mkdtempSync(join(tmpdir(), "feldspur-material-date-"));
const electron = vi.hoisted(() => ({ handlers: new Map<string, (...args: unknown[]) => unknown>() }));

let projectCount = 0;
let candidateCount = 0;

vi.mock("electron", () => ({
  app: {
    getPath: () => folder,
    getVersion: () => "0.0.0",
    isPackaged: false,
    getAppPath: () => folder,
    addRecentDocument: () => {},
  },
  ipcMain: {
    on: () => {},
    handle: (channel: string, fn: (...args: unknown[]) => unknown) => electron.handlers.set(channel, fn),
  },
  dialog: {},
  clipboard: {},
  ClipboardItem: class {},
  shell: {},
  powerSaveBlocker: { start: () => 0, stop: () => {}, isStarted: () => false },
}));
/** What reading the files finds when collecting: set by each test instead of reading real files. */
const scanning = vi.hoisted(() => ({ candidates: [] as ImportCandidate[] }));
vi.mock("@feldspur/media", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@feldspur/media")>()),
  scanPaths: async () => scanning.candidates,
}));
const { registerIpc } = await import("../../../src/main/ipc/index.ts");
const { closeStore, openStore } = await import("../../../src/main/project-lifecycle/project-lifecycle.ts");
const { requireStore } = await import("../../../src/main/open-project.ts");
registerIpc();

beforeEach(() => {
  closeStore();
  openStore(join(folder, `Projekt-${++projectCount}.feldspur`), { create: true });
});
afterAll(() => {
  closeStore();
  rmSync(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
});

describe("a session created without a date", () => {
  it("is marked as waiting for its date wherever the UI gets it, until a recording says what day it was", async () => {
    // Given
    const sessionId = await createSessionWithoutDate();
    // Then: the project, the open session and the list of recent projects say that there is no day yet
    expect(await getAwaitingMarks(sessionId)).toEqual({
      inProject: true,
      inSessionView: true,
      isDateInLastPlace: false,
      nothingToExportReason: "nothingTimed",
    });

    // When: a diary entry without a scan is noted at 10:30, a time of day but no day
    await createDiaryEntryNotedAt(sessionId, "10:30");
    // Then: there is something to export, but still no day to name it by
    expect(await getAwaitingMarks(sessionId)).toEqual({
      inProject: true,
      inSessionView: true,
      isDateInLastPlace: false,
      nothingToExportReason: "dateMissing",
    });

    // When
    await collect(sessionId, createRecordingCandidate("Rekorder", createPlainDateTimeMs(2026, 9, 14, 10, 15)));
    // Then
    expect(await getAwaitingMarks(sessionId)).toEqual({
      inProject: false,
      inSessionView: false,
      isDateInLastPlace: true,
      nothingToExportReason: null,
    });
  });

  it("carries the day it was created on and follows its material", async () => {
    const sessionId = await createSessionWithoutDate();
    expect(getSession(sessionId)).toMatchObject({
      date: Temporal.Now.plainDateISO().toString(),
      isDateFollowingMaterial: true,
    });
  });

  it("takes the day of its first collected recording, and an earlier day when earlier material comes in", async () => {
    // Given
    const sessionId = await createSessionWithoutDate();

    // When: a recording from 14 September is collected
    await collect(sessionId, createRecordingCandidate("Rekorder", createPlainDateTimeMs(2026, 9, 14, 10, 15)));
    // Then
    expect(getSession(sessionId).date).toBe("2026-09-14");

    // When: a later one comes in, then an earlier one
    await collect(sessionId, createRecordingCandidate("Rekorder", createPlainDateTimeMs(2026, 9, 15, 9, 0)));
    expect(getSession(sessionId).date).toBe("2026-09-14");
    await collect(sessionId, createRecordingCandidate("Handy", createPlainDateTimeMs(2026, 9, 13, 23, 50)));
    // Then: the date is the day of the earliest recording
    expect(getSession(sessionId).date).toBe("2026-09-13");
    // And: the project lists it with that day
    expect(requireStore().listSessions()).toEqual([expect.objectContaining({ id: sessionId, date: "2026-09-13" })]);
  });

  it("moves its date within the step that moves its earliest recording, so undo and redo take the date along", async () => {
    // Given: a recorder from 14 September, 0:10, and a phone whose recording starts at 8:00 the same day
    const sessionId = await createSessionWithoutDate();
    await collect(
      sessionId,
      createRecordingCandidate("Rekorder", createPlainDateTimeMs(2026, 9, 14, 0, 10)),
      createRecordingCandidate("Handy", createPlainDateTimeMs(2026, 9, 14, 8, 0)),
    );
    const phone = requireStore()
      .listDevices(sessionId)
      .find((device) => device.label === "Handy")!;
    expect(phone.isReference).toBe(false);

    // When: the phone's clock is found to go nine hours ahead, so its recording falls on 13 September
    const sessionView = await call<SessionView>(IPC.setDeviceOffset, phone.id, toMilliseconds({ hours: 9 }));
    // Then: the date is that day, in the reply too
    expect(sessionView.session.date).toBe("2026-09-13");

    // When: undone, then the date is back
    await call<HistoryResult>(IPC.undo, sessionId);
    expect(getSession(sessionId).date).toBe("2026-09-14");
    // When: redone, then it moves again
    await call<HistoryResult>(IPC.redo, sessionId);
    expect(getSession(sessionId).date).toBe("2026-09-13");
  });
});

describe("times typed before any recording is there", () => {
  it("move with the first recording from the day of creation to the day of the material, and then stay", async () => {
    // Given: a session without material, and a diary entry without a scan noted at 10:30
    const sessionId = await createSessionWithoutDate();
    const diaryEntryId = await createDiaryEntryNotedAt(sessionId, "10:30");
    expect(getNotedAt(diaryEntryId)).toBe(`${getSession(sessionId).date} 10:30`);

    // When: a recording from 14 September is collected
    await collect(sessionId, createRecordingCandidate("Rekorder", createPlainDateTimeMs(2026, 9, 14, 10, 15)));
    // Then
    expect(getSession(sessionId).date).toBe("2026-09-14");
    expect(getNotedAt(diaryEntryId)).toBe("2026-09-14 10:30");

    // When: earlier material comes in, so the date moves again, now from a day that was meant
    await collect(sessionId, createRecordingCandidate("Handy", createPlainDateTimeMs(2026, 9, 13, 8, 0)));
    // Then
    expect(getSession(sessionId).date).toBe("2026-09-13");
    expect(getNotedAt(diaryEntryId)).toBe("2026-09-14 10:30");
  });

  it("move when the only file that states a day is switched on again", async () => {
    // Given: a recording whose own time was switched off, and nothing typed but a diary entry's time
    const sessionId = await createSessionWithoutDate();
    await collect(sessionId, createRecordingCandidate("Rekorder", createPlainDateTimeMs(2026, 9, 14, 10, 15)));
    const [readEvidence] = requireStore().listEvidence(sessionId);
    requireStore().setEvidenceEnabled(readEvidence!.id, false);
    requireStore().updateSession(sessionId, { date: "2026-12-01", isDateUnknown: true });
    const diaryEntryId = await createDiaryEntryNotedAt(sessionId, "10:30");

    // When
    await call(IPC.setEvidenceEnabled, readEvidence!.id, true);

    // Then
    expect(getSession(sessionId).date).toBe("2026-09-14");
    expect(getNotedAt(diaryEntryId)).toBe("2026-09-14 10:30");
  });

  it("move when a time on the only file that states a day is deleted", async () => {
    // Given: a time typed on a recording whose own time was switched off, and one in the diary, while the date is unknown
    const sessionId = await createSessionWithoutDate();
    await collect(sessionId, createRecordingCandidate("Rekorder", createPlainDateTimeMs(2026, 9, 14, 10, 15)));
    const [readEvidence] = requireStore().listEvidence(sessionId);
    requireStore().setEvidenceEnabled(readEvidence!.id, false);
    requireStore().updateSession(sessionId, { date: "2026-12-01", isDateUnknown: true });
    await typeTime(readEvidence!.sourceId, "11:05");
    const diaryEntryId = await createDiaryEntryNotedAt(sessionId, "10:30");
    requireStore().setEvidenceEnabled(readEvidence!.id, true);

    // When
    await call(IPC.removeEvidence, findTypedEvidenceId(sessionId));

    // Then
    expect(getSession(sessionId).date).toBe("2026-09-14");
    expect(getNotedAt(diaryEntryId)).toBe("2026-09-14 10:30");
  });

  it("give the date back when the earliest one is deleted, and take it again with undo", async () => {
    // Given: a recording just after midnight, and another one placed by hand just before it
    const sessionId = await createSessionWithoutDate();
    await collect(sessionId, createRecordingCandidate("Rekorder", createPlainDateTimeMs(2026, 9, 14, 0, 10)));
    await collect(sessionId, createRecordingCandidate("Handy", createPlainDateTimeMs(2026, 9, 14, 0, 20)));
    await typeTime(getSourceOfDevice(sessionId, "Handy").id, "23:50");
    expect(getSession(sessionId).date).toBe("2026-09-13");

    // When
    await call(IPC.removeEvidence, findTypedEvidenceId(sessionId));
    // Then: the step says which time went, and the date follows the material that is left
    expect(getSession(sessionId).date).toBe("2026-09-14");
    expect(requireStore().history.getState().undo).toMatch(/^Zeitbeleg gelöscht: .+, 23:50$/);

    // When: undone, then the time and its day are back
    requireStore().history.undo();
    expect(getSession(sessionId).date).toBe("2026-09-13");
    expect(findTypedEvidenceId(sessionId)).toBeDefined();
  });

  it("move when the first recording comes from another session, but not the times typed on it there", async () => {
    // Given: a recording from 14 September with a time typed on it, and a session with nothing but a diary entry
    const fromSessionId = await createSessionWithoutDate("Zoo");
    await collect(fromSessionId, createRecordingCandidate("Rekorder", createPlainDateTimeMs(2026, 9, 14, 10, 15)));
    const [movedSource] = requireStore().listSources(fromSessionId);
    await call(IPC.addTimeEvidence, {
      sourceId: movedSource!.id,
      evidenceKind: "manual",
      plainTimeString: "10:16",
      atMediaPosition: "",
      precision: "approx",
      note: "",
    });
    const toSessionId = await createSessionWithoutDate("Markt");
    const diaryEntryId = await createDiaryEntryNotedAt(toSessionId, "10:30");

    // When
    await call(IPC.moveSourcesToSession, [movedSource!.id], toSessionId);

    // Then
    expect(getSession(toSessionId).date).toBe("2026-09-14");
    expect(getNotedAt(diaryEntryId)).toBe("2026-09-14 10:30");
    const typedEvidence = requireStore()
      .listEvidence(toSessionId)
      .find((evidence) => evidence.evidenceKind === "manual")!;
    expect(formatMinute(typedEvidence.plainDateTimeMs)).toBe("2026-09-14 10:16");
  });
});

describe("a time of day typed on a recording that carries no time of its own", () => {
  it("places the recording, but leaves the date open and the export blocked", async () => {
    // Given: a recording whose file says no time at all
    const sessionId = await createSessionWithoutDate();
    await collect(sessionId, createRecordingCandidate("Rekorder", null));

    // When
    await typeTime(getOnlySource(sessionId).id, "10:15");

    // Then: the recording is at 10:15, yet nobody knows the day
    const sessionView = await call<SessionView>(IPC.getSession, sessionId);
    expect(getPlainTimeStringOf(sessionView, "Rekorder")).toBe("10:15");
    expect(await getAwaitingMarks(sessionId)).toEqual({
      inProject: true,
      inSessionView: true,
      isDateInLastPlace: false,
      nothingToExportReason: "dateMissing",
    });
  });

  it("moves to the day of the first file that states one, with undo and redo", async () => {
    // Given: a time typed on a recording and one noted for a diary entry, both on a day nobody knows
    const sessionId = await createSessionWithoutDate();
    await collect(sessionId, createRecordingCandidate("Rekorder", null));
    await typeTime(getOnlySource(sessionId).id, "10:15");
    const diaryEntryId = await createDiaryEntryNotedAt(sessionId, "10:30");

    // When: a phone recording from 14 September comes in
    await collect(sessionId, createRecordingCandidate("Handy", createPlainDateTimeMs(2026, 9, 14, 10, 40)));
    // Then: everything is on that day, and the typed time is now treated like any other
    expect(getSession(sessionId).date).toBe("2026-09-14");
    expect(getTypedTimes(sessionId)).toEqual([{ typedAt: "2026-09-14 10:15", isDateUnknown: false }]);
    expect(getNotedAt(diaryEntryId)).toBe("2026-09-14 10:30");
    expect((await getAwaitingMarks(sessionId)).nothingToExportReason).toBeNull();
  });

  it("is open again when its day came from a file switched on again, and that is undone", async () => {
    // Given: a recording whose own time was switched off before anyone knew the day, with a time typed on another
    const sessionId = await createSessionWithoutDate();
    await collect(
      sessionId,
      createRecordingCandidate("Rekorder", null),
      createRecordingCandidate("Handy", createPlainDateTimeMs(2026, 9, 14, 10, 40)),
    );
    const readEvidence = requireStore().listEvidence(sessionId)[0]!;
    requireStore().updateSession(sessionId, { date: "2026-12-01", isDateUnknown: true });
    requireStore().setEvidenceEnabled(readEvidence.id, false);
    await typeTime(getSourceOfDevice(sessionId, "Rekorder").id, "10:15");
    expect(getTypedTimes(sessionId)).toEqual([{ typedAt: "2026-12-01 10:15", isDateUnknown: true }]);

    // When
    await call(IPC.setEvidenceEnabled, readEvidence.id, true);
    // Then
    expect(getSession(sessionId).date).toBe("2026-09-14");
    expect(getTypedTimes(sessionId)).toEqual([{ typedAt: "2026-09-14 10:15", isDateUnknown: false }]);

    // When: undone, then redone
    await call<HistoryResult>(IPC.undo, sessionId);
    expect(getTypedTimes(sessionId)).toEqual([{ typedAt: "2026-12-01 10:15", isDateUnknown: true }]);
    expect((await getAwaitingMarks(sessionId)).inProject).toBe(true);
    await call<HistoryResult>(IPC.redo, sessionId);
    expect(getSession(sessionId).date).toBe("2026-09-14");
    expect(getTypedTimes(sessionId)).toEqual([{ typedAt: "2026-09-14 10:15", isDateUnknown: false }]);
  });

  it("counts on the day someone enters, and the date is open again when that is discarded", async () => {
    // Given
    const sessionId = await createSessionWithoutDate();
    await collect(sessionId, createRecordingCandidate("Rekorder", null));
    await typeTime(getOnlySource(sessionId).id, "10:15");

    // When: the date is typed in “Einsatzdaten”
    await call(IPC.updateSession, sessionId, { plainDateString: "2026-09-20" });
    // Then
    expect(getTypedTimes(sessionId)).toEqual([expect.objectContaining({ typedAt: "2026-09-20 10:15" })]);
    expect((await getAwaitingMarks(sessionId)).nothingToExportReason).toBeNull();

    // When: “Änderungen verwerfen”
    await call(IPC.updateSession, sessionId, { isDateFollowingMaterial: true });
    // Then: the typed time does not make 20 September the day of the material
    expect((await getAwaitingMarks(sessionId)).inProject).toBe(true);
  });

  it("keeps the date open when its place is confirmed or carried on to a follow-up recording", async () => {
    // Given: two recordings without a time, the second continuing the first
    const sessionId = await createSessionWithoutDate();
    await collect(sessionId, createRecordingCandidate("Rekorder", null), createRecordingCandidate("Rekorder", null));
    const [first, second] = requireStore().listSources(sessionId);
    await typeTime(first!.id, "10:15");
    const { sources } = await call<SessionView>(IPC.setFollows, second!.id, first!.id);

    // When
    await call(IPC.confirmPlacement, first!.id, sources.find(({ id }) => id === first!.id)!.startPlainDateTimeMs);

    // Then
    expect(getStartPlainDateTimeMsList(await call<SessionView>(IPC.getSession, sessionId))).not.toContain(null);
    expect((await getAwaitingMarks(sessionId)).inProject).toBe(true);
  });

  it("does not turn the day a session was created on into an offset of the device's clock", async () => {
    // Given: a recording with an announced time, whose own time was switched off when nobody knew the day
    const sessionId = await createSessionWithoutDate();
    await collect(sessionId, createRecordingCandidate("Rekorder", createPlainDateTimeMs(2026, 9, 14, 10, 0)));
    await collect(sessionId, createRecordingCandidate("Handy", createPlainDateTimeMs(2026, 9, 14, 11, 0)));
    const store = requireStore();
    store.updateSession(sessionId, { date: "2026-12-01", isDateUnknown: true });
    for (const evidence of store.listEvidence(sessionId)) store.setEvidenceEnabled(evidence.id, false);
    const phoneSource = getSourceOfDevice(sessionId, "Handy");
    await typeTime(phoneSource.id, "11:05", "spoken");
    const phoneEvidence = store.listEvidence(sessionId).find(({ sourceId }) => sourceId === phoneSource.id)!;

    // When
    await call(IPC.setEvidenceEnabled, phoneEvidence.id, true);

    // Then: the phone runs five minutes slow, not eleven weeks fast
    expect(getSession(sessionId).date).toBe("2026-09-14");
    expect(getTypedTimes(sessionId)).toEqual([{ typedAt: "2026-09-14 11:05", isDateUnknown: false }]);
  });

  it("takes the clock it had set along when it is deleted, also after its day became known", async () => {
    // Given: a phone whose clock was set by a time typed while nobody knew the day
    const sessionId = await createSessionWithoutDate();
    await collect(sessionId, createRecordingCandidate("Rekorder", createPlainDateTimeMs(2026, 9, 20, 10, 0)));
    await collect(sessionId, createRecordingCandidate("Handy", createPlainDateTimeMs(2026, 9, 14, 11, 0)));
    const store = requireStore();
    store.updateSession(sessionId, { date: "2026-12-01", isDateUnknown: true });
    for (const evidence of store.listEvidence(sessionId)) store.setEvidenceEnabled(evidence.id, false);
    const phoneSource = getSourceOfDevice(sessionId, "Handy");
    const phoneEvidence = store.listEvidence(sessionId).find(({ sourceId }) => sourceId === phoneSource.id)!;
    // The first time keeps the day open once the phone's own time counts again.
    await typeTime(phoneSource.id, "11:04");
    await call(IPC.setEvidenceEnabled, phoneEvidence.id, true);
    await typeTime(phoneSource.id, "11:05", "manual", { syncDevice: true });
    const settingEvidence = store.listEvidence(sessionId).find(({ raw }) => raw === "11:05")!;
    expect(settingEvidence.isDateUnknown).toBe(true);
    const minutesOff = toMilliseconds({ minutes: -5 });
    expect(store.getDevice(phoneSource.deviceId!)).toMatchObject({ offsetBasis: "manual", clockOffsetMs: minutesOff });

    // When: the recorder says the day, six days after the one the phone's clock showed
    const recorderSource = getSourceOfDevice(sessionId, "Rekorder");
    const recorderEvidence = store.listEvidence(sessionId).find(({ sourceId }) => sourceId === recorderSource.id)!;
    await call(IPC.setEvidenceEnabled, recorderEvidence.id, true);
    // Then: the typed time is on that day, the clock is still set
    expect(getTypedTimes(sessionId)).toContainEqual({ typedAt: "2026-09-20 11:05", isDateUnknown: false });
    expect(store.getDevice(phoneSource.deviceId!)).toMatchObject({ offsetBasis: "manual", clockOffsetMs: minutesOff });

    // When
    await call(IPC.removeEvidence, settingEvidence.id);
    // Then
    expect(store.getDevice(phoneSource.deviceId!)).toMatchObject({ offsetBasis: "unknown", clockOffsetMs: 0 });
  });

  it("moves with its recording into a session whose day is known", async () => {
    // Given
    const fromSessionId = await createSessionWithoutDate("Zoo");
    await collect(fromSessionId, createRecordingCandidate("Rekorder", null));
    await typeTime(getOnlySource(fromSessionId).id, "10:15");
    const toSessionId = await createSessionWithoutDate("Markt");
    await collect(toSessionId, createRecordingCandidate("Handy", createPlainDateTimeMs(2026, 9, 14, 10, 40)));

    // When
    await call(IPC.moveSourcesToSession, [getOnlySource(fromSessionId).id], toSessionId);

    // Then
    expect(getSession(toSessionId).date).toBe("2026-09-14");
    expect(getTypedTimes(toSessionId)).toEqual([{ typedAt: "2026-09-14 10:15", isDateUnknown: false }]);
  });

  it("stays open in a new session made for it, but keeps the day someone entered for the session it leaves", async () => {
    // Given: two sessions, each with a time typed on a recording without one; the second one's date is then typed
    const openSessionId = await createSessionWithoutDate("Zoo");
    await collect(openSessionId, createRecordingCandidate("Rekorder", null));
    await typeTime(getOnlySource(openSessionId).id, "10:15");
    const datedSessionId = await createSessionWithoutDate("Markt");
    await collect(datedSessionId, createRecordingCandidate("Rekorder", null));
    await typeTime(getOnlySource(datedSessionId).id, "11:20");
    await call(IPC.updateSession, datedSessionId, { plainDateString: "2026-09-20" });

    // When
    await call(IPC.moveSourcesToSession, [getOnlySource(openSessionId).id], { newTitle: "Zoo, zweiter Teil" });
    await call(IPC.moveSourcesToSession, [getOnlySource(datedSessionId).id], { newTitle: "Markt, zweiter Teil" });

    // Then
    const { sessions } = await call<ProjectInfo>(IPC.getCurrentProject);
    const getMoved = (title: string) => sessions.find((session) => session.title === title);
    expect(getMoved("Zoo, zweiter Teil")).toMatchObject({ isDateUnknown: true });
    expect(getMoved("Markt, zweiter Teil")).toMatchObject({ isDateUnknown: false, date: "2026-09-20" });
  });

  it("goes on giving the date in a project where it already did", async () => {
    // Given: a time typed before the mark existed (migration 37), when it still gave the session its date
    const sessionId = await createSessionWithoutDate();
    await collect(sessionId, createRecordingCandidate("Rekorder", null));
    requireStore().updateSession(sessionId, { date: "2026-09-14" });
    requireStore().addEvidence({
      sourceId: getOnlySource(sessionId).id,
      evidenceKind: "manual",
      clock: "reference",
      plainDateTimeMs: createPlainDateTimeMs(2026, 9, 14, 10, 15),
      uncertaintyMs: 1000,
      detail: "",
    });

    // When: anything about the session changes
    await call(IPC.updateSession, sessionId, { place: "Marktplatz" });

    // Then
    expect(getSession(sessionId).date).toBe("2026-09-14");
    expect((await getAwaitingMarks(sessionId)).inProject).toBe(false);
  });
});

describe("a date set by hand", () => {
  it("stays when earlier material comes in", async () => {
    // Given: a session created without a date, whose date is then typed
    const sessionId = await createSessionWithoutDate();
    await call(IPC.updateSession, sessionId, { plainDateString: "2026-09-20" });
    expect(getSession(sessionId)).toMatchObject({ date: "2026-09-20", isDateFollowingMaterial: false });

    // When
    await collect(sessionId, createRecordingCandidate("Rekorder", createPlainDateTimeMs(2026, 9, 14, 10, 15)));

    // Then
    expect(getSession(sessionId).date).toBe("2026-09-20");
  });

  it("is given up again when “Änderungen verwerfen” restores a date that followed the material", async () => {
    // Given: the date followed a recording from 14 September and was then typed in “Einsatzdaten”
    const sessionId = await createSessionWithoutDate();
    await collect(sessionId, createRecordingCandidate("Rekorder", createPlainDateTimeMs(2026, 9, 14, 10, 15)));
    await call(IPC.updateSession, sessionId, { plainDateString: "2026-09-20" });

    // When: the changes are discarded
    await call(IPC.updateSession, sessionId, { plainDateString: "2026-09-14", isDateFollowingMaterial: true });

    // Then: the date follows the material again
    expect(getSession(sessionId)).toMatchObject({ date: "2026-09-14", isDateFollowingMaterial: true });
    await collect(sessionId, createRecordingCandidate("Handy", createPlainDateTimeMs(2026, 9, 12, 7, 0)));
    expect(getSession(sessionId).date).toBe("2026-09-12");
  });
});

/** A recording as reading finds it: one device per label, its start by the device's clock from the metadata,
 * if there is one. */
function createRecordingCandidate(deviceLabel: string, startPlainDateTimeMs: PlainDateTimeMs | null): ImportCandidate {
  const fileName = `${deviceLabel}-${++candidateCount}.m4a`;
  return {
    path: join(folder, fileName),
    fileName,
    sizeBytes: 1,
    sha256: candidateCount.toString(16).padStart(64, "0"),
    sourceKind: "audio",
    durationMs: toMilliseconds({ minutes: 10 }),
    metadata: {},
    deviceKey: deviceLabel,
    deviceLabel,
    evidence:
      startPlainDateTimeMs === null
        ? []
        : [
            {
              evidenceKind: "metadata",
              clock: "device",
              atMediaMs: 0,
              plainDateTimeMs: startPlainDateTimeMs,
              epochMs: null,
              uncertaintyMs: 1000,
              detail: "",
              raw: "",
            },
          ],
    warnings: [],
    pdfPageCount: null,
  };
}

/** Collect these recordings into the session, as dropping them into the material room does. */
async function collect(sessionId: string, ...candidates: ImportCandidate[]): Promise<void> {
  scanning.candidates = candidates;
  await call(IPC.importPaths, sessionId, ["/dropped"]);
}

/** Like the bridge: take the answer out of the envelope, throw an error in it as `FeldspurError`. */
async function call<T>(channel: string, ...args: unknown[]): Promise<T> {
  const reply = (await electron.handlers.get(channel)!({ sender: mockWebContents() }, ...args)) as IpcReply<T>;
  if (reply.ok) return reply.value;
  throw restoreFromWire(reply.error);
}

/** Create a session the way the header does: without a date. */
async function createSessionWithoutDate(title = "Neuer Einsatz"): Promise<string> {
  const project = await call<ProjectInfo>(IPC.createSession, {
    title,
    plainDateString: null,
    place: "",
  });
  return project.sessions.find((session) => session.title === title)!.id;
}

/**
 * What the UI learns about the date of a session: from the project (bar, overview, search), from the open session
 * (header, details), from the recent projects, and from the export overview (reason why there is nothing to export).
 */
async function getAwaitingMarks(sessionId: string) {
  const project = await call<ProjectInfo>(IPC.getCurrentProject);
  const sessionView = await call<SessionView>(IPC.getSession, sessionId);
  const place: PlaceInProject = { kind: "session", sessionId, room: "material" };
  const [recentProject] = await call<RecentProject[]>(IPC.rememberPlace, project.path, place);
  const lastPlace = recentProject!.lastPlace as Extract<LastPlace, { kind: "session" }>;
  const { exportability } = await call<SessionExportOverview>(IPC.getSessionExportOverview, sessionId);
  return {
    inProject: project.sessions.find(({ id }) => id === sessionId)!.isDateUnknown,
    inSessionView: sessionView.session.isDateUnknown,
    isDateInLastPlace: lastPlace.sessionPlainDateString !== null,
    nothingToExportReason: exportability === "exportable" ? null : exportability,
  };
}

function getSession(sessionId: string) {
  return requireStore().getSession(sessionId);
}

/** The one file of a session. */
function getOnlySource(sessionId: string) {
  const [source] = requireStore().listSources(sessionId);
  return source!;
}

function getSourceOfDevice(sessionId: string, deviceLabel: string) {
  return requireStore()
    .listSources(sessionId)
    .find((source) => source.fileName.startsWith(deviceLabel))!;
}

/** Types a time of day for the start of a file, or marks it as announced there. */
async function typeTime(
  sourceId: string,
  plainTimeString: string,
  evidenceKind: "manual" | "spoken" = "manual",
  choices: { syncDevice?: boolean } = {},
) {
  await call(IPC.addTimeEvidence, {
    sourceId,
    evidenceKind,
    plainTimeString,
    atMediaPosition: "",
    precision: "exact",
    note: "",
    ...choices,
  });
}

/** The first time typed on one of the session's recordings. */
function findTypedEvidenceId(sessionId: string): string | undefined {
  return requireStore()
    .listEvidence(sessionId)
    .find(({ evidenceKind }) => evidenceKind === "manual")?.id;
}

/** The times typed on the session's recordings, with their day and whether it is still open. */
function getTypedTimes(sessionId: string) {
  return requireStore()
    .listEvidence(sessionId)
    .filter(({ evidenceKind }) => evidenceKind === "manual" || evidenceKind === "spoken")
    .map(({ plainDateTimeMs, isDateUnknown }) => ({ typedAt: formatMinute(plainDateTimeMs), isDateUnknown }));
}

function getStartPlainDateTimeMsList(sessionView: SessionView) {
  return sessionView.sources.map((source) => source.startPlainDateTimeMs);
}

/** The time of day at which the file of a device is placed. */
function getPlainTimeStringOf(sessionView: SessionView, deviceLabel: string) {
  const source = sessionView.sources.find(({ fileName }) => fileName.startsWith(deviceLabel))!;
  return toPlainTimeString(source.startPlainDateTimeMs!, { smallestUnit: "minute" });
}

/** Creates a diary entry without a scan and types when it was noted, as a time of day. */
async function createDiaryEntryNotedAt(sessionId: string, notedAtPlainTimeString: string): Promise<string> {
  const { diaryEntryId } = await call<{ diaryEntryId: string }>(IPC.createDiaryEntryWithoutScan, sessionId);
  await call(IPC.patchDiaryEntry, diaryEntryId, { notedAtPlainTimeString });
  return diaryEntryId;
}

function getNotedAt(diaryEntryId: string) {
  return formatMinute(requireStore().getDiaryEntry(diaryEntryId).notedAtPlainDateTimeMs!);
}

/** Day and time of day to the minute: “2026-09-14 10:30”. */
function formatMinute(plainDateTimeMs: PlainDateTimeMs) {
  return `${toPlainDateString(plainDateTimeMs)} ${toPlainTimeString(plainDateTimeMs, { smallestUnit: "minute" })}`;
}
