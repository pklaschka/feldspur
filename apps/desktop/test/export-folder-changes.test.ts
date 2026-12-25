/**
 * “Ausgeben” (export) step while folders and names change (`apps/desktop/src/main/export-folder.ts`): what the person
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
import { hasFFmpeg, makeSyncVideo } from "../../../packages/media/test/fixtures.ts";
import { createExportDir } from "./export-dir.ts";
import { openExportWindow } from "./fake-webcontents.ts";
import { fakePowerSaveBlocker } from "./power-blocker.ts";

const userData = mkdtempSync(join(tmpdir(), "feldspur-userdata-"));
vi.mock("electron", () => ({
  app: { getPath: () => userData },
  ipcMain: { on: () => {}, handle: () => {} },
  powerSaveBlocker: fakePowerSaveBlocker(),
}));
const { runSessionExport } = await import("../src/main/export.ts");
const { abortExport, getSessionExportOutcome } = await import("../src/main/export-run.ts");
const { getOneTimeExportDir, keepOneTimeExportDir } = await import("../src/main/one-time-export-dir.ts");
const { setWindow } = await import("../src/main/state.ts");
const { getExportStatus, getOverviewSessions } = await import("../src/main/export-settings.ts");
const { runProjectExport } = await import("../src/main/project-export.ts");
const { getProjectExportDefaults, setProjectExportDefaults } = await import("../src/main/project-export-defaults.ts");
const { getProjectExportOverview } = await import("../src/main/project-export-overview.ts");
const { getSessionExportOverview } = await import("../src/main/session-export-overview.ts");

const SETTINGS = ProjectExportDefaults.parse({ video: false, roCrate: false });

/** Every file below a folder with its content. */
const readFolder = (dir: string) =>
  Object.fromEntries(
    readdirSync(dir, { recursive: true, withFileTypes: true })
      .filter((entry) => entry.isFile())
      .map((entry) => join(entry.parentPath, entry.name))
      .map((path) => [path, readFileSync(path, "hex")]),
  );

