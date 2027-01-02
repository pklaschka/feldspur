/**
 * Whether a session's date is unknown is stored with it (`FieldSession.isDateUnknown`) and follows from where its
 * recordings are placed. So no step may leave it outdated (`main/time-evidence/material-date.ts`): every call that
 * changes the project is carried out here through its real IPC handler, undone and redone, and each time the stored
 * value of every session is compared with one worked out afresh. A new call fails the first test until it is listed in
 * `CHANGES` or `CHANNELS_WITHOUT_SESSION`.
 */
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { contextKey, isSessionDateUnknown, type Id, type Source } from "@feldspur/core";
import { restoreFromWire } from "@feldspur/core/errors";
import { createPlainDateTimeMs, toMilliseconds, type PlainDateTimeMs } from "@feldspur/core/time";
import type { EvidenceDraft, ImportCandidate } from "@feldspur/media";
import { afterAll, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import {
  IPC,
  type AnchorInput,
  type CallArgs,
  type CallChannel,
  type IpcReply,
  type ProjectInfo,
  type SessionView,
} from "../../../src/shared/api/index.ts";
import { mockWebContents } from "../../mock-webcontents.ts";

/** The rows of the project a change can name. */
type TestProject = Awaited<ReturnType<typeof createProject>>;

const folder = mkdtempSync(join(tmpdir(), "feldspur-date-unknown-"));
const electron = vi.hoisted(() => ({ handlers: new Map<string, (...args: unknown[]) => unknown>() }));
/** The channels registered as a change to the project (`main/ipc/undoable.ts`). */
const registeredChangeChannels = vi.hoisted(() => new Set<string>());
/** What reading files finds, when collecting and when reading them again. */
const reading = vi.hoisted(() => ({ candidates: [] as ImportCandidate[], evidence: [] as EvidenceDraft[] }));

/** The day the dated recording says. */
const RECORDING_PLAIN_DATE_TIME_MS = createPlainDateTimeMs(2026, 9, 14, 10, 15);
const DIARY_ENTRY_FRAME_BOX = { scanPageIndex: 0, x: 0.1, y: 0.1, width: 0.5, height: 0.2 };
/** A typed time that counts for the start of a file, without a note. */
const AT_START = { atMediaPosition: "", note: "" };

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
vi.mock("@feldspur/media", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@feldspur/media")>()),
  scanPaths: async () => reading.candidates,
  rereadSource: async (source: { metadata: unknown }) => ({
    source,
    metadata: source.metadata,
    evidence: reading.evidence,
  }),
}));
vi.mock("../../../src/main/ipc/undoable.ts", async (importOriginal) => {
  const { handleSessionChange, handleUndoableChange } =
    await importOriginal<typeof import("../../../src/main/ipc/undoable.ts")>();
  const withRecordedChannel =
    (register: (...args: never[]) => void) =>
    (channel: string, ...args: unknown[]) => {
      registeredChangeChannels.add(channel);
      register(...([channel, ...args] as never[]));
    };
  return {
    handleSessionChange: withRecordedChannel(handleSessionChange),
    handleUndoableChange: withRecordedChannel(handleUndoableChange),
  };
});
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

