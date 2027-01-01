/**
 * The top of the export folder with the shared LIESMICH (`apps/desktop/src/main/export/scopes/project-export-folder.ts`): an export
 * of a single session into the same folder keeps it honest, and nothing that Feldspur did not write is touched. Needs
 * ffmpeg for the test recordings, otherwise skipped.
 */
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { ProjectExportDefaults, ProjectStore } from "@feldspur/core";
import { applyImport, scanPaths } from "@feldspur/media";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { hasFFmpeg, makeSyncVideo } from "../../../../../packages/media/test/fixtures.ts";
import { openExportWindow } from "../../mock-webcontents.ts";
import { createExportFolder } from "./export-folder.ts";
import { mockPowerSaveBlocker } from "../../power-blocker.ts";

const userData = mkdtempSync(join(tmpdir(), "feldspur-userdata-"));
vi.mock("electron", () => ({
  app: { getPath: () => userData },
  ipcMain: { on: () => {}, handle: () => {} },
  powerSaveBlocker: mockPowerSaveBlocker(),
}));
const { runSessionExport } = await import("../../../src/main/export/scopes/session-export.ts");
const { abortExport, getCurrentExportRun, getProjectExportOutcome, getSessionExportOutcome } =
  await import("../../../src/main/export/export-run.ts");
const { setProjectExportDefaults } = await import("../../../src/main/export/project-export-defaults.ts");
const { runProjectExport } = await import("../../../src/main/export/scopes/project-export.ts");
const { getOneTimeExportFolder, setOneTimeExportFolder, takeUpOneTimeExportFolder } =
  await import("../../../src/main/export/one-time-export-folder.ts");
const { getSessionExportOverview } = await import("../../../src/main/export/scopes/session-export-overview.ts");
const { setWindow } = await import("../../../src/main/window/main-window.ts");

const SETTINGS = ProjectExportDefaults.parse({ video: false, roCrate: true, originals: true });

