/**
 * Issue #116: checking the originals is the first step of the export, after choosing the folder. If it finds something,
 * the export stops before anything is written and returns the chosen folder.
 */
import {
  mkdirSync,
  mkdtempSync,
  openSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  writeSync,
  closeSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ProjectExportDefaults, ProjectStore } from "@feldspur/core";
import { applyImport, compareExport, planExportFiles, scanPaths } from "@feldspur/media";
import { afterAll, beforeAll, describe, expect, it, vi } from "vite-plus/test";
import { hasFFmpeg, makeSyncVideo } from "../../../../../packages/media/test/fixtures.ts";
import type { ExportProgress } from "../../../src/shared/api/index.ts";
import { openExportWindow } from "../../mock-webcontents.ts";
import { createExportFolder } from "./export-folder.ts";
import { mockPowerSaveBlocker } from "../../power-blocker.ts";

const userData = mkdtempSync(join(tmpdir(), "feldspur-userdata-"));
const power = vi.hoisted(() => ({ blocker: null as unknown as ReturnType<typeof mockPowerSaveBlocker> }));
vi.mock("electron", () => ({
  app: { getPath: () => userData },
  ipcMain: { on: () => {}, handle: () => {} },
  powerSaveBlocker: (power.blocker = mockPowerSaveBlocker()),
}));
const { runSessionExport } = await import("../../../src/main/export/scopes/session-export.ts");
const { abortExport, isExportRunning } = await import("../../../src/main/export/export-run.ts");
const { getExportSettings } = await import("../../../src/main/export/export-settings.ts");
const { getExpectedOriginalStates } = await import("../../../src/main/originals/originals.ts");
const { setWindow } = await import("../../../src/main/window/main-window.ts");