/** Per channel that changes a session, what the UI could pass on it in the project of `createProject`. */
const CHANGES: { [C in CallChannel]?: (project: TestProject) => CallArgs<C> } = {
  [IPC.createSession]: () => [{ title: "Zoo", plainDateString: null, place: "" }],
  [IPC.updateSession]: ({ sessionId }) => [sessionId, { plainDateString: "2026-09-20" }],
  [IPC.deleteSession]: ({ sessionId }) => [sessionId],
  [IPC.setResearcherPresent]: ({ personId, sessionId }) => [personId, sessionId, true],

  [IPC.setAsReferenceClock]: ({ phoneId }) => [phoneId],
  [IPC.setDeviceOffset]: ({ recorderId }) => [recorderId, toMilliseconds({ hours: 30 })],
  [IPC.setDeviceDateShift]: ({ recorderId }) => [recorderId, 3],
  [IPC.setDeviceStampMeaning]: ({ recorderId }) => [recorderId, "end"],
  [IPC.setDeviceTimeZone]: ({ recorderId }) => [recorderId, "Asia/Tokyo"],
  [IPC.setDeviceUTC]: ({ recorderId }) => [recorderId, true],
  [IPC.clearDeviceChecks]: ({ phoneId }) => [phoneId],
  [IPC.renameDevice]: ({ phoneId }) => [phoneId, "Handy Ada"],
  [IPC.mergeDevices]: ({ recorderId, phoneId }) => [recorderId, phoneId],
  [IPC.removeDevice]: ({ recorderId }) => [recorderId],
  [IPC.setDevicePerson]: ({ phoneId, personId }) => [phoneId, personId],

  [IPC.removeSource]: ({ recordingId }) => [recordingId],
  [IPC.removeSources]: ({ recordingId, photoId }) => [[recordingId, photoId]],
  [IPC.moveSource]: ({ recordingId, phoneId }) => [recordingId, phoneId],
  [IPC.moveSources]: ({ recordingId, photoId }) => [[recordingId, photoId], { newLabel: "Tasche" }],
  [IPC.moveSourcesToSession]: ({ recordingId, otherSessionId }) => [[recordingId], otherSessionId],
  [IPC.setSourceKind]: ({ photoId }) => [photoId, "diary"],
  [IPC.setSourcesKind]: ({ photoId, secondPhotoId }) => [[photoId, secondPhotoId], "diary"],
  [IPC.setMainImage]: ({ photoId, secondPhotoId }) => [photoId, secondPhotoId],
  [IPC.stackPhotos]: ({ photoId, secondPhotoId }) => [[photoId, secondPhotoId]],
  [IPC.setPhotoStackMainImage]: ({ stackedPhotoId }) => [stackedPhotoId],
  [IPC.setImageDescription]: ({ photoId }) => [photoId, "Stand"],
  [IPC.setFollows]: ({ recordingId, phoneRecordingId }) => [recordingId, phoneRecordingId],
  [IPC.chainRecordings]: ({ recordingId, phoneRecordingId }) => [[recordingId, phoneRecordingId]],
  [IPC.separateRecordings]: ({ chainedRecordingIds }) => [chainedRecordingIds],
  [IPC.setVolumeSetting]: ({ recordingId }) => [
    recordingId,
    { volumeMode: "off", volumeManualGainDb: 0, isVolumeCompressed: false },
  ],

  [IPC.addTimeEvidence]: ({ recordingId }) => [
    { sourceId: recordingId, evidenceKind: "manual", plainTimeString: "11:20", ...AT_START, precision: "exact" },
  ],
  [IPC.setEvidenceEnabled]: ({ recordingEvidenceId }) => [recordingEvidenceId, false],
  [IPC.removeEvidence]: ({ phoneEvidenceId }) => [phoneEvidenceId],
  [IPC.confirmPlacement]: ({ recordingId, recordingStartPlainDateTimeMs }) => [
    recordingId,
    recordingStartPlainDateTimeMs,
  ],
  [IPC.decidePlacement]: ({ recordingId, recordingStartPlainDateTimeMs, recordingEvidenceId }) => [
    {
      sourceId: recordingId,
      evidenceId: recordingEvidenceId,
      expectedStartPlainDateTimeMs: recordingStartPlainDateTimeMs,
      reason: "",
    },
  ],
  [IPC.decideMany]: ({ phoneRecordingId }) => [
    { sourceIds: [phoneRecordingId], evidenceKind: "manual", reason: "abgehört" },
  ],
  [IPC.addAnchor]: ({ anchorInput }) => [anchorInput],
  [IPC.replaceAnchor]: ({ anchorId, anchorInput }) => [anchorId, anchorInput],
  [IPC.removeAnchor]: ({ anchorId }) => [anchorId],
  [IPC.confirmAnchor]: ({ proposedAnchorId }) => [proposedAnchorId],
  [IPC.confirmAnchors]: ({ sessionId, proposedAnchorId }) => [sessionId, [proposedAnchorId]],

  [IPC.addTranscriptLine]: ({ recordingId }) => [recordingId, { atMediaMs: 0, speaker: "", text: "Birnen" }],
  [IPC.updateTranscriptLine]: ({ transcriptLineId }) => [transcriptLineId, { text: "Birnen" }],
  [IPC.splitTranscriptLine]: ({ transcriptLineId }) => [
    transcriptLineId,
    { firstText: "Äpfel", secondText: "Birnen", secondAtMediaMs: 2000 },
  ],
  [IPC.deleteTranscriptLine]: ({ transcriptLineId }) => [transcriptLineId],
  [IPC.addSourceNote]: ({ recordingId }) => [recordingId, { text: "Nachfragen" }],
  [IPC.updateSourceNote]: ({ sourceNoteId }) => [sourceNoteId, { done: true }],
  [IPC.deleteSourceNote]: ({ sourceNoteId }) => [sourceNoteId],

  [IPC.createDiaryEntry]: ({ scanId }) => [scanId, { sourceId: scanId, ...DIARY_ENTRY_FRAME_BOX }],
  [IPC.createDiaryEntryWithoutScan]: ({ sessionId }) => [sessionId],
  [IPC.addDiaryEntryFrame]: ({ diaryEntryId, scanId }) => [
    diaryEntryId,
    scanId,
    { sourceId: scanId, ...DIARY_ENTRY_FRAME_BOX, y: 0.5 },
  ],
  [IPC.moveDiaryEntryFrame]: ({ diaryEntryId, scanId }) => [
    diaryEntryId,
    0,
    { sourceId: scanId, ...DIARY_ENTRY_FRAME_BOX, y: 0.5 },
  ],
  [IPC.removeDiaryEntryFrame]: ({ diaryEntryId }) => [diaryEntryId, 0],
  [IPC.setDiaryEntryFrameDiaryPageNumber]: ({ diaryEntryId }) => [diaryEntryId, 0, 7],
  [IPC.deleteDiaryEntry]: ({ diaryEntryId }) => [diaryEntryId],
  [IPC.patchDiaryEntry]: ({ diaryEntryId }) => [diaryEntryId, { notedAtPlainTimeString: "10:50" }],
  [IPC.setDiaryEntryTranscribed]: ({ diaryEntryId }) => [diaryEntryId, true],
  [IPC.setDiaryEntryKind]: ({ diaryEntryId }) => [diaryEntryId, "context"],
  [IPC.confirmDiaryEntryEnd]: ({ diaryEntryId }) => [diaryEntryId, true],
  [IPC.setScanPageNumbering]: ({ scanId }) => [
    scanId,
    [{ scanPageIndex: 0, ownDiaryPageLabel: "8", isScanSpread: false }],
  ],
  [IPC.continueScanPageNumbering]: ({ scanId }) => [scanId],
  [IPC.setScanPageHasNoDiaryEntry]: ({ secondScanId }) => [secondScanId, 0, true],
  [IPC.setScanPageRotation]: ({ scanId }) => [scanId, 0, 90],

  [IPC.setContext]: ({ photoId }) => [contextKey.source(photoId), true],
  [IPC.setContextDetails]: ({ contextTextKey }) => [contextTextKey, { title: "Marktordnung" }],
  [IPC.moveContext]: ({ contextTextKey }) => [contextTextKey, 2],
  [IPC.sortContextByPage]: ({ sessionId }) => [sessionId],
  [IPC.setDiaryEntryRefs]: ({ diaryEntryId, contextTextKey }) => [diaryEntryId, [contextTextKey]],
  [IPC.createContextText]: ({ sessionId }) => [sessionId, { title: "Wetter", text: "Regen" }],

  [IPC.moveEpisodeEdge]: ({ sessionId, recordingStartPlainDateTimeMs }) => [
    sessionId,
    "start",
    recordingStartPlainDateTimeMs,
    recordingStartPlainDateTimeMs + toMilliseconds({ minutes: 2 }),
  ],
  [IPC.addEpisodeAround]: ({ sessionId, recordingStartPlainDateTimeMs }) => [sessionId, recordingStartPlainDateTimeMs],
  [IPC.resetEpisodes]: ({ sessionId }) => [sessionId],
};