describe.skipIf(!hasFFmpeg())("the shared top of the export folder", () => {
  let folder: string;
  let raw: string;
  let out: string;
  let store: ProjectStore;
  let sessionIds: string[];
  let projectCount = 0;

  beforeAll(() => {
    folder = mkdtempSync(join(tmpdir(), "feldspur-top-"));
    raw = join(folder, "roh");
    mkdirSync(raw);
    makeSyncVideo(join(raw, "C0001.MP4"), { seconds: 2, creationTime: "2026-09-14T08:18:47.000000Z" });
  });
  afterAll(() => {
    for (const path of [folder, userData])
      rmSync(path, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  });
  beforeEach(async () => {
    out = createExportFolder(folder, `ausgabe-${++projectCount}`);
    store = ProjectStore.open(":memory:");
    store.setMeta("project_name", "Marktstudie");
    sessionIds = [];
    for (const title of ["Wochenmarkt", "Flohmarkt"]) {
      const sessionId = store.addSession({ title, date: "2026-09-14", extra: {} }).id;
      applyImport(store, sessionId, await scanPaths([raw]));
      sessionIds.push(sessionId);
    }
    return () => store.close();
  });

  const exportAll = (exportSettings = SETTINGS) =>
    runProjectExport(store, openExportWindow(setWindow).webContents, out, { exportSettings, sessionIds });
  const exportOne = (sessionId: string, exportSettings = SETTINGS, givenStore = store) =>
    runSessionExport({
      store: givenStore,
      webContents: openExportWindow(setWindow).webContents,
      sessionId,
      targetExportFolder: out,
      sessionExportOptions: { exportSettings },
    });
  const TOP_FILES = ["LIESMICH.html", "ro-crate-metadata.json", "Marktstudie.feldspur"];
  const getTopFiles = () => TOP_FILES.filter((fileName) => existsSync(join(out, fileName)));

  it("is written anew after the export of a single changed session", async () => {
    // Given
    await exportAll();
    store.updateSession(sessionIds[0]!, { place: "Nordstadt" });
    // When
    expect(await exportOne(sessionIds[0]!)).toMatchObject({ outcomeKind: "written" });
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
    for (const sessionId of sessionIds) expect(await exportOne(sessionId)).toMatchObject({ outcomeKind: "written" });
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
    expect(await exportOne(otherSessionId, SETTINGS, otherStore)).toMatchObject({ outcomeKind: "written" });
    otherStore.close();
    // Then
    expect(getTopFiles()).toEqual(TOP_FILES);
    expect(readFileSync(join(out, "LIESMICH.html"), "utf8")).toBe(readmeHtml);
  });

  it.each(TOP_FILES)("does not replace a file of the person's own: %s", async (fileName) => {
    // Given
    writeFileSync(join(out, fileName), "eigene Datei");
    // When, Then
    const outcome = await exportAll();
    expect(outcome).toMatchObject({
      isComplete: false,
      exportFolderError: { code: "main/project-export.foreignReadme" },
      pathToFix: join(out, fileName),
    });
    expect(outcome.sessions.map(({ outcome: { outcomeKind } }) => outcomeKind)).toEqual(["pending", "pending"]);
    expect(getProjectExportOutcome()).toEqual(outcome);
    await exportOne(sessionIds[0]!);
    expect(readFileSync(join(out, fileName), "utf8")).toBe("eigene Datei");
    expect(getCurrentExportRun()).toBeNull();
  });

  it("of another project is not replaced by an export of all sessions of this one", async () => {
    // Given: the folder holds the export of all sessions of another project, one of the same date and title
    const otherStore = ProjectStore.open(":memory:");
    otherStore.setMeta("project_name", "Marktstudie");
    const otherSessionId = otherStore.addSession({ title: "Wochenmarkt", date: "2026-09-14", extra: {} }).id;
    applyImport(otherStore, otherSessionId, await scanPaths([raw]));
    const exportOther = () =>
      runProjectExport(otherStore, openExportWindow(setWindow).webContents, out, {
        exportSettings: SETTINGS,
        sessionIds: [otherSessionId],
      });
    expect(await exportOther()).toMatchObject({ isComplete: true });
    const readmeHtml = readFileSync(join(out, "LIESMICH.html"), "utf8");
    // When
    const outcome = await exportAll();
    // Then
    expect(outcome.exportFolderError).toMatchObject({
      code: "main/project-export.otherProjectInFolder",
      params: { folder: out },
    });
    expect(outcome.sessions.map(({ outcome: { outcomeKind } }) => outcomeKind)).toEqual(["pending", "pending"]);
    expect(readFileSync(join(out, "LIESMICH.html"), "utf8")).toBe(readmeHtml);
    // And: a single session goes next to it, and the other project can still renew its own
    expect(await exportOne(sessionIds[0]!)).toMatchObject({
      outcomeKind: "written",
      folder: join(out, "2026-09-14_Wochenmarkt (2)"),
    });
    expect(readFileSync(join(out, "LIESMICH.html"), "utf8")).toBe(readmeHtml);
    expect(await exportOther()).toMatchObject({ isComplete: true });
    otherStore.close();
  });

  // A link to a folder needs a right of its own on Windows.
  describe.skipIf(process.platform === "win32")("reached via a link, with its copy of the project file open", () => {
    let linkedOut: string;
    let openedStore: ProjectStore;
    let projectFilePath: string;

    beforeEach(async () => {
      await exportAll();
      linkedOut = join(folder, `verweis-${projectCount}`);
      symlinkSync(out, linkedOut, "dir");
      projectFilePath = join(out, "Marktstudie.feldspur");
      openedStore = ProjectStore.open(projectFilePath);
      return () => openedStore.close();
    });

    it("keeps the open project file when a single session is exported", async () => {
      // Given
      const fileIdBefore = statSync(projectFilePath).ino;
      // When
      const outcome = await runSessionExport({
        store: openedStore,
        webContents: openExportWindow(setWindow).webContents,
        sessionId: sessionIds[0]!,
        targetExportFolder: linkedOut,
        sessionExportOptions: { exportSettings: SETTINGS },
      });
      // Then: the file the app writes into is still the one in the folder
      expect(outcome).toMatchObject({ outcomeKind: "written" });
      expect(statSync(projectFilePath).ino).toBe(fileIdBefore);
    });

    it("refuses an export of all sessions that would replace the open project file", async () => {
      // When
      const outcome = await runProjectExport(openedStore, openExportWindow(setWindow).webContents, linkedOut, {
        exportSettings: SETTINGS,
        sessionIds,
      });
      // Then
      expect(outcome.exportFolderError).toMatchObject({ code: "main/project-export.projectFileInFolder" });
      expect(getTopFiles()).toEqual(TOP_FILES);
    });
  });

  it("leaves metadata alone that someone put next to a shared LIESMICH without metadata", async () => {
    // Given: an export of all sessions without metadata; afterwards an archive adds its own
    const settings = { ...SETTINGS, roCrate: false };
    await exportAll(settings);
    writeFileSync(join(out, "ro-crate-metadata.json"), "vom Archiv");
    // When: a single session, then all are exported again
    store.updateSession(sessionIds[0]!, { place: "Nordstadt" });
    await exportOne(sessionIds[0]!, settings);
    const outcome = await exportAll(settings);
    // Then
    expect(outcome.isComplete).toBe(true);
    expect(readFileSync(join(out, "ro-crate-metadata.json"), "utf8")).toBe("vom Archiv");
    // And: with metadata of its own the export stops before it changes anything
    expect((await exportAll()).exportFolderError).toMatchObject({
      code: "main/project-export.foreignReadme",
      params: { name: "ro-crate-metadata.json" },
    });
    expect(getTopFiles()).toEqual(TOP_FILES);
  });

  it("cannot be written: the sessions are exported all the same, and the outcome says why the LIESMICH is missing", async () => {
    // Given: once the last session is written, the person puts a LIESMICH folder in the way
    const { webContents } = openExportWindow(setWindow, (exportRun) => {
      if (exportRun?.projectSessions?.at(-1)?.outcome.outcomeKind === "written")
        mkdirSync(join(out, "LIESMICH.html", "eigenes"), { recursive: true });
    });
    // When
    const outcome = await runProjectExport(store, webContents, out, { exportSettings: SETTINGS, sessionIds });
    // Then
    expect(outcome.sessions.map(({ outcome: { outcomeKind } }) => outcomeKind)).toEqual(["written", "written"]);
    expect(outcome).toMatchObject({ isComplete: false, files: [] });
    expect(outcome.exportFolderError).not.toBeNull();
    expect(getProjectExportOutcome()).toEqual(outcome);
  });

  it("is missing after a cancel in the middle, and the result says how far it came", async () => {
    // Given: an export of all sessions, cancelled once the first one is done
    const { webContents, exportRuns } = openExportWindow(setWindow, (exportRun) => {
      if (exportRun?.projectSessions?.[0]?.outcome.outcomeKind === "written") abortExport();
    });
    // When
    const result = await runProjectExport(store, webContents, out, { exportSettings: SETTINGS, sessionIds });
    // Then
    expect(result).toMatchObject({ isComplete: false });
    expect(result.sessions.map(({ outcome: { outcomeKind } }) => outcomeKind)).toEqual(["written", "pending"]);
    expect(getTopFiles()).toEqual([]);
    // And: the window was told session by session, the bar only went forward, and a reloaded one can ask for the result
    const doneFractions = exportRuns.flatMap((exportRun) => exportRun?.doneFraction ?? []);
    expect(doneFractions).toEqual(doneFractions.toSorted((a, b) => a - b));
    expect(getProjectExportOutcome()).toEqual(result);
  });

  it("forgets how the export of all sessions ended once a single session is exported after it", async () => {
    // Given: an export of all sessions that stopped at its folder; its result is not closed (the person is in a room)
    writeFileSync(join(out, "LIESMICH.html"), "eigene Datei");
    const outcome = await exportAll();
    expect(outcome.sessions.map(({ outcome: { outcomeKind } }) => outcomeKind)).toEqual(["pending", "pending"]);
    expect(getProjectExportOutcome()).toEqual(outcome);
    // When
    expect(await exportOne(sessionIds[0]!)).toMatchObject({ outcomeKind: "written" });
    // Then: the overview has no result to show whose rows no longer hold
    expect(getProjectExportOutcome()).toBeNull();
  });

  it("sets folders for one time aside while all sessions go into the export folder, and while a stop there is shown", async () => {
    // Given: the first session's folder contains a file of the user's own that has the same name as a copy; both
    // sessions have a one-time export folder
    setProjectExportDefaults(store, { ...SETTINGS, exportFolder: out });
    const [stoppedId, writtenId] = sessionIds as [string, string];
    const written = await exportOne(stoppedId);
    if (written.outcomeKind !== "written") throw new Error("no export");
    const copyName = store.getExportRecord(stoppedId)!.files.find((fileName) => fileName.startsWith("Originale/"))!;
    await exportOne(stoppedId, { ...SETTINGS, originals: false });
    const ownPath = join(written.folder, copyName);
    mkdirSync(dirname(ownPath), { recursive: true });
    writeFileSync(ownPath, "my own");
    const oneTimeFolder = createExportFolder(folder, `einmalig-${projectCount}`);
    for (const sessionId of sessionIds) setOneTimeExportFolder(sessionId, oneTimeFolder);
    // When: all sessions are exported
    const parentFoldersWhileRunning = new Set<string | undefined>();
    const { webContents } = openExportWindow(setWindow, (exportRun) => {
      if (exportRun?.sessionId)
        parentFoldersWhileRunning.add(
          getSessionExportOverview(store, exportRun.sessionId).sessionExportFolder?.parentFolder,
        );
    });
    const { sessions } = await runProjectExport(store, webContents, out, { exportSettings: SETTINGS, sessionIds });
    // Then: the room named the export folder all the time
    expect([...parentFoldersWhileRunning]).toEqual([out]);
    expect(sessions.map(({ outcome: { outcomeKind } }) => outcomeKind).toSorted()).toEqual(["failed", "written"]);
    // And: it goes on doing so for the session that stopped, with the file to be shown; for the other one it is over
    expect(getSessionExportOutcome(stoppedId)).toMatchObject({ targetExportFolder: out, pathToFix: ownPath });
    expect(getSessionExportOverview(store, stoppedId).oneTimeExportFolder).toBeNull();
    expect(getOneTimeExportFolder(store, writtenId)).toBe(oneTimeFolder);
    // When, Then: the card about the stop is closed
    takeUpOneTimeExportFolder(stoppedId);
    expect(getOneTimeExportFolder(store, stoppedId)).toBe(oneTimeFolder);
  });
});
