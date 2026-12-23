/**
 * What the room “Ausgabe” and the dialog “Alle Einsätze ausgeben” show before an export
 * (`apps/desktop/src/main/session-output-overview.ts`, `project-output-overview.ts`). The parts with recordings need
 * ffmpeg, otherwise skipped.
 */
import { mkdirSync, mkdtempSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ExportDefaults, ProjectStore } from "@feldspur/core";
import { createPlainDateTimeMs } from "@feldspur/core/time";
import { applyImport, scanPaths } from "@feldspur/media";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { hasFFmpeg, makeSyncVideo } from "../../../packages/media/test/fixtures.ts";
import { openOutputWindow } from "./fake-webcontents.ts";
import { createOutputDir } from "./output-dir.ts";
import { fakePowerSaveBlocker } from "./power-blocker.ts";

const userData = mkdtempSync(join(tmpdir(), "feldspur-userdata-"));
/** The project's defaults, given by each test: how they are stored is tested in `export-defaults.test.ts`. */
const project = vi.hoisted(() => ({ exportDefaults: null as unknown }));
vi.mock("electron", () => ({
  app: { getPath: () => userData },
  ipcMain: { on: () => {}, handle: () => {} },
  powerSaveBlocker: fakePowerSaveBlocker(),
}));
vi.mock("../src/main/export-defaults.ts", () => ({ getExportDefaults: () => project.exportDefaults }));
const { runSessionExport } = await import("../src/main/export.ts");
const { getMontageIdChange, getSessionOutputOverview } = await import("../src/main/session-output-overview.ts");
const { getProjectOutputOverview } = await import("../src/main/project-output-overview.ts");
const { setWindow } = await import("../src/main/state.ts");

const setDefaults = (exportDefaults: Partial<ExportDefaults>) =>
  (project.exportDefaults = ExportDefaults.parse({ video: false, ...exportDefaults }));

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
  it("has an overview, also without an output folder", () => {
    // Given
    setDefaults({ video: true });
    const store = ProjectStore.open(":memory:");
    const sessionId = store.addSession({ title: "Leer", date: "2026-09-16", extra: {} }).id;
    // When, Then
    expect(getSessionOutputOverview(store, sessionId)).toMatchObject({
      exportability: "nothingTimed",
      sessionOutputDir: null,
      outputDirState: "notChosen",
      montageDurationMs: 0,
      lastExport: null,
    });
    expect(getProjectOutputOverview(store)).toEqual({
      outputDir: null,
      outputDirState: "notChosen",
      sessions: [
        {
          sessionId,
          title: "Leer",
          plainDateString: "2026-09-16",
          exportState: "empty",
          sizeBytes: null,
          exportDurationMs: null,
        },
      ],
    });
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
    out = createOutputDir(dir, `ausgabe-${++testCount}`);
    store = ProjectStore.open(":memory:");
    sessionId = store.addSession({ title: "Testmarkt", date: "2026-09-14", extra: {} }).id;
    applyImport(store, sessionId, await scanPaths([raw]));
    return () => store.close();
  });
  const exportSession = async () => {
    const { webContents } = openOutputWindow(setWindow);
    const settings = project.exportDefaults as ExportDefaults;
    const outcome = await runSessionExport({ store, webContents, sessionId, parentDir: out, options: { settings } });
    expect(outcome).toMatchObject({ kind: "written" });
  };

  it("says where the export goes and estimates what it cannot measure", () => {
    // Given: originals chosen, montage video not
    setDefaults({ outputDir: out, originals: true });
    // When
    const overview = getSessionOutputOverview(store, sessionId);
    // Then: the folder can be created, so it is ready
    expect(overview).toMatchObject({
      exportability: "exportable",
      sessionOutputDir: { parentDir: out, folderName: "2026-09-14_Testmarkt" },
      outputDirState: "ready",
      lastExport: null,
      // The camera wrote 08:18:47 UTC, in Berlin two hours more
      firstLinePlainDateTimeMs: createPlainDateTimeMs(2026, 9, 14, 10, 18, 47),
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
    setDefaults({ outputDir: out });
    await exportSession();
    const { montageId, lastExport } = getSessionOutputOverview(store, sessionId);
    expect(lastExport).toMatchObject({
      montageId,
      missingFileNames: [],
      changeReasons: [],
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
    const changedExport = getSessionOutputOverview(store, sessionId).lastExport!;
    expect(changedExport.missingFileNames).toEqual(["LIESMICH.html"]);
    expect(changedExport.fileKindsInFolder).not.toContain("readme");
    expect(changedExport.changeReasons).toEqual([expect.objectContaining({ kind: "changeLogSteps", stepCount: 1 })]);
  });

  it("is current, stale or never exported in the overview of all sessions", async () => {
    // Given
    setDefaults({ outputDir: out });
    const getSession = () => getProjectOutputOverview(store).sessions[0]!;
    expect(getSession()).toMatchObject({ exportState: "never", sizeBytes: null, exportDurationMs: 30_000 });
    // When, Then: exported, then changed
    await exportSession();
    expect(getSession()).toMatchObject({ exportState: "current" });
    store.updateSession(sessionId, { place: "Nordstadt" });
    expect(getSession()).toMatchObject({ exportState: "stale" });
  });

  it("is stale for a project whose output folder is another one now", async () => {
    setDefaults({ outputDir: out });
    await exportSession();
    setDefaults({ outputDir: createOutputDir(dir, "anderswo"), originals: true });
    expect(getProjectOutputOverview(store).sessions[0]).toMatchObject({
      exportState: "stale",
      sizeBytes: statSync(join(raw, "C0001.MP4")).size,
    });
  });
});