/** Channels whose change belongs to the project as a whole and touches no session. */
const CHANNELS_WITHOUT_SESSION: readonly CallChannel[] = [
  IPC.addResearcher,
  IPC.updateResearcher,
  IPC.removeResearcher,
  IPC.setProjectDataset,
  IPC.setProjectExportDefaults,
];

describe("the stored mark that a session's date is unknown", () => {
  it("is checked here for every kind of change", () => {
    expect([...registeredChangeChannels].toSorted()).toEqual(
      [...Object.keys(CHANGES), ...CHANNELS_WITHOUT_SESSION].toSorted(),
    );
  });

  describe.each`
    dateState                                    | hasDatedRecording
    ${"whose day one recording says"}            | ${true}
    ${"whose files all lie by typed times only"} | ${false}
  `("in a session $dateState", ({ hasDatedRecording }: { hasDatedRecording: boolean }) => {
    it.each(Object.keys(CHANGES) as CallChannel[])("fits the recordings after “%s”, undo and redo", async (channel) => {
      // Given
      const project = await createProject({ hasDatedRecording });
      expect(getStoredMarks()).toEqual(computeMarks());
      const marksBefore = getStoredMarks();
      const { history } = requireStore();
      const stepCountBefore = history.getRecordedStepCount();

      // When
      const getArgs = CHANGES[channel] as (project: TestProject) => unknown[];
      await call(channel, ...getArgs(project));
      // Then: the call did change something, and the mark goes with it
      expect(history.getRecordedStepCount()).toBe(stepCountBefore + 1);
      const marksAfter = getStoredMarks();
      expect(marksAfter).toEqual(computeMarks());

      // When
      await call(IPC.undo, null);
      // Then
      expect(getStoredMarks()).toEqual(marksBefore);
      expect(getStoredMarks()).toEqual(computeMarks());

      // When
      await call(IPC.redo, null);
      // Then
      expect(getStoredMarks()).toEqual(marksAfter);
      expect(getStoredMarks()).toEqual(computeMarks());
    });
  });
});