describe.skipIf(!hasFFmpeg())("export: checking originals as the first step", () => {
  let folder: string;
  let video: string;
  let store: ProjectStore;
  let sessionId: string;

  beforeAll(async () => {
    folder = mkdtempSync(join(tmpdir(), "feldspur-check-"));
    const raw = join(folder, "roh");
    mkdirSync(raw);
    video = join(raw, "C0001.MP4");
    makeSyncVideo(video, { seconds: 4, creationTime: "2026-09-14T08:18:47.000000Z" });
    store = ProjectStore.open(":memory:");
    sessionId = store.addSession({ title: "Testmarkt", date: "2026-09-14", extra: {} }).id;
    applyImport(store, sessionId, await scanPaths([raw]));
  });
  afterAll(() => {
    store?.close();
    rmSync(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
    rmSync(userData, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  });

  const WITHOUT_VIDEO = ProjectExportDefaults.parse({ video: false });
  /** Exports into the folder; `steps` is the progress as the window was told it. */
  const exportInto = async (
    targetExportFolder: string,
    { onStep = () => {}, ...options }: { video?: boolean; acceptOriginals?: boolean; onStep?: () => void } = {},
  ) => {
    const steps: ExportProgress[] = [];
    const { webContents } = openExportWindow(setWindow, (exportRun) => {
      if (!exportRun?.exportProgress) return;
      steps.push(exportRun.exportProgress);
      onStep();
    });
    const exportSettings = { ...WITHOUT_VIDEO, video: options.video ?? false };
    const { acceptOriginals } = options;
    const job = {
      store,
      webContents,
      sessionId,
      targetExportFolder,
      sessionExportOptions: { exportSettings, acceptOriginals },
    };
    return { outcome: await runSessionExport(job), steps };
  };

  it("checks the originals first (progress in bytes) and then exports", async () => {
    // When: exporting
    const { outcome, steps } = await exportInto(createExportFolder(folder, "ok"));
    expect(outcome).toMatchObject({
      outcomeKind: "written",
      originalsCheckCounts: { unchangedCount: 1, missingCount: 0, changedCount: 0 },
    });
    // Then: the check is the first step and counts the file's bytes
    expect(steps[0]?.exportStep).toBe("originalsCheck");
    const checks = steps.filter((step) => step.exportStep === "originalsCheck");
    expect(checks.at(-1)).toMatchObject({ done: checks.at(-1)!.total });
    expect(checks.at(-1)!.total).toBe(store.listSources(sessionId)[0]!.sizeBytes);
    // Then: all check steps come before the first step that writes
    const firstOther = steps.findIndex((step) => step.exportStep !== "originalsCheck");
    expect(steps.slice(firstOther).some((step) => step.exportStep === "originalsCheck")).toBe(false);
  });

  it("stops on a changed original without writing, and names the chosen folder", async () => {
    // Given: the video has the same size but different content (only the checksum finds that)
    const fd = openSync(video, "r+");
    writeSync(fd, Buffer.from("FELDSPUR"), 0, 8, 2000);
    closeSync(fd);
    // When: exporting, the export stops without creating the folder, and names it
    const parent = createExportFolder(folder, "veraendert");
    const { outcome } = await exportInto(parent);
    expect(outcome).toMatchObject({
      outcomeKind: "held",
      targetExportFolder: parent,
      originalsCheck: { blocking: [], warnings: [expect.any(String)] },
    });
    expect(readdirSync(parent)).toEqual([]);
    expect(isExportRunning()).toBe(false);

    // When: “Trotzdem ausgeben” (export anyway) is chosen, the export follows after the same check
    const { outcome: acceptedOutcome } = await exportInto(parent, { acceptOriginals: true });
    expect(acceptedOutcome).toMatchObject({ outcomeKind: "written", originalsCheckCounts: { changedCount: 1 } });
    // Then: the companion log says so, and the next export would leave it in the folder
    const lastExport = store.getExportRecord(sessionId)!;
    const companionLogName = lastExport.files.find((fileName) => fileName.endsWith("_Begleitprotokoll.csv"))!;
    expect(readFileSync(join(lastExport.folder, companionLogName), "utf8")).toContain(";geändert;");
    const plannedCompanionLog = planExportFiles(store, sessionId, {
      exportSettings: getExportSettings(store, sessionId, WITHOUT_VIDEO),
      lastExport,
      sessionExportFolder: lastExport.folder,
      originalStates: getExpectedOriginalStates(store.listSources(sessionId)),
    }).find((plannedFile) => plannedFile.exportFileKind === "companionLog");
    expect(plannedCompanionLog?.nextAction).toBe("keep");
    // Then: the export counts as current (the check changes nothing in the state)
    const settings = getExportSettings(store, sessionId, WITHOUT_VIDEO);
    expect(compareExport(store, store.getExportRecord(sessionId)!, settings).staleReasons).toEqual([]);
  });

  it("stops on a missing required file even with acceptOriginals", async () => {
    // Given: the video has disappeared
    const away = `${video}.weg`;
    renameSync(video, away);
    try {
      // When: exporting anyway, the export stops without writing
      const { outcome } = await exportInto(createExportFolder(folder, "fehlt"), { video: true, acceptOriginals: true });
      expect(outcome).toMatchObject({ outcomeKind: "held", originalsCheck: { blocking: [expect.any(String)] } });
      expect(readdirSync(join(folder, "fehlt"))).toEqual([]);
    } finally {
      renameSync(away, video);
    }
  });

  it("can be cancelled already during the check", async () => {
    // Given: the file has a new timestamp, so the checksum does not come from the cache
    const fd = openSync(video, "r+");
    writeSync(fd, Buffer.from("feldspur"), 0, 8, 2000);
    closeSync(fd);
    // When: cancelled during the check
    const { outcome } = await exportInto(createExportFolder(folder, "abbruch"), { onStep: abortExport });
    // Then: the app reports the cancellation and has written nothing
    expect(outcome).toMatchObject({ outcomeKind: "cancelled", exportFiles: [] });
    expect(readdirSync(join(folder, "abbruch"))).toEqual([]);
    expect(isExportRunning()).toBe(false);
  });
});
