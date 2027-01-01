/**
 * “Ausgeben” (export) step while folders and names change (`apps/desktop/src/main/export/export-folder.ts`): what the person
 * put into a folder stays, what lies in other export folders stays, and every place of the UI speaks of the same last
 * export. Needs ffmpeg, otherwise skipped.
 */
import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  utimesSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { ProjectExportDefaults, ProjectStore } from "@feldspur/core";
import { applyImport, isExportCurrent, scanPaths } from "@feldspur/media";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { hasFFmpeg, makeSyncVideo } from "../../../../../packages/media/test/fixtures.ts";
import { createExportFolder } from "./export-folder.ts";
import { openExportWindow } from "../../mock-webcontents.ts";
import { mockPowerSaveBlocker } from "../../power-blocker.ts";

const userData = mkdtempSync(join(tmpdir(), "feldspur-userdata-"));
vi.mock("electron", () => ({
  app: { getPath: () => userData },
  ipcMain: { on: () => {}, handle: () => {} },
  powerSaveBlocker: mockPowerSaveBlocker(),
}));
const { runSessionExport } = await import("../../../src/main/export/scopes/session-export.ts");
const { abortExport, getSessionExportOutcome } = await import("../../../src/main/export/export-run.ts");
const { getOneTimeExportFolder, setOneTimeExportFolder } =
  await import("../../../src/main/export/one-time-export-folder.ts");
const { setWindow } = await import("../../../src/main/window/main-window.ts");
const { getExportStatus, getOverviewSessions } = await import("../../../src/main/export/export-settings.ts");
const { runProjectExport } = await import("../../../src/main/export/scopes/project-export.ts");
const { getProjectExportDefaults, setProjectExportDefaults } =
  await import("../../../src/main/export/project-export-defaults.ts");
const { getProjectExportOverview } = await import("../../../src/main/export/scopes/project-export-overview.ts");
const { getSessionExportOverview } = await import("../../../src/main/export/scopes/session-export-overview.ts");

const SETTINGS = ProjectExportDefaults.parse({ video: false, roCrate: false });