describe("a step that takes the only recording with a day away", () => {
  it.each<{ step: string; channel: CallChannel; getArgs: (recording: Source, otherSessionId: Id) => unknown[] }>([
    {
      step: "switches its time off",
      channel: IPC.setEvidenceEnabled,
      getArgs: (recording) => [findEvidenceId(recording.id), false],
    },
    { step: "removes it", channel: IPC.removeSource, getArgs: (recording) => [recording.id] },
    { step: "removes it as one of several", channel: IPC.removeSources, getArgs: (recording) => [[recording.id]] },
    { step: "removes its device", channel: IPC.removeDevice, getArgs: (recording) => [recording.deviceId] },
    {
      step: "moves it to another session",
      channel: IPC.moveSourcesToSession,
      getArgs: (recording, otherSessionId) => [[recording.id], otherSessionId],
    },
    {
      step: "moves it to a new session",
      channel: IPC.moveSourcesToSession,
      getArgs: (recording) => [[recording.id], { newTitle: "Zoo" }],
    },
  ])("makes the date unknown, undo makes it known, redo unknown: $step", async ({ channel, getArgs }) => {
    // Given: a recording that says the day, and one without any time
    const [sessionId, otherSessionId] = [
      await createSessionWithoutDate("Markt"),
      await createSessionWithoutDate("Hafen"),
    ];
    await collect(
      sessionId,
      createCandidate({ deviceLabel: "Rekorder", sourceKind: "audio", isDated: true }),
      createCandidate({ deviceLabel: "Handy", sourceKind: "audio" }),
    );
    expect(getStoredMarks()).toEqual({ Markt: false, Hafen: true });
    const [recording] = requireStore().listSources(sessionId);

    // When
    await call(channel, ...getArgs(recording!, otherSessionId));
    // Then: also for the session it went to
    expect(isStoredDateUnknown(sessionId)).toBe(true);
    const marksAfter = getStoredMarks();
    expect(marksAfter).toEqual(computeMarks());
    // When
    await call(IPC.undo, null);
    // Then
    expect(getStoredMarks()).toEqual({ Markt: false, Hafen: true });
    // When
    await call(IPC.redo, null);
    // Then
    expect(getStoredMarks()).toEqual(marksAfter);
  });

  it("makes the date of the session the recording goes to known", async () => {
    const { otherSessionId, recordingId } = await createProject({ hasDatedRecording: true });
    expect(isStoredDateUnknown(otherSessionId)).toBe(true);
    await call(IPC.moveSourcesToSession, [recordingId], otherSessionId);
    expect(isStoredDateUnknown(otherSessionId)).toBe(false);
  });

  it("makes the date unknown when a dated photo becomes a diary page or context, and known when it is back", async () => {
    // Given: a photo that says the day, in its file name too, where a page that becomes a photo again finds it
    const sessionId = await createSessionWithoutDate("Markt");
    const photoCandidate = createCandidate({ deviceLabel: "Kamera", sourceKind: "photo", isDated: true });
    await collect(sessionId, { ...photoCandidate, fileName: "IMG_20260914_101500.jpg" });
    const [photo] = requireStore().listSources(sessionId);
    const photoKey = contextKey.source(photo!.id);
    for (const [channel, there, back] of [
      [IPC.setSourceKind, [photo!.id, "diary"], [photo!.id, "photo"]],
      [IPC.setSourcesKind, [[photo!.id], "diary"], [[photo!.id], "photo"]],
      [IPC.setContext, [photoKey, true], [photoKey, false]],
    ] as const) {
      // When, Then
      await call(channel, ...there);
      expect(isStoredDateUnknown(sessionId)).toBe(true);
      await call(channel, ...back);
      expect(isStoredDateUnknown(sessionId)).toBe(false);
      expect(getStoredMarks()).toEqual(computeMarks());
    }
  });
});