describe.skipIf(!hasFFmpeg())("Export while folders and names change", () => {
  let dir: string;
  let store: ProjectStore;
  let sessionId: string;
  let testNumber = 0;
  let out: string;

  beforeAll(() => {
    dir = mkdtempSync(join(tmpdir(), "feldspur-folders-"));
    makeSyncVideo(join(createExportDir(dir, "roh"), "C0001.MP4"), {
      seconds: 2,
      creationTime: "2026-09-14T08:18:47.000000Z",
    });
  });
  beforeEach(async () => {
    out = createExportDir(dir, `ausgabe-${++testNumber}`);
    store = ProjectStore.open(":memory:");
    sessionId = store.addSession({ title: "Wochenmarkt", date: "2026-09-14", extra: {} }).id;
    applyImport(store, sessionId, await scanPaths([join(dir, "roh")]));
    setProjectExportDefaults(store, { ...SETTINGS, exportDir: out });
    return () => store.close();
  });
  afterAll(() => {
    rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
    rmSync(userData, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  });

  /** Exports into a folder and returns the session's folder there. */
  const exportTo = async (targetExportDir: string, settings: ProjectExportDefaults = SETTINGS) => {
    const { webContents } = openExportWindow(setWindow);
    const outcome = await runSessionExport({ store, webContents, sessionId, targetExportDir, options: { settings } });
    if (outcome.kind !== "written") throw new Error(`no export: ${JSON.stringify(outcome)}`);
    return outcome.dir;
  };

  /** Exports although something is in the way, and returns the error. */
  const failToExport = async (settings: ProjectExportDefaults) => {
    const { webContents } = openExportWindow(setWindow);
    const outcome = await runSessionExport({
      store,
      webContents,
      sessionId,
      targetExportDir: out,
      options: { settings },
    });
    return outcome.kind === "failed" ? outcome.error : outcome;
  };

  /** What the room “Ausgabe”, “Offen”, the project overview and “Alle Einsätze ausgeben” say of the last export. */
  const getLastExports = () => {
    const roomExport = getSessionExportOverview(store, sessionId).lastExport;
    const openWorkExport = getExportStatus(store, sessionId);
    return {
      roomDir: roomExport?.dir,
      openWorkDir: openWorkExport?.record.dir,
      isStaleInRoom: roomExport && !isExportCurrent(roomExport),
      isStaleInOpenWork: openWorkExport && !isExportCurrent(openWorkExport),
      inOverview: getOverviewSessions(store)[0]!.exported,
      inDialog: getProjectExportOverview(store).sessions[0]!.exportState,
    };
  };

  it("leaves a folder alone that the person put in the place of a deleted export", async () => {
    // Given: an export with everything; its folder was deleted and the person made one of the same name
    const sessionExportDir = await exportTo(out, { ...SETTINGS, originals: true });
    const copyPath = store.getExportRecord(sessionId)!.files.find((fileName) => fileName.startsWith("Originale/"))!;
    rmSync(sessionExportDir, { recursive: true });
    mkdirSync(join(sessionExportDir, copyPath, ".."), { recursive: true });
    for (const fileName of ["LIESMICH.html", "manifest-sha256.txt", copyPath])
      writeFileSync(join(sessionExportDir, fileName), "my own");
    const ownFiles = readFolder(sessionExportDir);
    // When: exported again, twice
    const newDir = await exportTo(out);
    const againDir = await exportTo(out);
    // Then: into a folder next to it, and what the person put there is as before
    expect(basename(newDir)).toBe("2026-09-14_Wochenmarkt (2)");
    expect(againDir).toBe(newDir);
    expect(readFolder(sessionExportDir)).toEqual(ownFiles);
  });

  it("names exactly the steps after the export, also when the clock was set back since", async () => {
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
      { kind: "changeLogSteps", newestStep: expect.objectContaining({ label: "Nach der Ausgabe" }), stepCount: 1 },
    ]);
  });

  it("writes where its record says, after a rename in upper and lower case only and the person's own folder", async () => {
    // Given: an export, the session renamed in case only and exported again, then the folder made the person's own
    const sessionExportDir = await exportTo(out);
    store.updateSession(sessionId, { title: "wochenmarkt" });
    expect(await exportTo(out)).toBe(sessionExportDir);
    rmSync(sessionExportDir, { recursive: true });
    mkdirSync(sessionExportDir);
    writeFileSync(join(sessionExportDir, "Notiz.txt"), "my own");
    // When
    const newDir = await exportTo(out);
    // Then: next to it also where “…_wochenmarkt” would be another folder, and the record names the written folder
    expect(basename(newDir)).toBe("2026-09-14_wochenmarkt (2)");
    expect(getLastExports().roomDir).toBe(newDir);
    expect(readdirSync(out).toSorted()).toEqual([basename(sessionExportDir), basename(newDir)]);
    expect(await exportTo(out)).toBe(newDir);
  });

  it.each`
    whatHappened                  | keepFile
    ${"was emptied"}              | ${() => false}
    ${"holds only one file more"} | ${(fileName: string) => fileName.endsWith(".docx")}
  `("goes on in its folder if that $whatHappened", async ({ keepFile }) => {
    // Given
    const sessionExportDir = await exportTo(out);
    for (const fileName of readdirSync(sessionExportDir))
      if (!keepFile(fileName)) rmSync(join(sessionExportDir, fileName));
    // When, Then
    expect(await exportTo(out)).toBe(sessionExportDir);
  });

  it("does not delete a LIESMICH the person put next to an export without one", async () => {
    // Given: a finished export without LIESMICH, checksum list and metadata, and files of the person with these names
    const settings = { ...SETTINGS, readme: false, manifest: false };
    const sessionExportDir = await exportTo(out, settings);
    const ownPaths = ["LIESMICH.html", "manifest-sha256.txt", "ro-crate-metadata.json"].map((fileName) =>
      join(sessionExportDir, fileName),
    );
    for (const path of ownPaths) writeFileSync(path, "my own");
    setProjectExportDefaults(store, { ...settings, exportDir: out });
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
    const sessionExportDir = await exportTo(out, settings);
    happen();
    const ownPath = join(sessionExportDir, "LIESMICH.html");
    writeFileSync(ownPath, '<meta name="generator" content="Feldspur"> with my own notes');
    const filesBefore = readFolder(sessionExportDir);
    // When: exported with LIESMICH
    const error = await failToExport(SETTINGS);
    // Then: it names the file, and the folder is as before
    expect(error).toMatchObject({
      code: "media/export.foreignFileInFolder",
      params: { folderName: "2026-09-14_Wochenmarkt", fileName: "LIESMICH.html" },
    });
    expect(readFolder(sessionExportDir)).toEqual(filesBefore);
    // And: the main process knows which file to show
    expect(getSessionExportOutcome(sessionId)).toMatchObject({ kind: "failed", pathToFix: ownPath });
    // When: without LIESMICH, then it stays; once it is put away, everything goes on as usual
    await exportTo(out, settings);
    expect(readFileSync(ownPath, "hex")).toBe(filesBefore[ownPath]);
    rmSync(ownPath);
    expect(await exportTo(out)).toBe(sessionExportDir);
    expect(await exportTo(out)).toBe(sessionExportDir);
  });

  it("stops at a file of its last export that the person changed, until it is out of the way", async () => {
    // Given: an export; the person writes notes into the session transcript
    const sessionExportDir = await exportTo(out);
    const transcriptPath = join(sessionExportDir, "2026-09-14_Wochenmarkt.docx");
    writeFileSync(transcriptPath, "meine Notizen");
    const filesBefore = readFolder(sessionExportDir);
    const recordBefore = store.getExportRecord(sessionId);
    // When
    const error = await failToExport(SETTINGS);
    // Then: it names the file, nothing changed, and the main process knows which file to show
    expect(error).toMatchObject({
      code: "media/export.changedFileInFolder",
      params: { folderName: "2026-09-14_Wochenmarkt", fileName: "2026-09-14_Wochenmarkt.docx" },
    });
    expect(readFolder(sessionExportDir)).toEqual(filesBefore);
    expect(store.getExportRecord(sessionId)).toEqual(recordBefore);
    expect(getSessionExportOutcome(sessionId)).toMatchObject({ kind: "failed", pathToFix: transcriptPath });
    // And: “Alle Einsätze ausgeben” leaves the session alone while its export is current, and stops at the file in the
    // same way once it would write the session
    const { exportDir: _exportDir, ...settings } = getProjectExportDefaults(store);
    const exportAllSessions = async () => {
      const { webContents } = openExportWindow(setWindow);
      return (await runProjectExport(store, webContents, out, { settings, sessionIds: [sessionId] })).sessions;
    };
    expect(await exportAllSessions()).toMatchObject([{ outcome: { kind: "unchanged" } }]);
    store.updateSession(sessionId, { place: "Nordstadt" });
    expect(await exportAllSessions()).toMatchObject([
      { outcome: { kind: "failed", error: { code: "media/export.changedFileInFolder" } } },
    ]);
    expect(readFolder(sessionExportDir)).toEqual(filesBefore);
    // When: the person renames the file
    const renamedPath = join(sessionExportDir, "Meine Notizen.docx");
    renameSync(transcriptPath, renamedPath);
    // Then: the export goes on in the same folder, twice, and the renamed file stays
    expect(await exportTo(out)).toBe(sessionExportDir);
    expect(await exportTo(out)).toBe(sessionExportDir);
    expect(readFileSync(transcriptPath).subarray(0, 2).toString()).toBe("PK");
    expect(readFileSync(renamedPath, "utf8")).toBe("meine Notizen");
  });

  it("does not stop at files that only have another time, and says that it reads them", async () => {
    // Given: an export with checksum list; the folder was copied without the times of its files
    const sessionExportDir = await exportTo(out);
    expect(readdirSync(sessionExportDir)).toContain("manifest-sha256.txt");
    const dayAgo = new Date(Date.now() - 24 * 3_600_000);
    for (const path of Object.keys(readFolder(sessionExportDir))) utimesSync(path, dayAgo, dayAgo);
    store.updateSession(sessionId, { place: "Nordstadt" });
    // When: exported again
    const { webContents, exportRuns } = openExportWindow(setWindow);
    const outcome = await runSessionExport({
      store,
      webContents,
      sessionId,
      targetExportDir: out,
      options: { settings: SETTINGS },
    });
    // Then: it goes through; before the first file the window was told the step and how many files are read
    expect(outcome).toMatchObject({ kind: "written", dir: sessionExportDir });
    const stepsBeforeWriting = exportRuns.flatMap((exportRun) =>
      exportRun?.exportProgress && exportRun.exportProgress.exportFiles === null ? [exportRun.exportProgress] : [],
    );
    expect(stepsBeforeWriting).toContainEqual(expect.objectContaining({ step: "checksumList", done: 0 }));
    expect(stepsBeforeWriting.find(({ step }) => step === "checksumList")!.total).toBeGreaterThan(1);
    expect(store.getExportRecord(sessionId)).toMatchObject({ isIncomplete: false });
  });

  it("never stops on the way through export, export again, cancelled export, renamed session, export again", async () => {
    const settings = { ...SETTINGS, originals: true, roCrate: true };
    /** Cancels once the first file of the export lies in the folder. */
    const cancelExport = async () => {
      const { webContents } = openExportWindow(setWindow, (exportRun) => {
        if (exportRun?.exportProgress?.exportFiles?.some(({ state }) => state === "done")) abortExport();
      });
      const outcome = await runSessionExport({
        store,
        webContents,
        sessionId,
        targetExportDir: out,
        options: { settings },
      });
      expect(outcome.kind).toBe("cancelled");
    };
    const exportAllSessions = async (kind: "written" | "unchanged") => {
      const { webContents } = openExportWindow(setWindow);
      const { sessions } = await runProjectExport(store, webContents, out, { settings, sessionIds: [sessionId] });
      expect(sessions).toMatchObject([{ outcome: { kind } }]);
    };
    // The whole way twice: the second round starts from a folder that has been through everything. Any file taken for
    // changed would stop an export, and `exportTo` would throw.
    for (const round of [1, 2]) {
      await exportTo(out, settings);
      await exportTo(out, settings);
      store.updateSession(sessionId, { place: `Nordstadt ${round}` });
      await cancelExport();
      await exportTo(out, settings);
      // Fewer files: the copies of the originals and the metadata are taken out.
      await exportTo(out, SETTINGS);
      // Another name and back: each folder keeps its own export.
      store.updateSession(sessionId, { title: "Flohmarkt" });
      await exportTo(out, settings);
      await cancelExport();
      store.updateSession(sessionId, { title: "Wochenmarkt" });
      await exportTo(out, settings);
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
    const sessionExportDir = await exportTo(out, chosenSettings);
    const ownPath = join(sessionExportDir, "ro-crate-metadata.json");
    writeFileSync(ownPath, "my own");
    const backupPath = join(dir, `sicherung-${testNumber}.feldspur`);
    store.deleteExportRecord(sessionId);
    store.backupTo(backupPath);
    store.close();
    store = ProjectStore.open(backupPath);
    // When, Then: the export's files are replaced without asking, the person's stops one that would write it
    expect(await exportTo(out, chosenSettings)).toBe(sessionExportDir);
    expect(await failToExport({ ...chosenSettings, roCrate: true })).toMatchObject({
      code: "media/export.foreignFileInFolder",
      params: { fileName: "ro-crate-metadata.json" },
    });
    expect(readFileSync(ownPath, "utf8")).toBe("my own");
  });

  it("touches only the chosen folder while the export goes back and forth between two", async () => {
    // Given: an export in each of two folders
    const otherOut = createExportDir(dir, `ausgabe-${testNumber}-anderswo`);
    const firstDir = await exportTo(out);
    const otherDir = await exportTo(otherOut);
    const otherFiles = readFolder(otherDir);
    // When: back in the first folder, with less than before
    expect(await exportTo(out, { ...SETTINGS, readme: false })).toBe(firstDir);
    // Then
    expect(readdirSync(firstDir)).not.toContain("LIESMICH.html");
    expect(readFolder(otherDir)).toEqual(otherFiles);
  });

  it("cleans up in a folder from before an update, of which the project remembers nothing", async () => {
    // Given: up to stage 31 the project remembered only the last export, here the one in the other folder
    const sessionExportDir = await exportTo(out);
    const copyDir = join(createExportDir(dir, `ausgabe-${testNumber}-frueher`), basename(sessionExportDir));
    cpSync(sessionExportDir, copyDir, { recursive: true });
    const recordedFiles = readFolder(sessionExportDir);
    writeFileSync(join(copyDir, "eigene-notiz.txt"), "stays");
    // When: exported into the forgotten one, without LIESMICH
    expect(await exportTo(join(copyDir, ".."), { ...SETTINGS, readme: false })).toBe(copyDir);
    // Then: no second version stays, the person's file and the other folder do
    expect(readdirSync(copyDir)).not.toContain("LIESMICH.html");
    expect(readdirSync(copyDir)).toContain("eigene-notiz.txt");
    expect(readFolder(sessionExportDir)).toEqual(recordedFiles);
  });

  it("says the same everywhere after the session was renamed and back", async () => {
    // Given: exported, renamed, exported, and renamed back
    const firstDir = await exportTo(out);
    store.updateSession(sessionId, { title: "Flohmarkt" });
    const renamedDir = await exportTo(out);
    const renamedFiles = readFolder(renamedDir);
    store.updateSession(sessionId, { title: "Wochenmarkt" });
    // Then: every place speaks of the export in the folder where the next one goes
    expect(getLastExports()).toEqual({
      roomDir: firstDir,
      openWorkDir: firstDir,
      isStaleInRoom: false,
      isStaleInOpenWork: false,
      inOverview: "current",
      inDialog: "current",
    });
    // And: the next export writes there and leaves the other folder
    expect(await exportTo(out)).toBe(firstDir);
    expect(readFolder(renamedDir)).toEqual(renamedFiles);
  });

  it.each`
    change                              | happen                                                                                        | inOverview
    ${"the defaults changed"}           | ${() => setProjectExportDefaults(store, { videoHeight: 360, readme: false })}                 | ${"stale"}
    ${"an export did not finish"}       | ${() => store.saveExportRecord({ ...store.getExportRecord(sessionId)!, isIncomplete: true })} | ${"stale"}
    ${"a file is gone from the folder"} | ${() => rmSync(join(store.getExportRecord(sessionId)!.dir, "LIESMICH.html"))}                 | ${"missing"}
  `("says everywhere that the export is out of date after $change", async ({ happen, inOverview }) => {
    // Given
    const sessionExportDir = await exportTo(out);
    // When
    happen();
    // Then
    expect(getLastExports()).toEqual({
      roomDir: sessionExportDir,
      openWorkDir: sessionExportDir,
      isStaleInRoom: true,
      isStaleInOpenWork: true,
      inOverview,
      inDialog: "stale",
    });
    // And: “Alle Einsätze ausgeben” does write it, and then it is current everywhere
    const { exportDir: _exportDir, ...settings } = getProjectExportDefaults(store);
    const { webContents } = openExportWindow(setWindow);
    const { sessions } = await runProjectExport(store, webContents, out, { settings, sessionIds: [sessionId] });
    expect(sessions).toMatchObject([{ outcome: { kind: "written" } }]);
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
    setProjectExportDefaults(store, { exportDir: null });
    // Then: starting asks for a folder, and into that one the current export is written, too
    expect(getLastExports()).toMatchObject({ isStaleInRoom: false, inOverview: "current", inDialog: "never" });
    // When: the export is out of date, then the dialog says so like the others
    store.updateSession(sessionId, { title: "Wochenmarkt am Main" });
    expect(getLastExports()).toMatchObject({ isStaleInRoom: true, inOverview: "stale", inDialog: "stale" });
  });

  it("shows in the room what an export into another folder this one time does, until it is finished", async () => {
    // Given: a current export in the export folder; the other folder holds an earlier one with a file less chosen now
    const firstDir = await exportTo(out);
    const otherOut = createExportDir(dir, `ausgabe-${testNumber}-einmalig`);
    const otherDir = await exportTo(otherOut);
    await exportTo(out);
    setProjectExportDefaults(store, { ...SETTINGS, readme: false, exportDir: out });
    // When
    keepOneTimeExportDir(sessionId, otherOut);
    // Then: folder, last export and what happens to each file are about the other folder
    const overview = getSessionExportOverview(store, sessionId);
    expect(overview).toMatchObject({
      oneTimeExportDir: otherOut,
      sessionExportDir: { parentDir: otherOut, folderName: basename(otherDir) },
      exportDirState: "ready",
      lastExport: { dir: otherDir },
    });
    expect(overview.plannedExportFiles.find(({ kind }) => kind === "readme")?.nextAction).toBe("remove");
    // And: “Alle Einsätze ausgeben” stays with the export folder
    expect(getProjectExportOverview(store).exportDir).toBe(out);
    // When: exported there
    expect(await exportTo(otherOut, { ...SETTINGS, readme: false })).toBe(otherDir);
    // Then: the next one goes into the export folder again
    expect(getSessionExportOverview(store, sessionId)).toMatchObject({
      oneTimeExportDir: null,
      sessionExportDir: { parentDir: out },
      lastExport: { dir: firstDir },
      lastExportElsewhere: { dir: otherDir },
    });
  });

  it("keeps the folder for this one time while the export there failed or went elsewhere", async () => {
    // Given: a folder that is gone again, like an unplugged drive
    const goneDir = join(dir, `ausgabe-${testNumber}-weg`);
    keepOneTimeExportDir(sessionId, goneDir);
    expect(getSessionExportOverview(store, sessionId)).toMatchObject({ exportDirState: "missing" });
    // When
    await expect(exportTo(goneDir)).rejects.toThrow("exportDirMissing");
    await exportTo(out);
    // Then
    expect(getOneTimeExportDir(store, sessionId)).toBe(goneDir);
    // When: it becomes the export folder for good, then nothing is one-time about it
    setProjectExportDefaults(store, { ...SETTINGS, exportDir: goneDir });
    expect(getOneTimeExportDir(store, sessionId)).toBeNull();
  });

  it("says everywhere that a newly chosen export folder holds no export yet", async () => {
    // Given
    await exportTo(out);
    expect(getLastExports()).toMatchObject({ inOverview: "current", inDialog: "current" });
    // When: the project exports into another folder from now on
    setProjectExportDefaults(store, { ...SETTINGS, exportDir: createExportDir(dir, `ausgabe-${testNumber}-neu`) });
    // Then
    expect(getLastExports()).toEqual({
      roomDir: undefined,
      openWorkDir: undefined,
      isStaleInRoom: null,
      isStaleInOpenWork: null,
      inOverview: "none",
      inDialog: "never",
    });
  });
});
