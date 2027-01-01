/**
 * What the room “Ausgabe” and the dialog “Alle Einsätze ausgeben” show before an export
 * (`apps/desktop/src/main/export/scopes/session-export-overview.ts`, `project-export-overview.ts`). The parts with recordings need
 * ffmpeg, otherwise skipped.
 */
import { mkdirSync, mkdtempSync, readdirSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ProjectExportDefaults, ProjectStore, type Placement } from "@feldspur/core";
import { createPlainDateTimeMs } from "@feldspur/core/time";
import { applyImport, createSessionTranscript, scanPaths } from "@feldspur/media";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { hasFFmpeg, makeSyncVideo } from "../../../../../packages/media/test/fixtures.ts";
import { openExportWindow } from "../../mock-webcontents.ts";
import { createExportFolder } from "./export-folder.ts";
import { mockPowerSaveBlocker } from "../../power-blocker.ts";

const userData = mkdtempSync(join(tmpdir(), "feldspur-userdata-"));
/** The project's defaults, given by each test: how they are stored is tested in `project-export-defaults.test.ts`. */
const project = vi.hoisted(() => ({ projectExportDefaults: null as unknown }));
vi.mock("electron", () => ({
  app: { getPath: () => userData },
  ipcMain: { on: () => {}, handle: () => {} },
  powerSaveBlocker: mockPowerSaveBlocker(),
}));
vi.mock("../../../src/main/export/project-export-defaults.ts", () => ({
  getProjectExportDefaults: () => project.projectExportDefaults,
}));
const { runSessionExport } = await import("../../../src/main/export/scopes/session-export.ts");
const { getMontageIdChange, getSessionExportability, getSessionExportOverview } =
  await import("../../../src/main/export/scopes/session-export-overview.ts");
const { getProjectExportOverview } = await import("../../../src/main/export/scopes/project-export-overview.ts");
const { forgetExportOutcomes, getSessionExportOutcome, setSessionExportOutcome } =
  await import("../../../src/main/export/export-run.ts");
const { forgetOneTimeExportFolders, setOneTimeExportFolder } =
  await import("../../../src/main/export/one-time-export-folder.ts");
const { setWindow } = await import("../../../src/main/window/main-window.ts");

describe("the part of a montage ID that changed", () => {
  it.each`
    exportedMontageId      | videoBlocks | textBlock
    ${"FS-AAAA-BBBB-CCCC"} | ${false}    | ${false}
    ${"FS-AAAA-BBBB-DDDD"} | ${false}    | ${true}
    ${"FS-AAAA-DDDD-CCCC"} | ${true}     | ${false}
    ${""}                  | ${true}     | ${true}
  `("of an export with “$exportedMontageId”", ({ exportedMontageId, videoBlocks, textBlock }) => {
    expect(getMontageIdChange(exportedMontageId, "FS-AAAA-BBBB-CCCC")).toEqual({ videoBlocks, textBlock });
  });
});

describe("a session without anything to export", () => {
  it("has an overview, also without an export folder", () => {
    // Given
    setDefaults({ video: true });
    const store = ProjectStore.open(":memory:");
    const sessionId = store.addSession({ title: "Leer", date: "2026-09-16", extra: {} }).id;
    // When, Then
    expect(getSessionExportOverview(store, sessionId)).toMatchObject({
      exportability: "nothingTimed",
      sessionExportFolder: null,
      exportFolderReadiness: "notChosen",
      montageDurationMs: 0,
      lastExport: null,
    });
    expect(getProjectExportOverview(store)).toEqual({
      exportFolder: null,
      exportFolderReadiness: "notChosen",
      sessions: [
        {
          sessionId,
          title: "Leer",
          plainDateString: "2026-09-16",
          exportState: "empty",
          nothingToExportReason: "noMaterial",
          sizeBytes: null,
          deletedSizeBytes: null,
          exportDurationMs: null,
        },
      ],
    });
    store.close();
  });

  it("says why: no material is not the same as an entry of the diary without a time of day", () => {
    // Given: an empty session, and one with an entry whose time is not known yet
    setDefaults({ video: true });
    const store = ProjectStore.open(":memory:");
    store.addSession({ title: "Leer", date: "2026-09-15", extra: {} });
    const sessionId = store.addSession({ title: "Tagebuch", date: "2026-09-16", extra: {} }).id;
    store.addDiaryEntry({ sessionId, notedAtPlainDateTimeMs: null, diaryEntryMode: "short", shortText: "Ankunft" });
    // When, Then
    expect(getProjectExportOverview(store).sessions.map((session) => session.nothingToExportReason)).toEqual([
      "noMaterial",
      "nothingTimed",
    ]);
    store.close();
  });

  it("says that there are only pauses when recordings lie on the timeline all the same", () => {
    // Given: a transcript without any montage
    setDefaults({ video: true });
    const store = ProjectStore.open(":memory:");
    const sessionId = store.addSession({ title: "Leer", date: "2026-09-16", extra: {} }).id;
    const emptyTranscript = createSessionTranscript(store, sessionId);
    const placements = new Map([["source-1", {} as Placement]]);
    // When, Then
    expect(getSessionExportability(emptyTranscript)).toBe("nothingTimed");
    expect(
      getSessionExportability({
        ...emptyTranscript,
        resolvedTimeline: { ...emptyTranscript.resolvedTimeline, placements },
      }),
    ).toBe("onlyPauses");
    store.close();
  });
});