describe("steps outside the undoable calls", () => {
  it("collecting a recording with a day makes the date known", async () => {
    // Given
    const { sessionId } = await createProject({ hasDatedRecording: false });
    expect(isStoredDateUnknown(sessionId)).toBe(true);
    // When
    await collect(sessionId, createCandidate({ deviceLabel: "Kamera", sourceKind: "video", isDated: true }));
    // Then
    expect(isStoredDateUnknown(sessionId)).toBe(false);
    expect(getStoredMarks()).toEqual(computeMarks());
  });

  it("reading a device's time evidence anew makes the date known or unknown", async () => {
    // Given: a recording without any time, whose own time can now be read
    const sessionId = await createSessionWithoutDate("Markt");
    await collect(sessionId, createCandidate({ deviceLabel: "Rekorder", sourceKind: "audio" }));
    const recorderId = requireStore().listSources(sessionId)[0]!.deviceId!;
    reading.evidence = [createEvidenceDraft(RECORDING_PLAIN_DATE_TIME_MS)];
    // When
    await call(IPC.rereadDevice, recorderId);
    // Then
    expect(isStoredDateUnknown(sessionId)).toBe(false);
    expect(getStoredMarks()).toEqual(computeMarks());

    // When: reading them again finds none any more
    reading.evidence = [];
    await call(IPC.rereadDevice, recorderId);
    // Then
    expect(isStoredDateUnknown(sessionId)).toBe(true);
    expect(getStoredMarks()).toEqual(computeMarks());
  });

  it("a date set by hand is known, and unknown again when “Änderungen verwerfen” gives it up", async () => {
    const { sessionId } = await createProject({ hasDatedRecording: false });
    await call(IPC.updateSession, sessionId, { plainDateString: "2026-09-20" });
    expect(isStoredDateUnknown(sessionId)).toBe(false);
    await call(IPC.updateSession, sessionId, { isDateFollowingMaterial: true });
    expect(isStoredDateUnknown(sessionId)).toBe(true);
  });
});

/**
 * Fills the open, empty project with a row of every kind a change can name. Session “Markt” has recordings, photos,
 * scans, anchors and a diary; session “Hafen” has one recording. All files are placed by a typed time of day, only the
 * recorder's also by its own time, if `hasDatedRecording`.
 */
