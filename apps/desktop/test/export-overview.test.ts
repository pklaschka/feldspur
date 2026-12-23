/**
 * What the room “Ausgabe” and the dialog “Alle Einsätze ausgeben” show before an export
 * (`apps/desktop/src/main/session-export-overview.ts`, `project-export-overview.ts`). The parts with recordings need
 * ffmpeg, otherwise skipped.
 */
import { mkdirSync, mkdtempSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ProjectExportDefaults, ProjectStore, type Placement } from "@feldspur/core";
import { createPlainDateTimeMs } from "@feldspur/core/time";
import { applyImport, createSessionTranscript, scanPaths } from "@feldspur/media";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { hasFFmpeg, makeSyncVideo } from "../../../packages/media/test/fixtures.ts";
import { openExportWindow } from "./fake-webcontents.ts";
import { createExportDir } from "./export-dir.ts";
import { fakePowerSaveBlocker } from "./power-blocker.ts";

const userData = mkdtempSync(join(tmpdir(), "feldspur-userdata-"));
/** The project's defaults, given by each test: how they are stored is tested in `project-export-defaults.test.ts`. */
const project = vi.hoisted(() => ({ projectExportDefaults: null as unknown }));
vi.mock("electron", () => ({
  app: { getPath: () => userData },
  ipcMain: { on: () => {}, handle: () => {} },
  powerSaveBlocker: fakePowerSaveBlocker(),
}));
vi.mock("../src/main/project-export-defaults.ts", () => ({
  getProjectExportDefaults: () => project.projectExportDefaults,
}));
const { runSessionExport } = await import("../src/main/export.ts");
const { getMontageIdChange, getSessionExportability, getSessionExportOverview } =
  await import("../src/main/session-export-overview.ts");
const { getProjectExportOverview } = await import("../src/main/project-export-overview.ts");
const { setWindow } = await import("../src/main/state.ts");

const setDefaults = (projectExportDefaults: Partial<ProjectExportDefaults>) =>
  (project.projectExportDefaults = ProjectExportDefaults.parse({ video: false, ...projectExportDefaults }));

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
      sessionExportDir: null,
      exportDirState: "notChosen",
      montageDurationMs: 0,
      lastExport: null,
    });
    expect(getProjectExportOverview(store)).toEqual({
      exportDir: null,
      exportDirState: "notChosen",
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
    store.addDiaryEntry({ sessionId, notedAtPlainDateTimeMs: null, mode: "short", shortText: "Ankunft" });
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

describe.skipIf(!hasFFmpeg())("a session with a recording", () => {
  let dir: string;
  let raw: string;
  let out: string;
  let store: ProjectStore;
  let sessionId: string;
  let testCount = 0;
  beforeAll(() => {
    dir = mkdtempSync(join(tmpdir(), "feldspur-overview-"));
    raw = join(dir, "roh");
    mkdirSync(raw);
    makeSyncVideo(join(raw, "C0001.MP4"), { seconds: 2, creationTime: "2026-09-14T08:18:47.000000Z" });
  });
  afterAll(() => {
    for (const path of [dir, userData]) rmSync(path, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  });
  beforeEach(async () => {
    out = createExportDir(dir, `ausgabe-${++testCount}`);
    store = ProjectStore.open(":memory:");
    sessionId = store.addSession({ title: "Testmarkt", date: "2026-09-14", extra: {} }).id;
    applyImport(store, sessionId, await scanPaths([raw]));
    return () => store.close();
  });
  const exportSession = async () => {
    const { webContents } = openExportWindow(setWindow);
    const settings = project.projectExportDefaults as ProjectExportDefaults;
    const outcome = await runSessionExport({
      store,
      webContents,
      sessionId,
      targetExportDir: out,
      options: { settings },
    });
    expect(outcome).toMatchObject({ kind: "written" });
  };

  it("says where the export goes and estimates what it cannot measure", () => {
    // Given: originals chosen, montage video not
    setDefaults({ exportDir: out, originals: true });
    // When
    const overview = getSessionExportOverview(store, sessionId);
    // Then: the folder can be created, so it is ready
    expect(overview).toMatchObject({
      exportability: "exportable",
      sessionExportDir: { parentDir: out, folderName: "2026-09-14_Testmarkt" },
      exportDirState: "ready",
      lastExport: null,
      // The camera wrote 08:18:47 UTC, in Berlin two hours more
      firstSessionTranscriptLinePlainDateTimeMs: createPlainDateTimeMs(2026, 9, 14, 10, 18, 47),
    });
    const getPlannedFile = (kind: string) =>
      overview.plannedExportFiles.find((plannedFile) => plannedFile.kind === kind);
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
    setDefaults({ exportDir: out });
    await exportSession();
    const { montageId, lastExport } = getSessionExportOverview(store, sessionId);
    expect(lastExport).toMatchObject({
      montageId,
      missingFileNames: [],
      staleReasons: [],
      montageIdChange: { videoBlocks: false, textBlock: false },
    });
    expect(lastExport!.fileKindsInFolder).toEqual(expect.arrayContaining(["sessionTranscript", "readme"]));
    const record = store.getExportRecord(sessionId)!;
    expect(lastExport!.totalSizeBytes).toBe(
      record.files.reduce((byteSum, fileName) => byteSum + statSync(join(record.dir, fileName)).size, 0),
    );
    // When: the LIESMICH is deleted by hand, and the session changes in one step
    rmSync(join(record.dir, "LIESMICH.html"));
    store.history.record("Einsatz geändert", () => store.updateSession(sessionId, { place: "Nordstadt" }));
    // Then
    const changedExport = getSessionExportOverview(store, sessionId).lastExport!;
    expect(changedExport.missingFileNames).toEqual(["LIESMICH.html"]);
    expect(changedExport.fileKindsInFolder).not.toContain("readme");
    expect(changedExport.staleReasons).toEqual([expect.objectContaining({ kind: "changeLogSteps", stepCount: 1 })]);
  });

  it("is current, stale or never exported in the overview of all sessions", async () => {
    // Given
    setDefaults({ exportDir: out });
    const getSession = () => getProjectExportOverview(store).sessions[0]!;
    expect(getSession()).toMatchObject({ exportState: "never", sizeBytes: null, exportDurationMs: 30_000 });
    // When, Then: exported, then changed
    await exportSession();
    expect(getSession()).toMatchObject({ exportState: "current" });
    store.updateSession(sessionId, { place: "Nordstadt" });
    expect(getSession()).toMatchObject({ exportState: "stale" });
  });

  it("says how much the export of all sessions deletes once a file is no longer chosen", async () => {
    // Given
    setDefaults({ exportDir: out });
    await exportSession();
    const getSession = () => getProjectExportOverview(store).sessions[0]!;
    expect(getSession().deletedSizeBytes).toBeNull();
    const record = store.getExportRecord(sessionId)!;
    // When
    setDefaults({ exportDir: out, readme: false });
    // Then
    expect(getSession()).toMatchObject({
      exportState: "stale",
      deletedSizeBytes: statSync(join(record.dir, "LIESMICH.html")).size,
    });
  });

  it("is stale for a project whose export folder is another one now", async () => {
    setDefaults({ exportDir: out });
    await exportSession();
    setDefaults({ exportDir: createExportDir(dir, "anderswo"), originals: true });
    expect(getProjectExportOverview(store).sessions[0]).toMatchObject({
      exportState: "stale",
      sizeBytes: statSync(join(raw, "C0001.MP4")).size,
    });
  });
});
