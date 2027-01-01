/**
 * What an export leaves in its folder (`packages/media/src/export/export.ts`, `export-folder.ts`, `export-write.ts`): whole
 * files only, also after cancellation, an error or a crash; nothing foreign touched; and if it cannot start, everything
 * as before. With real FFmpeg.
 */
import {
  copyFileSync,
  existsSync,
  lstatSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  statSync,
  symlinkSync,
  utimesSync,
  writeFileSync,
} from "node:fs";
import { basename, dirname, join, relative, sep } from "node:path";
import { ProjectStore, type ExportSettings } from "@feldspur/core";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vite-plus/test";
import {
  BASE_NAME,
  branchExportDay,
  createExportDay,
  DAY_SETTINGS,
  drawNothing,
  exportDay,
  findSource,
  getNextActions,
  removeExportDay,
  type ExportDay,
} from "../export-day.ts";
import { hasFFmpeg } from "../../fixtures.ts";
import type { ExportFileProgress } from "../../../src/export/export-files.shared.ts";
import { verifyFolder } from "../../../src/export/writing/originals-copy.ts";

const TRANSCRIPT_NAME = `${BASE_NAME}.docx`;
const VARIABLES_NAME = `${BASE_NAME}_Variablen.xlsx`;
const COMPANION_LOG_NAME = `${BASE_NAME}_Begleitprotokoll.csv`;
const VIDEO_NAME = `${BASE_NAME}.mp4`;
const SMALL_FILE_NAMES = [TRANSCRIPT_NAME, VARIABLES_NAME, COMPANION_LOG_NAME];
const ALL_FILES: ExportSettings = {
  ...DAY_SETTINGS,
  viewer: true,
  resolve: true,
  readme: true,
  changeLog: true,
  manifest: true,
  roCrate: true,
  originals: true,
};