async function createProject({ hasDatedRecording }: { hasDatedRecording: boolean }) {
  const store = requireStore();
  const [sessionId, otherSessionId] = [
    await createSessionWithoutDate("Markt"),
    await createSessionWithoutDate("Hafen"),
  ];
  await collect(otherSessionId, createCandidate({ deviceLabel: "Rekorder", sourceKind: "audio" }));
  await collect(
    sessionId,
    createCandidate({ deviceLabel: "Rekorder", sourceKind: "audio", isDated: hasDatedRecording }),
    createCandidate({ deviceLabel: "Handy", sourceKind: "audio" }),
    ...["Foto 1", "Foto 2", "Foto 3", "Foto 4"].map(() =>
      createCandidate({ deviceLabel: "Kamera", sourceKind: "photo" }),
    ),
    createCandidate({ deviceLabel: "Tagebuch", sourceKind: "diary" }),
    createCandidate({ deviceLabel: "Tagebuch", sourceKind: "diary" }),
    createCandidate({ deviceLabel: "Diktiergerät", sourceKind: "audio" }),
    createCandidate({ deviceLabel: "Diktiergerät", sourceKind: "audio" }),
  );
  const listIds = (sourceKind: string) =>
    store.listSources(sessionId).flatMap((source) => (source.sourceKind === sourceKind ? [source.id] : []));
  const voiceRecorder = store.listDevices(sessionId).find((device) => device.label === "Diktiergerät")!;
  const chainedRecordingIds = store
    .listSources(sessionId)
    .flatMap((source) => (source.deviceId === voiceRecorder.id ? [source.id] : []));
  const [recordingId, phoneRecordingId] = listIds("audio").filter(
    (sourceId) => !chainedRecordingIds.includes(sourceId),
  ) as [Id, Id];
  const [photoId, secondPhotoId, stackMainPhotoId, stackedPhotoId] = listIds("photo") as [Id, Id, Id, Id];
  const [scanId, secondScanId] = listIds("diary") as [Id, Id];
  if (!hasDatedRecording) await typeTime(recordingId, "10:15");
  await typeTime(phoneRecordingId, "10:16");
  await typeTime(photoId, "10:17");
  await call(IPC.stackPhotos, [stackMainPhotoId, stackedPhotoId]);
  await call(IPC.chainRecordings, chainedRecordingIds);
  const phoneEvidenceId = findEvidenceId(phoneRecordingId);
  await call(IPC.confirmPlacement, phoneRecordingId, await findStartPlainDateTimeMs(phoneRecordingId));
  const anchorInput: AnchorInput = {
    aSourceId: recordingId,
    aAtMediaPosition: "1:00",
    bSourceId: phoneRecordingId,
    bAtMediaPosition: "0:10",
    precision: "exact",
    note: "",
  };
  await call(IPC.addAnchor, anchorInput);
  const [anchor] = store.listAnchors(sessionId);
  const { id: _id, ...anchorPoints } = anchor!;
  const proposedAnchor = store.addAnchor({ ...anchorPoints, kind: "audio-correlation", proposed: true });
  await call(IPC.createDiaryEntry, scanId, { sourceId: scanId, ...DIARY_ENTRY_FRAME_BOX });
  const [diaryEntry] = store.listDiaryEntries(sessionId);
  const { key: contextTextKey } = await call<{ key: string }>(IPC.createContextText, sessionId, {
    title: "Ordnung",
    text: "Marktordnung",
  });
  await call(IPC.createContextText, sessionId, { title: "Anfahrt", text: "Mit dem Rad" });
  await call(IPC.setScanPageNumbering, scanId, [{ scanPageIndex: 0, ownDiaryPageLabel: "4", isScanSpread: false }]);
  await call(IPC.addEpisodeAround, sessionId, await findStartPlainDateTimeMs(recordingId));
  return {
    sessionId,
    otherSessionId,
    recordingId,
    phoneRecordingId,
    chainedRecordingIds,
    photoId,
    secondPhotoId,
    stackedPhotoId,
    scanId,
    secondScanId,
    recorderId: store.getSource(recordingId).deviceId!,
    phoneId: store.getSource(phoneRecordingId).deviceId!,
    recordingEvidenceId: findEvidenceId(recordingId),
    phoneEvidenceId,
    recordingStartPlainDateTimeMs: await findStartPlainDateTimeMs(recordingId),
    anchorInput: { ...anchorInput, bAtMediaPosition: "0:20" },
    anchorId: anchor!.id,
    proposedAnchorId: proposedAnchor.id,
    diaryEntryId: diaryEntry!.id,
    contextTextKey,
    transcriptLineId: store.addTranscriptLine({ sourceId: recordingId, atMediaMs: 1000, text: "Äpfel, Birnen" }).id,
    sourceNoteId: store.addSourceNote({ sourceId: recordingId, text: "Nachhören" }).id,
    personId: store.addPerson({ name: "Ada" }).id,
  };
}

