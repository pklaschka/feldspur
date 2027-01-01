/**
 * What an export does with a file of the last export that someone changed since (`ensureNothingChangedLost` in
 * `packages/media/src/export/export-check.ts`, `ExportFolder.requireUnchanged` in `export-folder.ts`): it stops before it
 * replaces or takes out such a file, the file stays as it is, and an unchanged file never stops it. With real FFmpeg.
 */
import { readdirSync, readFileSync, renameSync, rmSync, statSync, utimesSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import { ProjectStore, type ExportSettings } from "@feldspur/core";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vite-plus/test";
import {
  BASE_NAME,
  branchExportDay,
  createExportDay,
  DAY_SETTINGS,
  exportDay,
  findSource,
  removeExportDay,
  type ExportDay,
} from "./export-day.ts";
import { hasFFmpeg } from "../fixtures.ts";
import type { ExportFolderState } from "../../src/export/export-folder-state.ts";
import { verifyFolder } from "../../src/export/writing/originals-copy.ts";

const TRANSCRIPT_NAME = `${BASE_NAME}.docx`;
const COMPANION_LOG_NAME = `${BASE_NAME}_Begleitprotokoll.csv`;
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

describe.skipIf(!hasFFmpeg())("A file of the last export that someone changed since", () => {
  let importedDay: ExportDay;
  let day: ExportDay;
  let branchNumber = 0;
  const getRecord = () => day.store.getExportRecord(day.sessionId)!;
  /** Makes the next export render the video anew. */
  const changeSound = (volumeManualGainDb = -7) =>
    day.store.updateSource(findSource(day, "ZOOM0001.m4a").id, { volumeMode: "manual", volumeManualGainDb });

  beforeAll(async () => {
    importedDay = await createExportDay();
  }, 120_000);
  afterAll(() => removeExportDay(importedDay));
  beforeEach(() => {
    const name = `Geaendert${++branchNumber}`;
    day = { ...branchExportDay(importedDay, name), outFolder: join(importedDay.folder, name) };
  });
  afterEach(() => day.store.close());

  const README_FILE_NAME = "LIESMICH.html";
  const VIEWER_NAME = `${BASE_NAME}.html`;
  /** Sets the time a file was changed, so that a test need not wait for the clock. */
  const shiftModifiedTime = (path: string, shiftDurationMs: number) => {
    const { atime, mtimeMs } = statSync(path);
    utimesSync(path, atime, new Date(mtimeMs + shiftDurationMs));
  };
  const isDocx = (path: string) => readFileSync(path).subarray(0, 2).toString() === "PK";
  const getStopAt = (fileName: string) => ({
    code: "media/export.changedFileInFolder",
    params: { folderName: basename(day.outFolder), fileName },
  });

  it("stops the export before anything changes, until the file is out of the way", async () => {
    // Given: an export with LIESMICH; the person writes notes into the session transcript and a LIESMICH of their own
    const settings = { ...DAY_SETTINGS, video: false, readme: true };
    await exportDay(day, settings);
    writeFileSync(join(day.outFolder, TRANSCRIPT_NAME), "meine Notizen");
    writeFileSync(join(day.outFolder, README_FILE_NAME), "meine Fassung");
    const folderBefore = readFolder(day.outFolder);
    const recordBefore = getRecord();
    // When: exported without LIESMICH. Then: it stops at the file it would replace
    await expect(exportDay(day, { ...settings, readme: false })).rejects.toMatchObject(getStopAt(TRANSCRIPT_NAME));
    expect(readFolder(day.outFolder)).toEqual(folderBefore);
    expect(getRecord()).toEqual(recordBefore);
    // When: the person renames it. Then: it stops at the file it would take out
    renameSync(join(day.outFolder, TRANSCRIPT_NAME), join(day.outFolder, "Meine Notizen.docx"));
    const folderWithRenamedFile = readFolder(day.outFolder);
    await expect(exportDay(day, { ...settings, readme: false })).rejects.toMatchObject(getStopAt(README_FILE_NAME));
    expect(readFolder(day.outFolder)).toEqual(folderWithRenamedFile);
    expect(getRecord()).toEqual(recordBefore);
    // When: the person deletes that one. Then: the export goes through, and the renamed file is as it was
    rmSync(join(day.outFolder, README_FILE_NAME));
    await exportDay(day, { ...settings, readme: false });
    expect(isDocx(join(day.outFolder, TRANSCRIPT_NAME))).toBe(true);
    expect(readFileSync(join(day.outFolder, "Meine Notizen.docx"), "utf8")).toBe("meine Notizen");
    expect(readdirSync(day.outFolder)).not.toContain(README_FILE_NAME);
    expect(getRecord().isIncomplete).toBe(false);
  });

  it("stops also if every file is to be written anew", async () => {
    // Given
    const settings = { ...DAY_SETTINGS, video: false };
    await exportDay(day, settings);
    writeFileSync(join(day.outFolder, COMPANION_LOG_NAME), "von Hand");
    // When, Then
    await expect(exportDay(day, settings, { rewriteAll: true })).rejects.toMatchObject(getStopAt(COMPANION_LOG_NAME));
    expect(readFileSync(join(day.outFolder, COMPANION_LOG_NAME), "utf8")).toBe("von Hand");
  });

  it("writes a file anew that someone deleted", async () => {
    // Given
    const settings = { ...DAY_SETTINGS, video: false, readme: true };
    await exportDay(day, settings);
    rmSync(join(day.outFolder, TRANSCRIPT_NAME));
    rmSync(join(day.outFolder, README_FILE_NAME));
    // When
    await exportDay(day, settings);
    // Then
    expect(isDocx(join(day.outFolder, TRANSCRIPT_NAME))).toBe(true);
    expect(readdirSync(day.outFolder)).toContain(README_FILE_NAME);
  });

  it("takes a file for unchanged whose time is off by less than two seconds, as on a FAT drive", async () => {
    // Given
    const settings = { ...DAY_SETTINGS, video: false };
    await exportDay(day, settings);
    // When: the drive reports the times coarser than they were set
    shiftModifiedTime(join(day.outFolder, TRANSCRIPT_NAME), 1900);
    shiftModifiedTime(join(day.outFolder, COMPANION_LOG_NAME), -1900);
    // Then
    await exportDay(day, settings);
    // When: a time is further off
    shiftModifiedTime(join(day.outFolder, TRANSCRIPT_NAME), 2500);
    // Then
    await expect(exportDay(day, settings)).rejects.toMatchObject(getStopAt(TRANSCRIPT_NAME));
  });

  it("replaces it as before if the project file has no stamp for it", async () => {
    // Given: the record of an export from before stamps were kept for every file
    const settings = { ...DAY_SETTINGS, video: false };
    await exportDay(day, settings);
    day.store.saveExportRecord({ ...getRecord(), fileStamps: {} });
    writeFileSync(join(day.outFolder, TRANSCRIPT_NAME), "meine Notizen");
    // When
    await exportDay(day, settings);
    // Then
    expect(isDocx(join(day.outFolder, TRANSCRIPT_NAME))).toBe(true);
  });

  it("stops at a copy of the project file someone went on working in", async () => {
    // Given: an export with originals
    const settings = { ...DAY_SETTINGS, video: false, originals: true, manifest: true };
    await exportDay(day, settings);
    const projectCopyPath = join(day.outFolder, "Test.feldspur");
    // When: someone goes on working in the copy of the project file
    const projectCopy = ProjectStore.open(projectCopyPath);
    projectCopy.addSession({ title: "Weitergearbeitet", date: "2026-09-15" });
    projectCopy.close();
    shiftModifiedTime(projectCopyPath, 60_000);
    const folderBefore = readFolder(day.outFolder);
    // Then: nothing in the folder changes, their work is still in the copy
    await expect(exportDay(day, settings)).rejects.toMatchObject(getStopAt("Test.feldspur"));
    expect(readFolder(day.outFolder)).toEqual(folderBefore);
    const projectCopyAfter = ProjectStore.open(projectCopyPath);
    expect(projectCopyAfter.listSessions()).toHaveLength(2);
    projectCopyAfter.close();
  });

  it("stops at a copy of an original with other content once reading shows it, and leaves one that was only touched", async () => {
    // Given: an export with originals
    const settings = { ...DAY_SETTINGS, video: false, originals: true, manifest: true };
    await exportDay(day, settings);
    const copyPaths = Object.keys(readFolder(join(day.outFolder, "Originale")));
    const photoCopyPath = copyPaths.find((path) => path.endsWith(".jpg"))!;
    const soundCopyPath = copyPaths.find((path) => path.endsWith(".m4a"))!;
    // When: a copy is saved again with what it held
    shiftModifiedTime(soundCopyPath, 60_000);
    // Then: it stays, and the export goes through
    await exportDay(day, settings);
    // When: a byte of a copy changes
    const content = readFileSync(photoCopyPath);
    const changedContent = Buffer.concat([content.subarray(0, -1), Buffer.from([content.at(-1)! ^ 1])]);
    writeFileSync(photoCopyPath, changedContent);
    shiftModifiedTime(photoCopyPath, 60_000);
    // Then: the export stops at it and leaves it; what it wrote until then is whole
    const photoCopyName = `Originale/${basename(join(photoCopyPath, ".."))}/${basename(photoCopyPath)}`;
    await expect(exportDay(day, settings)).rejects.toMatchObject(getStopAt(photoCopyName));
    expect(readFileSync(photoCopyPath)).toEqual(changedContent);
    expect(findPartFiles(day.outFolder)).toEqual([]);
    expect(getRecord().isIncomplete).toBe(true);
    // When: the person moves it away
    renameSync(photoCopyPath, join(day.folder, `${basename(day.outFolder)}-mein-Foto.jpg`));
    await exportDay(day, settings);
    // Then
    expect(readFileSync(photoCopyPath)).toEqual(content);
    expect(await verifyFolder(day.outFolder)).toMatchObject({ missingFileNames: [], changedFileNames: [] });
    expect(getRecord().isIncomplete).toBe(false);
  });

  it("stops at a file that is changed while the export runs, without touching it", { timeout: 60_000 }, async () => {
    // Given: an export with viewer; afterwards the sound changes
    const settings = { ...DAY_SETTINGS, viewer: true };
    await exportDay(day, settings);
    changeSound();
    const viewerPath = join(day.outFolder, VIEWER_NAME);
    // When: while the video is rendered, the person saves the viewer with something of their own
    let isChanged = false;
    const nextExport = exportDay(day, settings, {
      onProgress: (step) => {
        if (step !== "montageVideo" || isChanged) return;
        isChanged = true;
        writeFileSync(viewerPath, "meine Fassung");
      },
    });
    // Then
    await expect(nextExport).rejects.toMatchObject(getStopAt(VIEWER_NAME));
    expect(readFileSync(viewerPath, "utf8")).toBe("meine Fassung");
    expect(findPartFiles(day.outFolder)).toEqual([]);
    expect(getRecord().isIncomplete).toBe(true);
    // When: exported again. Then: it stops before anything changes
    const folderBefore = readFolder(day.outFolder);
    await expect(exportDay(day, settings)).rejects.toMatchObject(getStopAt(VIEWER_NAME));
    expect(readFolder(day.outFolder)).toEqual(folderBefore);
    // When: the file is out of the way. Then: the export goes through
    renameSync(viewerPath, join(day.outFolder, "Meine Fassung.html"));
    await exportDay(day, settings);
    expect(readFileSync(viewerPath, "utf8")).toContain("<!doctype html>");
    expect(getRecord().isIncomplete).toBe(false);
  });

  it("stops before anything changes if a file it takes out is changed while the stills are made", async () => {
    // Given: an export with LIESMICH
    const settings = { ...DAY_SETTINGS, video: false, readme: true };
    await exportDay(day, settings);
    const recordBefore = getRecord();
    // When: exported without it, and the person saves it after the checks
    let folderBefore: ReturnType<typeof readFolder> | null = null;
    const nextExport = exportDay(
      day,
      { ...settings, readme: false },
      {
        onProgress: (step) => {
          if (step !== "stills" || folderBefore) return;
          writeFileSync(join(day.outFolder, README_FILE_NAME), "meine Fassung");
          folderBefore = readFolder(day.outFolder);
        },
      },
    );
    // Then
    await expect(nextExport).rejects.toMatchObject(getStopAt(README_FILE_NAME));
    expect(folderBefore).not.toBeNull();
    expect(readFolder(day.outFolder)).toEqual(folderBefore);
    expect(getRecord()).toEqual(recordBefore);
  });

  it("stops at a file the person puts where the export has just taken its own out", async () => {
    // Given: an export with LIESMICH
    const settings = { ...DAY_SETTINGS, video: false, readme: true };
    await exportDay(day, settings);
    const readmePath = join(day.outFolder, README_FILE_NAME);
    // When: exported again; once the old LIESMICH is taken out, the person saves one of their own under its name
    const nextExport = exportDay(day, settings, {
      onFolderStateChange: (folderState) => {
        day.store.saveExportRecord({ ...getRecord(), ...folderState, isIncomplete: true });
        if (!folderState.files.includes(README_FILE_NAME)) writeFileSync(readmePath, "meine Fassung");
      },
    });
    // Then: it is theirs, although the last export had a file of that name
    await expect(nextExport).rejects.toMatchObject({
      code: "media/export.foreignFileInFolder",
      params: { folderName: basename(day.outFolder), fileName: README_FILE_NAME },
    });
    expect(readFileSync(readmePath, "utf8")).toBe("meine Fassung");
    // And: the next export stops at it as well
    await expect(exportDay(day, settings)).rejects.toMatchObject({ code: "media/export.foreignFileInFolder" });
    expect(readFileSync(readmePath, "utf8")).toBe("meine Fassung");
  });

  it("stops at a file the person puts into a new folder right before the first file is written", async () => {
    // Given: nothing exported yet. When: the person saves their own LIESMICH there in the moment the export begins to write
    const settings = { ...DAY_SETTINGS, video: false, readme: true };
    const readmePath = join(day.outFolder, README_FILE_NAME);
    const firstExport = exportDay(day, settings, { onWriting: () => writeFileSync(readmePath, "meine Fassung") });
    // Then: it is neither taken out with the files that describe the folder nor replaced
    await expect(firstExport).rejects.toMatchObject({
      code: "media/export.foreignFileInFolder",
      params: { folderName: basename(day.outFolder), fileName: README_FILE_NAME },
    });
    expect(readFileSync(readmePath, "utf8")).toBe("meine Fassung");
  });

  it("does not take its own new file for a changed one after a crash right after the file got its name", async () => {
    // Given: a finished export, and one after it of which the project file knows every step
    const settings = { ...DAY_SETTINGS, video: false };
    await exportDay(day, settings);
    const recordBefore = getRecord();
    const folderStates: ExportFolderState[] = [];
    await exportDay(day, settings, { onFolderStateChange: (folderState) => folderStates.push(folderState) });
    // When: the app crashed while the session transcript got its name: its place was claimed, the file not yet noted
    const stateAtClaim = folderStates.find(
      ({ files, fileStamps }) => files.includes(TRANSCRIPT_NAME) && !(TRANSCRIPT_NAME in fileStamps),
    );
    expect(stateAtClaim).toBeDefined();
    day.store.saveExportRecord({ ...recordBefore, ...stateAtClaim, isIncomplete: true });
    // Then: the stamp of the file that lay there before is gone, and the next export goes through
    await exportDay(day, settings);
    expect(getRecord().isIncomplete).toBe(false);
  });

  it("still stops at a file changed after an export ended just before replacing it", async () => {
    // Given: a finished export, and one after it that ends when the new session transcript is complete but has not
    // got its name yet (cancelled then; or the old one is open in Word, and Windows refuses to replace it)
    const settings = { ...DAY_SETTINGS, video: false };
    await exportDay(day, settings);
    const transcriptPath = join(day.outFolder, TRANSCRIPT_NAME);
    const transcriptOfFirstExport = readFileSync(transcriptPath);
    const controller = new AbortController();
    const cancelledExport = exportDay(day, settings, {
      rewriteAll: true,
      abortSignal: controller.signal,
      onFolderStateChange: (folderState) => {
        day.store.saveExportRecord({ ...getRecord(), ...folderState, isIncomplete: true });
        if (folderState.files.includes(TRANSCRIPT_NAME) && !(TRANSCRIPT_NAME in folderState.fileStamps))
          controller.abort();
      },
    });
    await expect(cancelledExport).rejects.toMatchObject({ name: "AbortError" });
    expect(readFileSync(transcriptPath)).toEqual(transcriptOfFirstExport);
    // When: the person writes notes into the file that is still the first export's
    writeFileSync(transcriptPath, "meine Notizen");
    // Then
    await expect(exportDay(day, settings)).rejects.toMatchObject(getStopAt(TRANSCRIPT_NAME));
    expect(readFileSync(transcriptPath, "utf8")).toBe("meine Notizen");
  });

  it("still stops at a file changed while an export was trying to replace it", async () => {
    // Given: a finished export, and one after it during which the person saves their notes in the session transcript
    // in the last moment, when its place is already claimed in the project file
    const settings = { ...DAY_SETTINGS, video: false };
    await exportDay(day, settings);
    const transcriptPath = join(day.outFolder, TRANSCRIPT_NAME);
    const stoppedExport = exportDay(day, settings, {
      onFolderStateChange: (folderState) => {
        day.store.saveExportRecord({ ...getRecord(), ...folderState, isIncomplete: true });
        if (!folderState.files.includes(TRANSCRIPT_NAME) || TRANSCRIPT_NAME in folderState.fileStamps) return;
        writeFileSync(transcriptPath, "meine Notizen");
      },
    });
    // Then: this export stops at it, and so does the next one
    await expect(stoppedExport).rejects.toMatchObject(getStopAt(TRANSCRIPT_NAME));
    await expect(exportDay(day, settings)).rejects.toMatchObject(getStopAt(TRANSCRIPT_NAME));
    expect(readFileSync(transcriptPath, "utf8")).toBe("meine Notizen");
  });

  it("does not stop at a copy whose original was missing while every file was written anew", async () => {
    // Given: an export with originals; the drive with the sound is unplugged
    const settings = { ...DAY_SETTINGS, video: false, originals: true, manifest: true };
    await exportDay(day, settings);
    const { originalPath } = findSource(day, "ZOOM0001.m4a");
    renameSync(originalPath, `${originalPath}.weg`);
    // When: every file is written anew. Then: the copy from before still belongs to the export
    await exportDay(day, settings, { rewriteAll: true }).finally(() => renameSync(`${originalPath}.weg`, originalPath));
    expect((await verifyFolder(day.outFolder)).unlistedFileNames).toEqual([]);
    // When: exported again. Then: nothing is in the way
    await exportDay(day, settings);
    expect(getRecord().isIncomplete).toBe(false);
  });

  it(
    "never stops on the way through export, export again, cancelled export, export again",
    { timeout: 180_000 },
    async () => {
      const cancelAt = async (cancelStep: string, options: Parameters<typeof exportDay>[2] = {}) => {
        const controller = new AbortController();
        const cancelledExport = exportDay(day, ALL_FILES, {
          ...options,
          abortSignal: controller.signal,
          onProgress: (step, done) => step === cancelStep && done > 0 && controller.abort(),
        });
        await expect(cancelledExport).rejects.toMatchObject({ name: "AbortError" });
      };
      // The whole way twice: the second round starts from a folder that has been through everything.
      for (const round of [1, 2]) {
        await exportDay(day, ALL_FILES);
        await exportDay(day, ALL_FILES);
        changeSound(-7 - round);
        await cancelAt("montageVideo");
        await exportDay(day, ALL_FILES);
        await cancelAt("originalsCopy", { rewriteAll: true });
        await exportDay(day, ALL_FILES);
        // Fewer files: LIESMICH, viewer and the copies are taken out.
        await exportDay(day, { ...ALL_FILES, readme: false, viewer: false, originals: false });
      }
      expect(getRecord().isIncomplete).toBe(false);
    },
  );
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