describe("whether an export that stopped is about the next one", () => {
  const EXPORT_FOLDER = join(tmpdir(), "Ausgabe für das Archiv");
  let store: ProjectStore;
  let sessionId: string;
  beforeEach(() => {
    setDefaults({ exportFolder: EXPORT_FOLDER });
    store = ProjectStore.open(":memory:");
    sessionId = store.addSession({ title: "Wochenmarkt", date: "2026-09-14", extra: {} }).id;
    return () => {
      forgetExportOutcomes();
      forgetOneTimeExportFolders();
      store.close();
    };
  });
  const stopExportIn = (targetExportFolder: string) =>
    setSessionExportOutcome(sessionId, {
      outcomeKind: "cancelled",
      exportFiles: [],
      targetExportFolder,
      outcomeId: "outcome-1",
      startDefaults: { exportFolder: EXPORT_FOLDER, videoHeight: 720 },
    });
  const getOutcomeMatch = () => getSessionExportOverview(store, sessionId).outcomeMatch;
  const NEXT_EXPORT = { matchedOutcomeId: "outcome-1", matchedExport: "nextExport" };

  it.each`
    spelling                         | stoppedInFolder
    ${"the same spelling"}           | ${EXPORT_FOLDER}
    ${"other upper and lower case"}  | ${EXPORT_FOLDER.toUpperCase()}
    ${"an umlaut of two characters"} | ${EXPORT_FOLDER.normalize("NFD")}
    ${"a separator at the end"}      | ${join(EXPORT_FOLDER, "/")}
  `("recognises the folder in $spelling", ({ stoppedInFolder }) => {
    // Given: as the project's export folder
    expect(getOutcomeMatch()).toBeNull();
    stopExportIn(stoppedInFolder);
    expect(getOutcomeMatch()).toEqual(NEXT_EXPORT);
    // When: it is the folder for this one time instead
    setDefaults({ exportFolder: join(tmpdir(), "Ausgabe") });
    setOneTimeExportFolder(sessionId, EXPORT_FOLDER);
    // Then
    expect(getOutcomeMatch()).toEqual(NEXT_EXPORT);
  });

  it("follows the folder the next export goes into", () => {
    // Given
    stopExportIn(EXPORT_FOLDER);
    // When: another folder is chosen for one time, then given up again
    setOneTimeExportFolder(sessionId, join(tmpdir(), "USB-Stick"));
    expect(getOutcomeMatch()).toBeNull();
    forgetOneTimeExportFolders();
    expect(getOutcomeMatch()).toEqual(NEXT_EXPORT);
    // When: another export folder for good, then none
    setDefaults({ exportFolder: join(tmpdir(), "Abgabe") });
    expect(getOutcomeMatch()).toBeNull();
    setDefaults({ exportFolder: null });
    expect(getOutcomeMatch()).toBeNull();
  });
});

