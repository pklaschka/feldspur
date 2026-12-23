/**
 * The top of the output folder with the shared LIESMICH (`apps/desktop/src/main/project-export-folder.ts`): an export of
 * a single session into the same folder keeps it honest, and nothing that Feldspur did not write is touched. Needs
 * ffmpeg for the test recordings, otherwise skipped.
 */
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ExportDefaults, ProjectStore } from "@feldspur/core";
import { applyImport, scanPaths } from "@feldspur/media";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { hasFFmpeg, makeSyncVideo } from "../../../packages/media/test/fixtures.ts";
import { openOutputWindow } from "./fake-webcontents.ts";
import { createOutputDir } from "./output-dir.ts";
import { fakePowerSaveBlocker } from "./power-blocker.ts";

const userData = mkdtempSync(join(tmpdir(), "feldspur-userdata-"));
vi.mock("electron", () => ({
  app: { getPath: () => userData },
  ipcMain: { on: () => {}, handle: () => {} },
  powerSaveBlocker: fakePowerSaveBlocker(),
}));
const { runSessionExport } = await import("../src/main/export.ts");
const { abortExport, getCurrentOutputRun, getProjectOutputOutcome } = await import("../src/main/export-run.ts");
const { runProjectExport } = await import("../src/main/project-export.ts");
const { setWindow } = await import("../src/main/state.ts");

const SETTINGS = ExportDefaults.parse({ video: false, roCrate: true, originals: true });

describe.skipIf(!hasFFmpeg())("the shared top of the output folder", () => {
  let dir: string;
  let raw: string;
  let out: string;
  let store: ProjectStore;
  let sessionIds: string[];
  let projectCount = 0;

  beforeAll(() => {
    dir = mkdtempSync(join(tmpdir(), "feldspur-top-"));
    raw = join(dir, "roh");
    mkdirSync(raw);
    makeSyncVideo(join(raw, "C0001.MP4"), { seconds: 2, creationTime: "2026-09-14T08:18:47.000000Z" });
  });
  afterAll(() => {
    for (const path of [dir, userData]) rmSync(path, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  });
  beforeEach(async () => {
    out = createOutputDir(dir, `ausgabe-${++projectCount}`);
    store = ProjectStore.open(":memory:");
    store.setMeta("name", "Marktstudie");
    sessionIds = [];
    for (const title of ["Wochenmarkt", "Flohmarkt"]) {
      const sessionId = store.addSession({ title, date: "2026-09-14", extra: {} }).id;
      applyImport(store, sessionId, await scanPaths([raw]));
      sessionIds.push(sessionId);
    }
    return () => store.close();
  });

  const exportAll = (settings = SETTINGS) =>
    runProjectExport(store, openOutputWindow(setWindow).webContents, out, { settings, sessionIds });
  const exportOne = (sessionId: string, settings = SETTINGS, givenStore = store) =>
    runSessionExport({
      store: givenStore,
      webContents: openOutputWindow(setWindow).webContents,
      sessionId,
      parentDir: out,
      options: { settings },
    });
  const TOP_FILES = ["LIESMICH.html", "ro-crate-metadata.json", "Marktstudie.feldspur"];
  const getTopFiles = () => TOP_FILES.filter((fileName) => existsSync(join(out, fileName)));

  it("is written anew after the export of a single changed session", async () => {
    // Given
    await exportAll();
    store.updateSession(sessionIds[0]!, { place: "Nordstadt" });
    // When
    expect(await exportOne(sessionIds[0]!)).toMatchObject({ kind: "written" });
    // Then
    expect(getTopFiles()).toEqual(TOP_FILES);
    expect(readFileSync(join(out, "LIESMICH.html"), "utf8")).toContain("Nordstadt");
  });

  it("disappears with the export of a single session while another one is out of date", async () => {
    // Given: both sessions changed
    await exportAll();
    for (const sessionId of sessionIds) store.updateSession(sessionId, { place: "Nordstadt" });
    // When: only one is exported
    await exportOne(sessionIds[0]!);
    // Then
    expect(getTopFiles()).toEqual([]);
  });

  it("is never created by the export of a single session", async () => {
    for (const sessionId of sessionIds) expect(await exportOne(sessionId)).toMatchObject({ kind: "written" });
    expect(getTopFiles()).toEqual([]);
  });

  it("of another project in the same folder stays as it is", async () => {
    // Given: the folder holds the export of all sessions of this project
    await exportAll();
    const readmeHtml = readFileSync(join(out, "LIESMICH.html"), "utf8");
    // When: a session of another project is exported into it
    const otherStore = ProjectStore.open(":memory:");
    const otherSessionId = otherStore.addSession({ title: "Hafen", date: "2026-10-01", extra: {} }).id;
    applyImport(otherStore, otherSessionId, await scanPaths([raw]));
    expect(await exportOne(otherSessionId, SETTINGS, otherStore)).toMatchObject({ kind: "written" });
    otherStore.close();
    // Then
    expect(getTopFiles()).toEqual(TOP_FILES);
    expect(readFileSync(join(out, "LIESMICH.html"), "utf8")).toBe(readmeHtml);
  });

  it.each(TOP_FILES)("does not replace a file of the person's own: %s", async (fileName) => {
    // Given
    writeFileSync(join(out, fileName), "eigene Datei");
    // When, Then
    await expect(exportAll()).rejects.toThrow("main/project-export.foreignReadme");
    await exportOne(sessionIds[0]!);
    expect(readFileSync(join(out, fileName), "utf8")).toBe("eigene Datei");
    expect(getCurrentOutputRun()).toBeNull();
  });

  it("is missing after a cancel in the middle, and the result says how far it came", async () => {
    // Given: an export of all sessions, cancelled once the first one is done
    const { webContents, outputRuns } = openOutputWindow(setWindow, (outputRun) => {
      if (outputRun?.projectSessions?.[0]?.outcome === "written") abortExport();
    });
    // When
    const result = await runProjectExport(store, webContents, out, { settings: SETTINGS, sessionIds });
    // Then
    expect(result).toMatchObject({ cancelled: true, complete: false });
    expect(result.sessions.map(({ outcome }) => outcome)).toEqual(["written", "pending"]);
    expect(getTopFiles()).toEqual([]);
    // And: the window was told session by session, the bar only went forward, and a reloaded one can ask for the result
    const doneFractions = outputRuns.flatMap((outputRun) => outputRun?.doneFraction ?? []);
    expect(doneFractions).toEqual(doneFractions.toSorted((a, b) => a - b));
    expect(getProjectOutputOutcome()).toEqual(result);
  });
});