describe.skipIf(!hasFFmpeg())("Export while folders and names change", () => {
  let folder: string;
  let store: ProjectStore;
  let sessionId: string;
  let testNumber = 0;
  let out: string;

  beforeAll(() => {
    folder = mkdtempSync(join(tmpdir(), "feldspur-folders-"));
    makeSyncVideo(join(createExportFolder(folder, "roh"), "C0001.MP4"), {
      seconds: 2,
      creationTime: "2026-09-14T08:18:47.000000Z",
    });
  });
  beforeEach(async () => {
    out = createExportFolder(folder, `ausgabe-${++testNumber}`);
    store = ProjectStore.open(":memory:");
    sessionId = store.addSession({ title: "Wochenmarkt", date: "2026-09-14", extra: {} }).id;
    applyImport(store, sessionId, await scanPaths([join(folder, "roh")]));
    setProjectExportDefaults(store, { ...SETTINGS, exportFolder: out });
    return () => store.close();
  });
  afterAll(() => {
    rmSync(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
    rmSync(userData, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  });

  /** Exports into a folder and returns the session's folder there. */
  const exportTo = async (targetExportFolder: string, exportSettings: ProjectExportDefaults = SETTINGS) => {
    const { webContents } = openExportWindow(setWindow);
    const outcome = await runSessionExport({
      store,
      webContents,
      sessionId,
      targetExportFolder,
      sessionExportOptions: { exportSettings },
    });
    if (outcome.outcomeKind !== "written") throw new Error(`no export: ${JSON.stringify(outcome)}`);
    return outcome.folder;
  };

  /** Exports although something is in the way, and returns the error. */
  const failToExport = async (exportSettings: ProjectExportDefaults) => {
    const { webContents } = openExportWindow(setWindow);
    const outcome = await runSessionExport({
      store,
      webContents,
      sessionId,
      targetExportFolder: out,
      sessionExportOptions: { exportSettings },
    });
    return outcome.outcomeKind === "failed" ? outcome.error : outcome;
  };

  /** What the room “Ausgabe”, “Offen”, the project overview and “Alle Einsätze ausgeben” say of the last export. */
  const getLastExports = () => {
    const roomExport = getSessionExportOverview(store, sessionId).lastExport;
    const openWorkExport = getExportStatus(store, sessionId);
    return {
      roomFolder: roomExport?.folder,
      openWorkFolder: openWorkExport?.lastExport.folder,
      isStaleInRoom: roomExport && !isExportCurrent(roomExport),
      isStaleInOpenWork: openWorkExport && !isExportCurrent(openWorkExport),
      inOverview: getOverviewSessions(store)[0]!.exported,
      inDialog: getProjectExportOverview(store).sessions[0]!.exportState,
    };
  };

  it("leaves a folder alone that the person put in the place of a deleted export", async () => {
    // Given: an export with everything; its folder was deleted and the person made one of the same name
    const sessionExportFolder = await exportTo(out, { ...SETTINGS, originals: true });
    const copyPath = store.getExportRecord(sessionId)!.files.find((fileName) => fileName.startsWith("Originale/"))!;
    rmSync(sessionExportFolder, { recursive: true });
    mkdirSync(join(sessionExportFolder, copyPath, ".."), { recursive: true });
    for (const fileName of ["LIESMICH.html", "manifest-sha256.txt", copyPath])
      writeFileSync(join(sessionExportFolder, fileName), "my own");
    const ownFiles = readFolder(sessionExportFolder);
    // When: exported again, twice
    const newFolder = await exportTo(out);
    const againFolder = await exportTo(out);
    // Then: into a folder next to it, and what the person put there is as before
    expect(basename(newFolder)).toBe("2026-09-14_Wochenmarkt (2)");
    expect(againFolder).toBe(newFolder);
    expect(readFolder(sessionExportFolder)).toEqual(ownFiles);
  });

  it("says exactly what changed after the export, also when the clock was set back since", async () => {
    // Given: a step, an export, and a clock that has been set back since
    const changePlace = (label: string, place: string) =>
      store.history.record(label, () => store.updateSession(sessionId, { place }));
    changePlace("Vor der Ausgabe", "Südstadt");
    await exportTo(out);
    store.saveExportRecord({ ...store.getExportRecord(sessionId)!, exportedAt: "2100-01-01T00:00:00.000Z" });
    // When
    changePlace("Nach der Ausgabe", "Nordstadt");
    // Then
    expect(getSessionExportOverview(store, sessionId).lastExport!.staleReasons).toEqual([
      {
        staleReasonKind: "sessionPartChanged",
        sessionPart: "sessionDetails",
        addedItemCount: 0,
        changedItemCount: 1,
        removedItemCount: 0,
      },
    ]);
  });

  it("writes where its record says, after a rename in upper and lower case only and the person's own folder", async () => {
    // Given: an export, the session renamed in case only and exported again, then the folder made the person's own
    const sessionExportFolder = await exportTo(out);
    store.updateSession(sessionId, { title: "wochenmarkt" });
    expect(await exportTo(out)).toBe(sessionExportFolder);
    rmSync(sessionExportFolder, { recursive: true });
    mkdirSync(sessionExportFolder);
    writeFileSync(join(sessionExportFolder, "Notiz.txt"), "my own");
    // When
    const newFolder = await exportTo(out);
    // Then: next to it also where “…_wochenmarkt” would be another folder, and the record names the written folder
    expect(basename(newFolder)).toBe("2026-09-14_wochenmarkt (2)");
    expect(getLastExports().roomFolder).toBe(newFolder);
    expect(readdirSync(out).toSorted()).toEqual([basename(sessionExportFolder), basename(newFolder)]);
    expect(await exportTo(out)).toBe(newFolder);
  });

  it.each`
    whatHappened                  | keepFile
    ${"was emptied"}              | ${() => false}
    ${"holds only one file more"} | ${(fileName: string) => fileName.endsWith(".docx")}
  `("goes on in its folder if that $whatHappened", async ({ keepFile }) => {
    // Given
    const sessionExportFolder = await exportTo(out);
    for (const fileName of readdirSync(sessionExportFolder))
      if (!keepFile(fileName)) rmSync(join(sessionExportFolder, fileName));
    // When, Then
    expect(await exportTo(out)).toBe(sessionExportFolder);
  });

  it("does not delete a LIESMICH the person put next to an export without one", async () => {
    // Given: a finished export without LIESMICH, checksum list and metadata, and files of the person with these names
    const settings = { ...SETTINGS, readme: false, manifest: false };
    const sessionExportFolder = await exportTo(out, settings);
    const ownPaths = ["LIESMICH.html", "manifest-sha256.txt", "ro-crate-metadata.json"].map((fileName) =>
      join(sessionExportFolder, fileName),
    );
    for (const path of ownPaths) writeFileSync(path, "my own");
    setProjectExportDefaults(store, { ...settings, exportFolder: out });
    // Then: the room does not announce a deletion
    const { plannedExportFiles } = getSessionExportOverview(store, sessionId);
    expect(plannedExportFiles.filter(({ nextAction }) => nextAction === "remove")).toEqual([]);
    // When
    await exportTo(out, settings);
    // Then
    expect(ownPaths.map((path) => readFileSync(path, "utf8"))).toEqual(["my own", "my own", "my own"]);
  });

  it.each`
    incident                      | happen
    ${"right after"}              | ${() => {}}
    ${"after a cancelled export"} | ${() => store.saveExportRecord({ ...store.getExportRecord(sessionId)!, isIncomplete: true })}
  `("stops before it overwrites a file of the person's own, $incident", async ({ happen }) => {
    // Given: an export without LIESMICH; the person puts their own there, made from one of Feldspur's
    const settings = { ...SETTINGS, readme: false };
    const sessionExportFolder = await exportTo(out, settings);
    happen();
    const ownPath = join(sessionExportFolder, "LIESMICH.html");
    writeFileSync(ownPath, '<meta name="generator" content="Feldspur"> with my own notes');
    const filesBefore = readFolder(sessionExportFolder);
    // When: exported with LIESMICH
    const error = await failToExport(SETTINGS);
    // Then: it names the file, and the folder is as before
    expect(error).toMatchObject({
      code: "media/export.foreignFileInFolder",
      params: { folderName: "2026-09-14_Wochenmarkt", fileName: "LIESMICH.html" },
    });
    expect(readFolder(sessionExportFolder)).toEqual(filesBefore);
    // And: the main process knows which file to show
    expect(getSessionExportOutcome(sessionId)).toMatchObject({ outcomeKind: "failed", pathToFix: ownPath });
    // When: without LIESMICH, then it stays; once it is put away, everything goes on as usual
    await exportTo(out, settings);
    expect(readFileSync(ownPath, "hex")).toBe(filesBefore[ownPath]);
    rmSync(ownPath);
    expect(await exportTo(out)).toBe(sessionExportFolder);
    expect(await exportTo(out)).toBe(sessionExportFolder);
  });

  it("stops at a file of its last export that the person changed, until it is out of the way", async () => {
    // Given: an export; the person writes notes into the session transcript
    const sessionExportFolder = await exportTo(out);
    const transcriptPath = join(sessionExportFolder, "2026-09-14_Wochenmarkt.docx");
    writeFileSync(transcriptPath, "meine Notizen");
    const filesBefore = readFolder(sessionExportFolder);
    const recordBefore = store.getExportRecord(sessionId);
    // When
    const error = await failToExport(SETTINGS);
    // Then: it names the file, nothing changed, and the main process knows which file to show
    expect(error).toMatchObject({
      code: "media/export.changedFileInFolder",
      params: { folderName: "2026-09-14_Wochenmarkt", fileName: "2026-09-14_Wochenmarkt.docx" },
    });
    expect(readFolder(sessionExportFolder)).toEqual(filesBefore);
    expect(store.getExportRecord(sessionId)).toEqual(recordBefore);
    expect(getSessionExportOutcome(sessionId)).toMatchObject({ outcomeKind: "failed", pathToFix: transcriptPath });
    // And: “Alle Einsätze ausgeben” leaves the session alone while its export is current, and stops at the file in the
    // same way once it would write the session
    const { exportFolder: _exportFolder, ...exportSettings } = getProjectExportDefaults(store);
    const exportAllSessions = async () => {
      const { webContents } = openExportWindow(setWindow);
      return (await runProjectExport(store, webContents, out, { exportSettings, sessionIds: [sessionId] })).sessions;
    };
    expect(await exportAllSessions()).toMatchObject([{ outcome: { outcomeKind: "unchanged" } }]);
    store.updateSession(sessionId, { place: "Nordstadt" });
    expect(await exportAllSessions()).toMatchObject([
      { outcome: { outcomeKind: "failed", error: { code: "media/export.changedFileInFolder" } } },
    ]);
    expect(readFolder(sessionExportFolder)).toEqual(filesBefore);
    // When: the person renames the file
    const renamedPath = join(sessionExportFolder, "Meine Notizen.docx");
    renameSync(transcriptPath, renamedPath);
    // Then: the export goes on in the same folder, twice, and the renamed file stays
    expect(await exportTo(out)).toBe(sessionExportFolder);
    expect(await exportTo(out)).toBe(sessionExportFolder);
    expect(readFileSync(transcriptPath).subarray(0, 2).toString()).toBe("PK");
    expect(readFileSync(renamedPath, "utf8")).toBe("meine Notizen");
  });

  it("does not stop at files that only have another time, and says that it reads them", async () => {
    // Given: an export with checksum list; the folder was copied without the times of its files
    const sessionExportFolder = await exportTo(out);
    expect(readdirSync(sessionExportFolder)).toContain("manifest-sha256.txt");
    const dayAgo = new Date(Date.now() - 24 * 3_600_000);
    for (const path of Object.keys(readFolder(sessionExportFolder))) utimesSync(path, dayAgo, dayAgo);
    store.updateSession(sessionId, { place: "Nordstadt" });
    // When: exported again
    const { webContents, exportRuns } = openExportWindow(setWindow);
    const outcome = await runSessionExport({
      store,
      webContents,
      sessionId,
      targetExportFolder: out,
      sessionExportOptions: { exportSettings: SETTINGS },
    });
    // Then: it goes through; before the first file the window was told the step and how many files are read
    expect(outcome).toMatchObject({ outcomeKind: "written", folder: sessionExportFolder });
    const stepsBeforeWriting = exportRuns.flatMap((exportRun) =>
      exportRun?.exportProgress && exportRun.exportProgress.exportFiles === null ? [exportRun.exportProgress] : [],
    );
    expect(stepsBeforeWriting).toContainEqual(expect.objectContaining({ exportStep: "checksumList", done: 0 }));
    expect(stepsBeforeWriting.find(({ exportStep }) => exportStep === "checksumList")!.total).toBeGreaterThan(1);
    expect(store.getExportRecord(sessionId)).toMatchObject({ isIncomplete: false });
  });

  it("never stops on the way through export, export again, cancelled export, renamed session, export again", async () => {
    const exportSettings = { ...SETTINGS, originals: true, roCrate: true };
    /** Cancels once the first file of the export lies in the folder. */
    const cancelExport = async () => {
      const { webContents } = openExportWindow(setWindow, (exportRun) => {
        if (exportRun?.exportProgress?.exportFiles?.some(({ state }) => state === "done")) abortExport();
      });
      const outcome = await runSessionExport({
        store,
        webContents,
        sessionId,
        targetExportFolder: out,
        sessionExportOptions: { exportSettings },
      });
      expect(outcome.outcomeKind).toBe("cancelled");
    };
    const exportAllSessions = async (outcomeKind: "written" | "unchanged") => {
      const { webContents } = openExportWindow(setWindow);
      const { sessions } = await runProjectExport(store, webContents, out, {
        exportSettings,
        sessionIds: [sessionId],
      });
      expect(sessions).toMatchObject([{ outcome: { outcomeKind } }]);
    };
    // The whole way twice: the second round starts from a folder that has been through everything. Any file taken for
    // changed would stop an export, and `exportTo` would throw.
    for (const round of [1, 2]) {
      await exportTo(out, exportSettings);
      await exportTo(out, exportSettings);
      store.updateSession(sessionId, { place: `Nordstadt ${round}` });
      await cancelExport();
      await exportTo(out, exportSettings);
      // Fewer files: the copies of the originals and the metadata are taken out.
      await exportTo(out, SETTINGS);
      // Another name and back: each folder keeps its own export.
      store.updateSession(sessionId, { title: "Flohmarkt" });
      await exportTo(out, exportSettings);
      await cancelExport();
      store.updateSession(sessionId, { title: "Wochenmarkt" });
      await exportTo(out, exportSettings);
      store.updateSession(sessionId, { place: `Südstadt ${round}` });
      await exportAllSessions("written");
      await exportAllSessions("unchanged");
    }
    expect(store.getExportRecord(sessionId)).toMatchObject({ isIncomplete: false });
  });

  it.each`
    settings               | how
    ${{}}                  | ${"by its checksum list"}
    ${{ manifest: false }} | ${"by what the files say themselves"}
  `("goes on in a folder the project remembers nothing of and knows its files $how", async ({ settings }) => {
    // Given: an export, and the project from before it (a backup); the person's own file has a name of the export
    const chosenSettings = { ...SETTINGS, changeLog: false, ...settings };
    const sessionExportFolder = await exportTo(out, chosenSettings);
    const ownPath = join(sessionExportFolder, "ro-crate-metadata.json");
    writeFileSync(ownPath, "my own");
    const backupPath = join(folder, `sicherung-${testNumber}.feldspur`);
    store.deleteExportRecord(sessionId);
    store.backupTo(backupPath);
    store.close();
    store = ProjectStore.open(backupPath);
    // When, Then: the export's files are replaced without asking, the person's stops one that would write it
    expect(await exportTo(out, chosenSettings)).toBe(sessionExportFolder);
    expect(await failToExport({ ...chosenSettings, roCrate: true })).toMatchObject({
      code: "media/export.foreignFileInFolder",
      params: { fileName: "ro-crate-metadata.json" },
    });
    expect(readFileSync(ownPath, "utf8")).toBe("my own");
  });

  it("touches only the chosen folder while the export goes back and forth between two", async () => {
    // Given: an export in each of two folders
    const otherOut = createExportFolder(folder, `ausgabe-${testNumber}-anderswo`);
    const firstFolder = await exportTo(out);
    const otherFolder = await exportTo(otherOut);
    const otherFiles = readFolder(otherFolder);
    // When: back in the first folder, with less than before
    expect(await exportTo(out, { ...SETTINGS, readme: false })).toBe(firstFolder);
    // Then
    expect(readdirSync(firstFolder)).not.toContain("LIESMICH.html");
    expect(readFolder(otherFolder)).toEqual(otherFiles);
  });

  it("cleans up in a folder from before an update, of which the project remembers nothing", async () => {
    // Given: up to stage 31 the project remembered only the last export, here the one in the other folder
    const sessionExportFolder = await exportTo(out);
    const copyFolder = join(createExportFolder(folder, `ausgabe-${testNumber}-frueher`), basename(sessionExportFolder));
    cpSync(sessionExportFolder, copyFolder, { recursive: true });
    const recordedFiles = readFolder(sessionExportFolder);
    writeFileSync(join(copyFolder, "eigene-notiz.txt"), "stays");
    // When: exported into the forgotten one, without LIESMICH
    expect(await exportTo(join(copyFolder, ".."), { ...SETTINGS, readme: false })).toBe(copyFolder);
    // Then: no second version stays, the person's file and the other folder do
    expect(readdirSync(copyFolder)).not.toContain("LIESMICH.html");
    expect(readdirSync(copyFolder)).toContain("eigene-notiz.txt");
    expect(readFolder(sessionExportFolder)).toEqual(recordedFiles);
  });

  it("says the same everywhere after the session was renamed and back", async () => {
    // Given: exported, renamed, exported, and renamed back
    const firstFolder = await exportTo(out);
    store.updateSession(sessionId, { title: "Flohmarkt" });
    const renamedFolder = await exportTo(out);
    const renamedFiles = readFolder(renamedFolder);
    store.updateSession(sessionId, { title: "Wochenmarkt" });
    // Then: every place speaks of the export in the folder where the next one goes
    expect(getLastExports()).toEqual({
      roomFolder: firstFolder,
      openWorkFolder: firstFolder,
      isStaleInRoom: false,
      isStaleInOpenWork: false,
      inOverview: "current",
      inDialog: "current",
    });
    // And: the next export writes there and leaves the other folder
    expect(await exportTo(out)).toBe(firstFolder);
    expect(readFolder(renamedFolder)).toEqual(renamedFiles);
  });

  it.each`
    change                              | happen                                                                                        | inOverview
    ${"the defaults changed"}           | ${() => setProjectExportDefaults(store, { videoHeight: 360, readme: false })}                 | ${"stale"}
    ${"an export did not finish"}       | ${() => store.saveExportRecord({ ...store.getExportRecord(sessionId)!, isIncomplete: true })} | ${"stale"}
    ${"a file is gone from the folder"} | ${() => rmSync(join(store.getExportRecord(sessionId)!.folder, "LIESMICH.html"))}              | ${"missing"}
  `("says everywhere that the export is out of date after $change", async ({ happen, inOverview }) => {
    // Given
    const sessionExportFolder = await exportTo(out);
    // When
    happen();
    // Then
    expect(getLastExports()).toEqual({
      roomFolder: sessionExportFolder,
      openWorkFolder: sessionExportFolder,
      isStaleInRoom: true,
      isStaleInOpenWork: true,
      inOverview,
      inDialog: "stale",
    });
    // And: “Alle Einsätze ausgeben” does write it, and then it is current everywhere
    const { exportFolder: _exportFolder, ...exportSettings } = getProjectExportDefaults(store);
    const { webContents } = openExportWindow(setWindow);
    const { sessions } = await runProjectExport(store, webContents, out, {
      exportSettings,
      sessionIds: [sessionId],
    });
    expect(sessions).toMatchObject([{ outcome: { outcomeKind: "written" } }]);
    expect(getLastExports()).toMatchObject({
      isStaleInRoom: false,
      isStaleInOpenWork: false,
      inOverview: "current",
      inDialog: "current",
    });
  });

  it("offers every session to “Alle Einsätze ausgeben” while no export folder is chosen", async () => {
    // Given: an export into a folder chosen for one time, and the project without an export folder
    await exportTo(out);
    setProjectExportDefaults(store, { exportFolder: null });
    // Then: starting asks for a folder, and into that one the current export is written, too
    expect(getLastExports()).toMatchObject({ isStaleInRoom: false, inOverview: "current", inDialog: "never" });
    // When: the export is out of date, then the dialog says so like the others
    store.updateSession(sessionId, { title: "Wochenmarkt am Main" });
    expect(getLastExports()).toMatchObject({ isStaleInRoom: true, inOverview: "stale", inDialog: "stale" });
  });

  it("shows in the room what an export into another folder this one time does, until it is finished", async () => {
    // Given: a current export in the export folder; the other folder holds an earlier one with a file less chosen now
    const firstFolder = await exportTo(out);
    const otherOut = createExportFolder(folder, `ausgabe-${testNumber}-einmalig`);
    const otherFolder = await exportTo(otherOut);
    await exportTo(out);
    setProjectExportDefaults(store, { ...SETTINGS, readme: false, exportFolder: out });
    // When
    setOneTimeExportFolder(sessionId, otherOut);
    // Then: folder, last export and what happens to each file are about the other folder
    const overview = getSessionExportOverview(store, sessionId);
    expect(overview).toMatchObject({
      oneTimeExportFolder: otherOut,
      sessionExportFolder: { parentFolder: otherOut, folderName: basename(otherFolder) },
      exportFolderReadiness: "ready",
      lastExport: { folder: otherFolder },
    });
    expect(overview.plannedExportFiles.find(({ exportFileKind }) => exportFileKind === "readme")?.nextAction).toBe(
      "remove",
    );
    // And: “Alle Einsätze ausgeben” stays with the export folder
    expect(getProjectExportOverview(store).exportFolder).toBe(out);
    // When: exported there
    expect(await exportTo(otherOut, { ...SETTINGS, readme: false })).toBe(otherFolder);
    // Then: the next one goes into the export folder again
    expect(getSessionExportOverview(store, sessionId)).toMatchObject({
      oneTimeExportFolder: null,
      sessionExportFolder: { parentFolder: out },
      lastExport: { folder: firstFolder },
      lastExportElsewhere: { folder: otherFolder },
    });
  });

  it("keeps the folder for this one time while the export there failed or went elsewhere", async () => {
    // Given: a folder that is gone again, like an unplugged drive
    const goneFolder = join(folder, `ausgabe-${testNumber}-weg`);
    setOneTimeExportFolder(sessionId, goneFolder);
    expect(getSessionExportOverview(store, sessionId)).toMatchObject({ exportFolderReadiness: "missing" });
    // When
    await expect(exportTo(goneFolder)).rejects.toThrow("exportFolderMissing");
    await exportTo(out);
    // Then
    expect(getOneTimeExportFolder(store, sessionId)).toBe(goneFolder);
    // When: it becomes the export folder for good, then nothing is one-time about it
    setProjectExportDefaults(store, { ...SETTINGS, exportFolder: goneFolder });
    expect(getOneTimeExportFolder(store, sessionId)).toBeNull();
  });

  it("still knows the last export in the room, but not under “Offen”, once the session has nothing to export", async () => {
    // Given: an exported session
    const sessionExportFolder = await exportTo(out);
    // When: all of its files are deleted from the project
    for (const source of store.listSources(sessionId)) store.deleteSource(source.id);
    // Then: the room still leads to the folder of the export, “Offen” has nothing to say about it
    expect(getSessionExportOverview(store, sessionId).exportability).not.toBe("exportable");
    expect(getLastExports()).toMatchObject({ roomFolder: sessionExportFolder, openWorkFolder: undefined });
  });

  it("says everywhere that a newly chosen export folder holds no export yet", async () => {
    // Given
    await exportTo(out);
    expect(getLastExports()).toMatchObject({ inOverview: "current", inDialog: "current" });
    // When: the project exports into another folder from now on
    setProjectExportDefaults(store, {
      ...SETTINGS,
      exportFolder: createExportFolder(folder, `ausgabe-${testNumber}-neu`),
    });
    // Then
    expect(getLastExports()).toEqual({
      roomFolder: undefined,
      openWorkFolder: undefined,
      isStaleInRoom: null,
      isStaleInOpenWork: null,
      inOverview: "none",
      inDialog: "never",
    });
  });
});

/** Every file below a folder with its content. */
function readFolder(folder: string) {
  return Object.fromEntries(
    readdirSync(folder, { recursive: true, withFileTypes: true })
      .filter((entry) => entry.isFile())
      .map((entry) => join(entry.parentPath, entry.name))
      .map((path) => [path, readFileSync(path, "hex")]),
  );
}