describe.skipIf(!hasFFmpeg())("a session with a recording", () => {
  let folder: string;
  let raw: string;
  let out: string;
  let store: ProjectStore;
  let sessionId: string;
  let testCount = 0;
  beforeAll(() => {
    folder = mkdtempSync(join(tmpdir(), "feldspur-overview-"));
    raw = join(folder, "roh");
    mkdirSync(raw);
    makeSyncVideo(join(raw, "C0001.MP4"), { seconds: 2, creationTime: "2026-09-14T08:18:47.000000Z" });
  });
  afterAll(() => {
    for (const path of [folder, userData])
      rmSync(path, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  });
  beforeEach(async () => {
    out = createExportFolder(folder, `ausgabe-${++testCount}`);
    store = ProjectStore.open(":memory:");
    sessionId = store.addSession({ title: "Testmarkt", date: "2026-09-14", extra: {} }).id;
    applyImport(store, sessionId, await scanPaths([raw]));
    return () => store.close();
  });
  const exportSession = async (targetExportFolder = out) => {
    const { webContents } = openExportWindow(setWindow);
    const exportSettings = project.projectExportDefaults as ProjectExportDefaults;
    const outcome = await runSessionExport({
      store,
      webContents,
      sessionId,
      targetExportFolder,
      sessionExportOptions: { exportSettings },
    });
    expect(outcome).toMatchObject({ outcomeKind: "written" });
  };

  it("says where the export goes and estimates what it cannot measure", () => {
    // Given: originals chosen, montage video not
    setDefaults({ exportFolder: out, originals: true });
    // When
    const overview = getSessionExportOverview(store, sessionId);
    // Then: the folder can be created, so it is ready
    expect(overview).toMatchObject({
      exportability: "exportable",
      sessionExportFolder: { parentFolder: out, folderName: "2026-09-14_Testmarkt" },
      exportFolderReadiness: "ready",
      lastExport: null,
      // The camera wrote 08:18:47 UTC, in Berlin two hours more
      firstSessionTranscriptLinePlainDateTimeMs: createPlainDateTimeMs(2026, 9, 14, 10, 18, 47),
    });
    const getPlannedFile = (exportFileKind: string) =>
      overview.plannedExportFiles.find((plannedFile) => plannedFile.exportFileKind === exportFileKind);
    expect(getPlannedFile("originals")).toMatchObject({
      isChosen: true,
      sizeBytes: statSync(join(raw, "C0001.MP4")).size,
      isSizeEstimated: true,
    });
    // And: the montage video has an estimate although it is not chosen
    expect(getPlannedFile("montageVideo")).toMatchObject({ isChosen: false });
    expect(overview.montageVideoEstimate.sizeBytes).toBeGreaterThan(0);
  });

  it("compares the last export with the session as it is now", async () => {
    // Given
    setDefaults({ exportFolder: out });
    await exportSession();
    const { montageId, lastExport } = getSessionExportOverview(store, sessionId);
    expect(lastExport).toMatchObject({
      montageId,
      missingFileNames: [],
      staleReasons: [],
      montageIdChange: { videoBlocks: false, textBlock: false },
    });
    expect(lastExport!.exportFileKindsInFolder).toEqual(expect.arrayContaining(["sessionTranscript", "readme"]));
    const record = store.getExportRecord(sessionId)!;
    expect(lastExport!.sizeBytesByExportFileKind.readme).toBe(statSync(join(record.folder, "LIESMICH.html")).size);
    expect(lastExport!.totalSizeBytes).toBe(
      record.files.reduce((byteSum, fileName) => byteSum + statSync(join(record.folder, fileName)).size, 0),
    );
    // When: the LIESMICH is deleted by hand, and the session changes in one step
    rmSync(join(record.folder, "LIESMICH.html"));
    store.history.record("Einsatz geändert", () => store.updateSession(sessionId, { place: "Nordstadt" }));
    // Then
    const changedExport = getSessionExportOverview(store, sessionId).lastExport!;
    expect(changedExport.missingFileNames).toEqual(["LIESMICH.html"]);
    expect(changedExport.exportFileKindsInFolder).not.toContain("readme");
    expect(changedExport.staleReasons).toEqual([
      expect.objectContaining({ staleReasonKind: "sessionPartChanged", sessionPart: "sessionDetails" }),
    ]);
  });

  it("says which export was just written, however its folders are spelled", async () => {
    // Given: an export into the export folder, its outcome with other upper and lower case
    setDefaults({ exportFolder: out });
    await exportSession();
    const respellOutcome = () => {
      const outcome = getSessionExportOutcome(sessionId)!;
      if (outcome.outcomeKind !== "written") throw new Error("not written");
      const startDefaults = { ...outcome.startDefaults, exportFolder: out.toUpperCase() };
      setSessionExportOutcome(sessionId, { ...outcome, folder: outcome.folder.toUpperCase(), startDefaults });
      return outcome.outcomeId;
    };
    const getOutcomeMatch = () => getSessionExportOverview(store, sessionId).outcomeMatch;
    // Then
    expect(getOutcomeMatch()).toEqual({ matchedOutcomeId: respellOutcome(), matchedExport: "lastExport" });
    // When: exported into another folder this one time
    await exportSession(createExportFolder(folder, `einmalig-${testCount}`));
    // Then
    expect(getOutcomeMatch()).toEqual({ matchedOutcomeId: respellOutcome(), matchedExport: "lastExportElsewhere" });
    // When: another export folder is chosen, then the outcome says nothing any more
    setDefaults({ exportFolder: createExportFolder(folder, `danach-${testCount}`) });
    expect(getOutcomeMatch()).toBeNull();
  });

  it("is current, stale or never exported in the overview of all sessions", async () => {
    // Given
    setDefaults({ exportFolder: out });
    const getSession = () => getProjectExportOverview(store).sessions[0]!;
    expect(getSession()).toMatchObject({ exportState: "never", sizeBytes: null, exportDurationMs: 4000 });
    // When, Then: exported, then changed
    await exportSession();
    expect(getSession()).toMatchObject({ exportState: "current" });
    store.updateSession(sessionId, { place: "Nordstadt" });
    expect(getSession()).toMatchObject({ exportState: "stale" });
  });

  it("says how much the export of all sessions deletes once a file is no longer chosen", async () => {
    // Given
    setDefaults({ exportFolder: out });
    await exportSession();
    const getSession = () => getProjectExportOverview(store).sessions[0]!;
    expect(getSession().deletedSizeBytes).toBeNull();
    const record = store.getExportRecord(sessionId)!;
    // When
    setDefaults({ exportFolder: out, readme: false });
    // Then
    expect(getSession()).toMatchObject({
      exportState: "stale",
      deletedSizeBytes: statSync(join(record.folder, "LIESMICH.html")).size,
    });
  });

  it("is not exported yet into an export folder chosen anew, whatever lies in the one before", async () => {
    // Given: an export in the first folder
    setDefaults({ exportFolder: out });
    await exportSession();
    const firstFolder = store.getExportRecord(sessionId)!.folder;
    // When: another export folder is chosen
    const anotherOut = createExportFolder(folder, `anderswo-${testCount}`);
    setDefaults({ exportFolder: anotherOut, originals: true });
    // Then: nothing of the session lies there, and the export before is named as the one elsewhere
    expect(getSessionExportOverview(store, sessionId)).toMatchObject({
      sessionExportFolder: { parentFolder: anotherOut },
      lastExport: null,
      lastExportElsewhere: { folder: firstFolder },
    });
    expect(getProjectExportOverview(store).sessions[0]).toMatchObject({
      exportState: "never",
      sizeBytes: statSync(join(raw, "C0001.MP4")).size,
    });
    // When: that folder is gone from the computer
    rmSync(firstFolder, { recursive: true });
    // Then: there is nothing to point at
    expect(getSessionExportOverview(store, sessionId).lastExportElsewhere).toBeNull();
  });

  it("recognises what lies in an earlier export folder when it is chosen again", async () => {
    // Given: exports into two folders, the second one last
    setDefaults({ exportFolder: out });
    await exportSession();
    const firstFolder = store.getExportRecord(sessionId)!.folder;
    const anotherOut = createExportFolder(folder, `zweiter-${testCount}`);
    setDefaults({ exportFolder: anotherOut });
    await exportSession(anotherOut);
    const secondFolder = store.getExportRecord(sessionId)!.folder;
    expect(secondFolder).not.toBe(firstFolder);
    // When: back to the first one
    setDefaults({ exportFolder: out });
    // Then: the export there is current, and what can stay is kept
    const overview = getSessionExportOverview(store, sessionId);
    expect(overview.lastExport).toMatchObject({ folder: firstFolder, staleReasons: [], missingFileNames: [] });
    expect(overview.lastExportElsewhere).toMatchObject({ folder: secondFolder });
    expect(getProjectExportOverview(store).sessions[0]).toMatchObject({ exportState: "current" });
    // When: a file is no longer chosen there
    setDefaults({ exportFolder: out, readme: false });
    // Then: its removal is announced, for that folder
    const changedOverview = getSessionExportOverview(store, sessionId);
    expect(changedOverview.lastExport!.staleReasons).toEqual([
      expect.objectContaining({ staleReasonKind: "settingChanged" }),
    ]);
    expect(changedOverview.plannedExportFiles.find(({ exportFileKind }) => exportFileKind === "readme")).toMatchObject({
      nextAction: "remove",
    });
  });

  it("deletes nothing in the folder before when it exports into another one", async () => {
    // Given
    setDefaults({ exportFolder: out });
    await exportSession();
    const firstFolder = store.getExportRecord(sessionId)!.folder;
    const fileNames = readdirSync(firstFolder).sort();
    // When: another folder, with fewer files
    const anotherOut = createExportFolder(folder, `weniger-${testCount}`);
    setDefaults({ exportFolder: anotherOut, readme: false });
    await exportSession(anotherOut);
    // Then
    expect(readdirSync(firstFolder).sort()).toEqual(fileNames);
    expect(store.listExportRecords(sessionId).map((exportRecord) => exportRecord.folder)).toContain(firstFolder);
  });
});

function setDefaults(projectExportDefaults: Partial<ProjectExportDefaults>) {
  return (project.projectExportDefaults = ProjectExportDefaults.parse({ video: false, ...projectExportDefaults }));
}