describe.skipIf(!hasFFmpeg())("The folder of an export", () => {
  let importedDay: ExportDay;
  let day: ExportDay;
  let branchNumber = 0;
  /** State per kind of file as last reported. */
  let states: Record<string, string>;
  const noteStates = (list: ExportFileProgress[]) => {
    states = Object.fromEntries(list.map((file) => [file.exportFileKind, file.state]));
  };
  const getRecord = () => day.store.getExportRecord(day.sessionId)!;
  /** Makes the next export render the video anew. */
  const changeSound = () =>
    day.store.updateSource(findSource(day, "ZOOM0001.m4a").id, { volumeMode: "manual", volumeManualGainDb: -7 });

  beforeAll(async () => {
    importedDay = await createExportDay();
  }, 120_000);
  afterAll(() => removeExportDay(importedDay));
  beforeEach(() => {
    const name = `Zweig${++branchNumber}`;
    day = { ...branchExportDay(importedDay, name), outFolder: join(importedDay.folder, name) };
    states = {};
  });
  afterEach(() => day.store.close());

  it("fills in the order small files, video, viewer, originals, descriptions", { timeout: 60_000 }, async () => {
    // When: exported with everything there is
    const started: string[] = [];
    const result = await exportDay(day, ALL_FILES, {
      onFiles: (list) => {
        const active = list.find((file) => file.state === "active");
        if (active && started.at(-1) !== active.exportFileKind) started.push(active.exportFileKind);
      },
    });
    // Then: what is quick and always included comes before the video, the checksum list last
    expect(started).toEqual([
      "sessionTranscript",
      "documentVariables",
      "companionLog",
      "montageVideo",
      "viewer",
      "editList",
      "originals",
      "changeLog",
      "readme",
      "roCrate",
      "checksumList",
    ]);
    // Then: the folder holds exactly these files, all as the checksum list says
    expect(findPartFiles(day.outFolder)).toEqual([]);
    expect(await verifyFolder(day.outFolder)).toMatchObject({
      unchangedFileCount: result.files.length - 1,
      missingFileNames: [],
      changedFileNames: [],
      unlistedFileNames: [],
    });
    // Then: the copy of the project file can be opened
    const copy = ProjectStore.open(join(day.outFolder, "Test.feldspur"));
    expect(copy.listSessions()).toHaveLength(1);
    copy.close();
  });

  it("keeps the old video whole when cancelled while rendering the new one", { timeout: 60_000 }, async () => {
    // Given: a finished export; afterwards the sound changes
    await exportDay(day);
    const videoBefore = readFileSync(join(day.outFolder, VIDEO_NAME));
    changeSound();
    // When: cancelled in the middle of the video
    const controller = new AbortController();
    const cancelledExport = exportDay(day, DAY_SETTINGS, {
      abortSignal: controller.signal,
      onFiles: noteStates,
      onProgress: (step, done) => step === "montageVideo" && done > 0 && controller.abort(),
    });
    await expect(cancelledExport).rejects.toMatchObject({ name: "AbortError" });
    // Then: the old one is untouched, and no part file is left
    expect(readFileSync(join(day.outFolder, VIDEO_NAME))).toEqual(videoBefore);
    expect(findPartFiles(day.outFolder)).toEqual([]);
    expect(states).toMatchObject({ companionLog: "done", montageVideo: "pending" });
    // Then: the project file knows what is there, and that the video is not of the new state
    expect(getRecord()).toMatchObject({ isIncomplete: true });
    expect(getRecord().files.toSorted()).toEqual([...SMALL_FILE_NAMES, VIDEO_NAME].toSorted());
    expect(getNextActions(day)).toMatchObject({ montageVideo: "write", companionLog: "keep" });
  });

  it("continues after a cancellation and leaves what was finished", { timeout: 60_000 }, async () => {
    // Given: an export cancelled right after the video
    const controller = new AbortController();
    const settings = { ...DAY_SETTINGS, viewer: true, manifest: true };
    const cancelledExport = exportDay(day, settings, {
      abortSignal: controller.signal,
      onProgress: (step) => step === "viewer" && controller.abort(),
    });
    await expect(cancelledExport).rejects.toMatchObject({ name: "AbortError" });
    const inode = statSync(join(day.outFolder, VIDEO_NAME)).ino;
    // When: exported again
    await exportDay(day, settings, { onFiles: noteStates });
    // Then: the video was not rendered a second time
    expect(states).toMatchObject({ montageVideo: "kept", documentVariables: "kept", viewer: "done" });
    expect(statSync(join(day.outFolder, VIDEO_NAME)).ino).toBe(inode);
    expect(getRecord().isIncomplete).toBe(false);
  });

  it.each<{ failure: string; prepare: () => Parameters<typeof exportDay>[2] }>([
    {
      failure: "drawing the overlays fails",
      prepare: () => ({ overlay: () => Promise.reject(new TypeError("Fenster geschlossen")) }),
    },
    {
      failure: "ffmpeg cannot read a recording",
      prepare: () => {
        const damagedPath = join(day.folder, `kaputt${branchNumber}.MP4`);
        writeFileSync(damagedPath, "kein Video");
        day.store.updateSource(findSource(day, "C0001.MP4").id, { originalPath: damagedPath });
        return {};
      },
    },
  ])("keeps everything else if $failure", { timeout: 60_000 }, async ({ prepare }) => {
    // Given: a finished export; afterwards the sound changes
    await exportDay(day, { ...DAY_SETTINGS, manifest: true });
    const videoBefore = readFileSync(join(day.outFolder, VIDEO_NAME));
    changeSound();
    // When: the next export fails in the middle of the video
    const failedExport = exportDay(day, { ...DAY_SETTINGS, manifest: true }, { ...prepare(), onFiles: noteStates });
    await expect(failedExport).rejects.toThrow();
    // Then: the video says so, the small files are new, the old video is whole
    expect(states).toMatchObject({ companionLog: "done", montageVideo: "failed", checksumList: "pending" });
    expect(readFileSync(join(day.outFolder, VIDEO_NAME))).toEqual(videoBefore);
    expect(findPartFiles(day.outFolder)).toEqual([]);
    // Then: no checksum list of the earlier export stands next to newer files
    expect(existsSync(join(day.outFolder, "manifest-sha256.txt"))).toBe(false);
    expect(getRecord().files).not.toContain("manifest-sha256.txt");
  });

  it.each<{ what: string; step: string; move: (exportDay: ExportDay) => void; error: object }>([
    {
      what: "the folder is renamed while the video is rendered",
      step: "montageVideo",
      move: ({ outFolder }) => renameSync(outFolder, `${outFolder} umbenannt`),
      error: { code: "media/export.sessionExportFolderGone" },
    },
    {
      what: "the folder is deleted before the originals are copied",
      step: "originalsCopy",
      move: ({ outFolder }) => rmSync(outFolder, { recursive: true }),
      error: { code: "media/export.sessionExportFolderGone" },
    },
    {
      what: "the drive with the export folder is unplugged",
      step: "montageVideo",
      move: ({ outFolder }) => renameSync(dirname(outFolder), `${dirname(outFolder)} weg`),
      error: { code: "media/export.exportFolderMissing" },
    },
  ])("says so if $what", { timeout: 60_000 }, async ({ step, move, error }) => {
    // Given
    const exportFolder = join(day.folder, `Ausgaben${branchNumber}`);
    mkdirSync(exportFolder);
    const movedDay = { ...day, outFolder: join(exportFolder, BASE_NAME) };
    let isMoved = false;
    // When
    const failedExport = exportDay(
      movedDay,
      { ...DAY_SETTINGS, originals: true },
      {
        onFiles: noteStates,
        onProgress: (currentStep) => {
          if (currentStep !== step || isMoved) return;
          isMoved = true;
          move(movedDay);
        },
      },
    );
    // Then: the cause is named, no file counts as finished, and the folder does not come back half empty
    await expect(failedExport).rejects.toMatchObject(error);
    expect(Object.values(states)).not.toContain("done");
    expect(existsSync(movedDay.outFolder)).toBe(false);
  });

  it("cancels while copying originals and keeps the copies that are complete", { timeout: 60_000 }, async () => {
    // Given: an export of the originals without video
    const settings = { ...DAY_SETTINGS, video: false, originals: true };
    const controller = new AbortController();
    const firstSource = day.store.listSources(day.sessionId)[0]!;
    // When: cancelled as soon as bytes of the second copy are written
    const cancelledExport = exportDay(day, settings, {
      abortSignal: controller.signal,
      onProgress: (step, done) => step === "originalsCopy" && done > 2 * firstSource.sizeBytes && controller.abort(),
    });
    await expect(cancelledExport).rejects.toMatchObject({ name: "AbortError" });
    // Then: the first is there, whole, and known; nothing else under Originale/
    const copies = Object.keys(readFolder(join(day.outFolder, "Originale")));
    expect(copies.length).toBeGreaterThanOrEqual(1);
    expect(copies.length).toBeLessThan(day.store.listSources(day.sessionId).length);
    expect(readFileSync(copies[0]!)).toEqual(readFileSync(firstSource.originalPath));
    expect(getRecord().files.filter((fileName) => fileName.startsWith("Originale/"))).toHaveLength(copies.length);
    expect(findPartFiles(day.outFolder)).toEqual([]);
    // When: exported again without the originals
    await exportDay(day, { ...DAY_SETTINGS, video: false });
    // Then: the copies of the cancelled export are gone too
    expect(existsSync(join(day.outFolder, "Originale"))).toBe(false);
  });

  it(
    "leaves whole files only and nothing unknown, at whatever step it is cancelled",
    { timeout: 180_000 },
    async () => {
      // Given: an export of every kind of file but the video, into a folder with a file of the person
      const settings = { ...ALL_FILES, video: false, viewer: false };
      const ownFileName = "eigene Notiz.txt";
      /** Exports the day in a folder of its own and cancels at the report of the files with this number. */
      const exportUntilReport = async (cancelAtReportNumber: number) => {
        const name = `Abbruch${branchNumber}-${cancelAtReportNumber}`;
        const branch = { ...branchExportDay(importedDay, name), outFolder: join(importedDay.folder, name) };
        mkdirSync(branch.outFolder);
        writeFileSync(join(branch.outFolder, ownFileName), "mine");
        const controller = new AbortController();
        let reportCount = 0;
        const countReport = () => {
          if (++reportCount === cancelAtReportNumber) controller.abort();
        };
        const run = exportDay(branch, settings, { abortSignal: controller.signal, onFiles: countReport });
        return { branch, run, getReportCount: () => reportCount };
      };
      const whole = await exportUntilReport(Number.POSITIVE_INFINITY);
      await whole.run;
      whole.branch.store.close();
      expect(whole.getReportCount()).toBeGreaterThan(15);
      for (let reportNumber = 1; reportNumber <= whole.getReportCount(); reportNumber++) {
        // When: cancelled at this report
        const { branch, run } = await exportUntilReport(reportNumber);
        const error = await run.then(
          () => null,
          (exportError: unknown) => exportError,
        );
        // Then: either it was through already, or it says that it was cancelled
        if (error !== null) expect(error, `report ${reportNumber}`).toMatchObject({ name: "AbortError" });
        // Then: no part file, the person's file untouched, and the project file names exactly Feldspur's files
        expect(findPartFiles(branch.outFolder), `report ${reportNumber}`).toEqual([]);
        expect(readFileSync(join(branch.outFolder, ownFileName), "utf8")).toBe("mine");
        const filesInFolder = Object.keys(readFolder(branch.outFolder))
          .map((path) => relative(branch.outFolder, path).split(sep).join("/"))
          .filter((fileName) => fileName !== ownFileName);
        const record = branch.store.getExportRecord(branch.sessionId);
        expect((record?.files ?? []).toSorted(), `report ${reportNumber}`).toEqual(filesInFolder.toSorted());
        // When: exported again, then the folder is complete and its checksum list holds
        await exportDay(branch, settings);
        expect(await verifyFolder(branch.outFolder), `report ${reportNumber}`).toMatchObject({
          missingFileNames: [],
          changedFileNames: [],
          unlistedFileNames: [ownFileName],
        });
        branch.store.close();
      }
    },
  );

  it("changes nothing as long as the stills are being made", async () => {
    // Given: a finished export, then a cancellation during the stills
    const settings = { ...DAY_SETTINGS, video: false };
    await exportDay(day, settings);
    const folderBefore = readFolder(day.outFolder);
    const recordBefore = getRecord();
    const controller = new AbortController();
    const options = {
      abortSignal: controller.signal,
      onProgress: (step: string) => void (step === "stills" && controller.abort()),
    };
    await expect(exportDay(day, settings, options)).rejects.toMatchObject({ name: "AbortError" });
    // Then: folder and record are as before
    expect(readFolder(day.outFolder)).toEqual(folderBefore);
    expect(getRecord()).toEqual(recordBefore);
    // Then: into a new folder, not even the folder is left
    const newDay = { ...day, outFolder: join(day.folder, "neu", "tief") };
    mkdirSync(join(day.folder, "neu"));
    await expect(exportDay(newDay, settings, options)).rejects.toMatchObject({ name: "AbortError" });
    expect(readdirSync(join(day.folder, "neu"))).toEqual([]);
    rmSync(join(day.folder, "neu"), { recursive: true });
  });

  it("writes nothing at all if the space does not suffice", async () => {
    // Given: a finished export; the video has to be rendered anew
    await exportDay(day);
    changeSound();
    const folderBefore = readFolder(day.outFolder);
    const recordBefore = getRecord();
    // When: exported with a video estimated larger than any drive
    const calls: string[] = [];
    const failedExport = exportDay(day, DAY_SETTINGS, {
      montageSizeFactor: 1e12,
      onWriting: () => calls.push("onWriting"),
      onFiles: () => calls.push("onFiles"),
    });
    // Then: the error names it before anything changed
    await expect(failedExport).rejects.toMatchObject({
      code: "media/export.notEnoughSpace",
      params: { missingBytes: expect.any(Number), forWhat: expect.stringMatching(/montageVideo|workFolder/) },
    });
    expect(calls).toEqual([]);
    expect(readFolder(day.outFolder)).toEqual(folderBefore);
    expect(getRecord()).toEqual(recordBefore);
  });

  it("needs no space for a video that stays", async () => {
    // Given: a finished export
    await exportDay(day);
    // Then: even an absurd estimate does not matter, because no video is written
    await expect(exportDay(day, DAY_SETTINGS, { montageSizeFactor: 1e12 })).resolves.toBeDefined();
  });

  it("clears away part files of a crashed export and leaves foreign files alone", async () => {
    // Given: a folder a crashed export left, with files of the user in it
    const settings = { ...DAY_SETTINGS, video: false, originals: true };
    const deviceFolder = join(day.outFolder, "Originale", "Kamera");
    mkdirSync(deviceFolder, { recursive: true });
    const leftFiles = [
      join(day.outFolder, `${BASE_NAME}.feldspur-teil.mp4`),
      join(day.outFolder, "Test.feldspur-teil.feldspur"),
      join(deviceFolder, "V-01_C0001.feldspur-teil.MP4"),
    ];
    const foreignFiles = [
      join(day.outFolder, "2026-09-14_Testmarkt (Kopie).docx"),
      join(day.outFolder, `${BASE_NAME}_Codierung.mx24`),
      join(day.outFolder, "Notiz zu feldspur-teil.txt"),
      join(day.outFolder, "Originale", "eigene Notiz.txt"),
    ];
    for (const path of [...leftFiles, ...foreignFiles]) writeFileSync(path, basename(path));
    // When: exported with, then without the originals
    await exportDay(day, settings);
    expect(leftFiles.filter((path) => existsSync(path))).toEqual([]);
    await exportDay(day, { ...settings, originals: false });
    // Then: the user's files are as they were, also next to the copies that were taken out
    for (const path of foreignFiles) expect(readFileSync(path, "utf8")).toBe(basename(path));
    expect(readdirSync(join(day.outFolder, "Originale"))).toEqual(["eigene Notiz.txt"]);
  });

  it("does not overwrite an original that has the name of a file of the export", async () => {
    // Given: the video of an earlier export was collected as a source, and lies in the folder
    mkdirSync(day.outFolder);
    const originalPath = join(day.outFolder, VIDEO_NAME);
    copyFileSync(findSource(day, "C0001.MP4").originalPath, originalPath);
    day.store.updateSource(findSource(day, "C0001.MP4").id, { originalPath });
    const folderBefore = readFolder(day.outFolder);
    // When: exported with video, then the export refuses before writing anything
    await expect(exportDay(day)).rejects.toMatchObject({
      code: "media/export.originalInFolder",
      params: { fileName: VIDEO_NAME },
    });
    expect(readFolder(day.outFolder)).toEqual(folderBefore);
    // When: exported without video, then the original is not cleared away as a leftover either
    expect(getNextActions(day, { ...DAY_SETTINGS, video: false }).montageVideo).toBe("none");
    await exportDay(day, { ...DAY_SETTINGS, video: false });
    expect(readFolder(day.outFolder)).toMatchObject(folderBefore);
  });

  it("does not overwrite a file the person puts into the folder while the export runs", async () => {
    // Given: an export without LIESMICH
    const settings = { ...DAY_SETTINGS, video: false };
    await exportDay(day, settings);
    const ownPath = join(day.outFolder, "LIESMICH.html");
    // When: exported with LIESMICH; meanwhile the person saves one of their own
    const cancelledRun = exportDay(
      day,
      { ...settings, readme: true },
      {
        onFiles: (list) => {
          if (list.some(({ state }) => state === "active")) writeFileSync(ownPath, "my own");
        },
      },
    );
    // Then: it stays, and does not count as Feldspur's
    await expect(cancelledRun).rejects.toMatchObject({
      code: "media/export.foreignFileInFolder",
      params: { fileName: "LIESMICH.html" },
    });
    expect(readFileSync(ownPath, "utf8")).toBe("my own");
    expect(findPartFiles(day.outFolder)).toEqual([]);
    expect(getRecord().files.toSorted()).toEqual(SMALL_FILE_NAMES.toSorted());
  });

  // Not on Windows: a link to a file needs a permission there that test runs do not always have.
  const itWithFileLinks = it.skipIf(process.platform === "win32");
  itWithFileLinks(
    "replaces or removes a link in the place of one of its files, never the file it leads to",
    async () => {
      // Given: an export with LIESMICH; the person moved two of its files elsewhere and left links in their places
      const settings = { ...DAY_SETTINGS, video: false, readme: true };
      await exportDay(day, settings);
      const movedFolder = join(day.folder, `Verschoben${branchNumber}`);
      mkdirSync(movedFolder);
      const linkedFileNames = [TRANSCRIPT_NAME, "LIESMICH.html"];
      for (const fileName of linkedFileNames) {
        renameSync(join(day.outFolder, fileName), join(movedFolder, fileName));
        symlinkSync(join(movedFolder, fileName), join(day.outFolder, fileName), "file");
      }
      const movedBefore = readFolder(movedFolder);
      // When: exported without LIESMICH: the session transcript is written anew, the LIESMICH taken out
      await exportDay(day, { ...settings, readme: false });
      // Then: the moved files are as they were; the folder has a new session transcript and no LIESMICH
      expect(readFolder(movedFolder)).toEqual(movedBefore);
      expect(lstatSync(join(day.outFolder, TRANSCRIPT_NAME)).isFile()).toBe(true);
      expect(readdirSync(day.outFolder)).not.toContain("LIESMICH.html");
    },
  );

  it("knows a file as its own even if the app crashed right after the file got its name", async () => {
    // Given: the first export; the last state it recorded before each file got its name
    const recordedFiles: string[][] = [];
    await exportDay(
      day,
      { ...DAY_SETTINGS, video: false },
      {
        onFolderStateChange: ({ files }) => {
          if (!files.every((fileName) => existsSync(join(day.outFolder, fileName)))) recordedFiles.push(files);
        },
      },
    );
    // Then: each was recorded before it lay there
    expect(recordedFiles.map((files) => files.at(-1))).toEqual(SMALL_FILE_NAMES);
  });

  it("does not replace the open project file by its copy, also via a link", async () => {
    // Given: the project was opened from the session's export folder; the folder is reached by another path
    mkdirSync(day.outFolder);
    const openPath = join(day.outFolder, "Test.feldspur");
    day.store.backupTo(openPath);
    day.store.close();
    day.store = ProjectStore.open(openPath);
    const linkedFolder = join(day.folder, `Verweis${branchNumber}`);
    symlinkSync(day.outFolder, linkedFolder, "junction");
    // When: exported with originals and project file, by both paths, then it refuses
    for (const outFolder of [day.outFolder, linkedFolder])
      await expect(exportDay({ ...day, outFolder }, { ...DAY_SETTINGS, originals: true })).rejects.toMatchObject({
        code: "media/export.projectFileInFolder",
      });
    expect(readdirSync(day.outFolder).filter((fileName) => !/-(wal|shm)$/.test(fileName))).toEqual(["Test.feldspur"]);
  });

  it("says when the drive is not there instead of creating its folder", async () => {
    // Given: an export folder on a drive that is unplugged
    const outFolder = join(day.folder, "Laufwerk", "Ausgabe", "Testmarkt");
    // Then: the error names the folder, and nothing is created
    await expect(exportDay({ ...day, outFolder })).rejects.toMatchObject({
      code: "media/export.exportFolderMissing",
      params: { folder: join(day.folder, "Laufwerk", "Ausgabe") },
    });
    expect(existsSync(join(day.folder, "Laufwerk"))).toBe(false);
  });

  it("copies an original anew if its copy has the same size but other content", async () => {
    // Given: an export with originals and checksum list
    const settings = { ...DAY_SETTINGS, video: false, originals: true, manifest: true };
    await exportDay(day, settings);
    const copyPath = Object.keys(readFolder(join(day.outFolder, "Originale"))).find((path) => path.endsWith(".jpg"))!;
    const content = readFileSync(copyPath);
    const { atime, mtime } = statSync(copyPath);
    // When: a byte of a copy changes, with the same size and a time too close to tell that someone changed it
    // (`isFileChangedSince`), and it is exported again
    writeFileSync(copyPath, Buffer.concat([content.subarray(0, -1), Buffer.from([content.at(-1)! ^ 1])]));
    utimesSync(copyPath, atime, new Date(mtime.getTime() + 1000));
    await exportDay(day, settings, { onFiles: noteStates });
    // Then: the copy is right again, and the list holds
    expect(readFileSync(copyPath)).toEqual(content);
    expect(states.originals).toBe("done");
    expect(await verifyFolder(day.outFolder)).toMatchObject({
      missingFileNames: [],
      changedFileNames: [],
      unlistedFileNames: [],
    });
    // When: nothing changed, then the copies stay
    await exportDay(day, settings, { onFiles: noteStates });
    expect(states.originals).toBe("kept");
    expect(getNextActions(day, settings).originals).toBe("keep");
  });

  it("remembers each file as soon as it is complete, as if the app crashed next", async () => {
    // When: an export runs; the record is read at every step
    const settings = { ...DAY_SETTINGS, video: false, manifest: true };
    const recordedFiles: string[][] = [];
    await exportDay(day, settings);
    await exportDay(day, settings, {
      onFiles: () => recordedFiles.push(getRecord().files),
      overlay: drawNothing,
    });
    // Then: the checksum list of the last export is out from the start and back only at the end
    expect(recordedFiles[0]).not.toContain("manifest-sha256.txt");
    expect(recordedFiles[0]).toEqual(expect.arrayContaining(SMALL_FILE_NAMES));
    expect(recordedFiles.at(-1)).toContain("manifest-sha256.txt");
  });
});

function findPartFiles(folder: string) {
  return Object.keys(readFolder(folder)).filter((path) => path.includes(".feldspur-teil"));
}

/** All files below a folder with their content, to compare before and after. */
function readFolder(folder: string) {
  return Object.fromEntries(
    readdirSync(folder, { recursive: true, withFileTypes: true })
      .filter((entry) => entry.isFile())
      .map((entry) => join(entry.parentPath, entry.name))
      .toSorted()
      .map((path) => [path, readFileSync(path).toString("base64")]),
  );
}