/** A file as reading finds it, one device per label; only a dated one says when it was made. */
function createCandidate({
  deviceLabel,
  sourceKind,
  isDated = false,
}: Pick<ImportCandidate, "deviceLabel" | "sourceKind"> & { isDated?: boolean }): ImportCandidate {
  const isImage = sourceKind === "photo" || sourceKind === "diary";
  const fileName = `${deviceLabel}-${++candidateCount}.${isImage ? "jpg" : "m4a"}`;
  const path = join(folder, fileName);
  writeFileSync(path, "");
  return {
    path,
    fileName,
    sizeBytes: 1,
    sha256: candidateCount.toString(16).padStart(64, "0"),
    sourceKind,
    durationMs: isImage ? null : toMilliseconds({ minutes: 10 }),
    metadata: {},
    deviceKey: deviceLabel,
    deviceLabel,
    evidence: isDated ? [createEvidenceDraft(RECORDING_PLAIN_DATE_TIME_MS)] : [],
    warnings: [],
    pdfPageCount: null,
  };
}

function createEvidenceDraft(plainDateTimeMs: PlainDateTimeMs): EvidenceDraft {
  return {
    evidenceKind: "metadata",
    clock: "device",
    atMediaMs: 0,
    plainDateTimeMs,
    epochMs: null,
    uncertaintyMs: 1000,
    detail: "",
    raw: "",
  };
}

async function collect(sessionId: Id, ...candidates: ImportCandidate[]): Promise<void> {
  reading.candidates = candidates;
  await call(IPC.importPaths, sessionId, ["/dropped"]);
}

async function createSessionWithoutDate(title: string): Promise<Id> {
  const { sessions } = await call<ProjectInfo>(IPC.createSession, { title, plainDateString: null, place: "" });
  return sessions.find((session) => session.title === title)!.id;
}

async function typeTime(sourceId: Id, plainTimeString: string): Promise<void> {
  await call(IPC.addTimeEvidence, {
    sourceId,
    evidenceKind: "manual",
    plainTimeString,
    precision: "approx",
    ...AT_START,
  });
}

function findEvidenceId(sourceId: Id): Id {
  const { sessionId } = requireStore().getSource(sourceId);
  return requireStore()
    .listEvidence(sessionId)
    .find((evidence) => evidence.sourceId === sourceId)!.id;
}

async function findStartPlainDateTimeMs(sourceId: Id): Promise<PlainDateTimeMs> {
  const { sessionId } = requireStore().getSource(sourceId);
  const { sources } = await call<SessionView>(IPC.getSession, sessionId);
  return sources.find(({ id }) => id === sourceId)!.startPlainDateTimeMs!;
}

function isStoredDateUnknown(sessionId: Id): boolean {
  return requireStore().getSession(sessionId).isDateUnknown;
}

/** The stored mark of every session, by title. */
function getStoredMarks() {
  return Object.fromEntries(
    requireStore()
      .listSessions()
      .map((session) => [session.title, session.isDateUnknown]),
  );
}

/** What the mark of every session has to be, worked out afresh from where its recordings are placed. */
function computeMarks() {
  const store = requireStore();
  return Object.fromEntries(
    store.listSessions().map((session) => [session.title, isSessionDateUnknown(store.loadResolveInput(session.id))]),
  );
}

/** Like the bridge: take the answer out of the envelope, throw an error in it as `FeldspurError`. */
async function call<T>(channel: string, ...args: unknown[]): Promise<T> {
  const reply = (await electron.handlers.get(channel)!({ sender: mockWebContents() }, ...args)) as IpcReply<T>;
  if (reply.ok) return reply.value;
  throw restoreFromWire(reply.error);
}
