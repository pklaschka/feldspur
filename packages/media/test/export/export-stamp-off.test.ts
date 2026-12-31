/**
 * What an export does with a file of the last export whose stamp is off, but which nobody changed (`findChangedFile` in
 * `packages/media/src/export/export-check.ts`): the checksum list in the folder vouches for it, and the export does not stop.
 * Without the list, without the file in it, or with another checksum it stops as for any changed file
 * (`export-changed-files.test.ts`). With real FFmpeg.
 */
import { createHash } from "node:crypto";
import { readdirSync, readFileSync, rmSync, statSync, utimesSync, writeFileSync } from "node:fs";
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
  getNextActions,
  removeExportDay,
  type ExportDay,
} from "./export-day.ts";
import { hasFFmpeg } from "../fixtures.ts";
import { MANIFEST_NAME, README_NAME } from "../../src/dataset/dataset.shared.ts";
import { verifyFolder } from "../../src/export/writing/originals-copy.ts";

const TRANSCRIPT_NAME = `${BASE_NAME}.docx`;
const PROJECT_COPY_NAME = "Test.feldspur";
/** Every kind of file except the video. */
const WITH_LIST: ExportSettings = {
  ...DAY_SETTINGS,
  video: false,
  viewer: true,
  readme: true,
  changeLog: true,
  manifest: true,
  roCrate: true,
  originals: true,
};
const HOUR_DURATION_MS = 3_600_000;

describe.skipIf(!hasFFmpeg())("A file of the last export whose stamp is off", () => {
  let importedDay: ExportDay;
  let day: ExportDay;
  let branchNumber = 0;
  const getRecord = () => day.store.getExportRecord(day.sessionId)!;
  const getStopAt = (fileName: string) => ({
    code: "media/export.changedFileInFolder",
    params: { folderName: basename(day.outFolder), fileName },
  });

  beforeAll(async () => {
    importedDay = await createExportDay();
  }, 120_000);
  afterAll(() => removeExportDay(importedDay));
  beforeEach(() => {
    const name = `Stempel${++branchNumber}`;
    day = { ...branchExportDay(importedDay, name), outFolder: join(importedDay.folder, name) };
  });
  afterEach(() => day.store.close());

  it.each`
    case                                                               | shiftDurationMs
    ${"the folder was copied without the times"}                       | ${24 * HOUR_DURATION_MS}
    ${"a FAT drive reports them an hour off after the clocks changed"} | ${-HOUR_DURATION_MS}
  `("does not stop the export if $case", { timeout: 60_000 }, async ({ shiftDurationMs }) => {
    // Given: an export with every kind of file, also the video
    const settings = { ...WITH_LIST, video: true };
    await exportDay(day, settings);
    const fileNamesBefore = findFilePaths(day.outFolder);
    // When: every file has another time, none another content
    shiftAllModifiedTimes(day.outFolder, shiftDurationMs);
    const steps: string[] = [];
    await exportDay(day, settings, { onProgress: (step) => steps.push(step) });
    // Then: it went through, and said what it was reading before it wrote
    expect(getRecord().isIncomplete).toBe(false);
    expect(findFilePaths(day.outFolder)).toEqual(fileNamesBefore);
    expect(await verifyFolder(day.outFolder)).toMatchObject({ missingFileNames: [], changedFileNames: [] });
    expect(steps.indexOf("checksumList")).toBeGreaterThanOrEqual(0);
    expect(steps.indexOf("checksumList")).toBeLessThan(steps.indexOf("stills"));
    // When: exported once more. Then: nothing is off any more, nothing is read before writing
    const stepsOfNextExport: string[] = [];
    await exportDay(day, settings, { onProgress: (step) => stepsOfNextExport.push(step) });
    expect(stepsOfNextExport.indexOf("checksumList")).toBeGreaterThan(stepsOfNextExport.indexOf("stills"));
  });

  it("does not stop the export of a project opened from a backup older than the export in the folder", async () => {
    // Given: an export, a backup of the project file, more work, and an export of that
    await exportDay(day, WITH_LIST);
    const backupPath = join(day.folder, `${basename(day.outFolder)}-Sicherung.feldspur`);
    day.store.backupTo(backupPath);
    day.store.addDiaryEntry({
      sessionId: day.sessionId,
      frames: [{ sourceId: findSource(day, "Tagebuch_S01.jpg").id, x: 0, y: 0.5, width: 1, height: 0.5 }],
      notedAtPlainDateTimeMs: Date.UTC(2026, 8, 14, 10, 15, 4),
      diaryEntryMode: "short",
      shortText: "Nach der Sicherung",
    });
    await exportDay(day, WITH_LIST);
    shiftAllModifiedTimes(day.outFolder, HOUR_DURATION_MS);
    const transcriptOfLaterWork = readFileSync(join(day.outFolder, TRANSCRIPT_NAME));
    // When: the backup is opened and exported into the same folder
    day.store.close();
    day = { ...day, store: ProjectStore.open(backupPath) };
    await exportDay(day, WITH_LIST);
    // Then: the files of the export it does not remember are replaced, none of them stopped it
    expect(readFileSync(join(day.outFolder, TRANSCRIPT_NAME))).not.toEqual(transcriptOfLaterWork);
    expect(getRecord().isIncomplete).toBe(false);
    expect(await verifyFolder(day.outFolder)).toMatchObject({ missingFileNames: [], changedFileNames: [] });
  });

  it("stops at a file someone changed, also if it has the size it had", async () => {
    // Given
    await exportDay(day, WITH_LIST);
    // When: a byte of the session transcript changes, and every file has another time
    const transcriptPath = join(day.outFolder, TRANSCRIPT_NAME);
    const content = readFileSync(transcriptPath);
    writeFileSync(transcriptPath, Buffer.concat([content.subarray(0, -1), Buffer.from([content.at(-1)! ^ 1])]));
    shiftAllModifiedTimes(day.outFolder, HOUR_DURATION_MS);
    const folderBefore = readFolder(day.outFolder);
    const recordBefore = getRecord();
    // Then: nothing changes
    await expect(exportDay(day, WITH_LIST)).rejects.toMatchObject(getStopAt(TRANSCRIPT_NAME));
    expect(readFolder(day.outFolder)).toEqual(folderBefore);
    expect(getRecord()).toEqual(recordBefore);
  });

  it("stops if the checksum list is missing, or does not name the file", async () => {
    // Given: an export with the list, one without; in both every file has another time
    const settingsWithoutViewer = { ...WITH_LIST, viewer: false };
    await exportDay(day, settingsWithoutViewer);
    const listPath = join(day.outFolder, MANIFEST_NAME);
    const listText = readFileSync(listPath, "utf8");
    shiftAllModifiedTimes(day.outFolder, HOUR_DURATION_MS);
    // When: the list has no line for the session transcript. Then: the export stops there, and has read no file
    const listWithoutTranscript = listText.replace(/^.*\.docx\n/m, "");
    expect(listWithoutTranscript).not.toBe(listText);
    writeFileSync(listPath, listWithoutTranscript);
    const steps: string[] = [];
    const exportWithShortList = exportDay(day, settingsWithoutViewer, { onProgress: (step) => steps.push(step) });
    await expect(exportWithShortList).rejects.toMatchObject(getStopAt(TRANSCRIPT_NAME));
    expect(steps).not.toContain("checksumList");
    // When: the list is gone. Then: the same
    rmSync(listPath);
    const folderBefore = readFolder(day.outFolder);
    await expect(exportDay(day, settingsWithoutViewer)).rejects.toMatchObject(getStopAt(TRANSCRIPT_NAME));
    expect(readFolder(day.outFolder)).toEqual(folderBefore);
  });

  it("stops at the checksum list itself if someone wrote something else into it", async () => {
    // Given
    await exportDay(day, WITH_LIST);
    const listPath = join(day.outFolder, MANIFEST_NAME);
    // When
    writeFileSync(listPath, `${readFileSync(listPath, "utf8")}meine Anmerkung\n`);
    // Then
    await expect(exportDay(day, WITH_LIST)).rejects.toMatchObject(getStopAt(MANIFEST_NAME));
    expect(readFileSync(listPath, "utf8")).toContain("meine Anmerkung");
  });

  it("stops at a file that is saved after the list vouched for it, before anything changes", async () => {
    // Given: an export with LIESMICH, of which every file has another time
    await exportDay(day, WITH_LIST);
    shiftAllModifiedTimes(day.outFolder, HOUR_DURATION_MS);
    const recordBefore = getRecord();
    // When: exported without it, and the person saves it while the stills are made
    let folderBefore: ReturnType<typeof readFolder> | null = null;
    const nextExport = exportDay(
      day,
      { ...WITH_LIST, readme: false },
      {
        onProgress: (step) => {
          if (step !== "stills" || folderBefore) return;
          writeFileSync(join(day.outFolder, README_NAME), "meine Fassung");
          folderBefore = readFolder(day.outFolder);
        },
      },
    );
    // Then
    await expect(nextExport).rejects.toMatchObject(getStopAt(README_NAME));
    expect(folderBefore).not.toBeNull();
    expect(readFolder(day.outFolder)).toEqual(folderBefore);
    expect(getRecord()).toEqual(recordBefore);
  });

  it("does not stop the next export either if this one is cancelled before it has replaced them all", async () => {
    // Given: an export with video, of which every file has another time
    const settings = { ...WITH_LIST, video: true };
    await exportDay(day, settings);
    shiftAllModifiedTimes(day.outFolder, HOUR_DURATION_MS);
    // When: the next one is cancelled while the video is rendered; the list is gone by then, the viewer not yet replaced
    const controller = new AbortController();
    const cancelledExport = exportDay(day, settings, {
      rewriteAll: true,
      abortSignal: controller.signal,
      onProgress: (step) => step === "montageVideo" && controller.abort(),
    });
    await expect(cancelledExport).rejects.toMatchObject({ name: "AbortError" });
    expect(readdirSync(day.outFolder)).not.toContain(MANIFEST_NAME);
    expect(getRecord().isIncomplete).toBe(true);
    // Then: the one after it goes through, and writes the video anew
    const actionsOfNextExport = getNextActions(day, settings);
    await exportDay(day, settings);
    expect(actionsOfNextExport.montageVideo).toBe("write");
    expect(getRecord().isIncomplete).toBe(false);
    expect(await verifyFolder(day.outFolder)).toMatchObject({ missingFileNames: [], changedFileNames: [] });
  });

  it.each`
    fileName                               | savedAtStep        | what
    ${TRANSCRIPT_NAME}                     | ${"originalsCopy"} | ${"a file written before"}
    ${`${BASE_NAME}_Begleitprotokoll.csv`} | ${"originalsCopy"} | ${"a file kept in the folder"}
    ${PROJECT_COPY_NAME}                   | ${"checksumList"}  | ${"the copy of the project file"}
  `(
    "stops the next export at $what that someone saves while this one goes on",
    async ({ fileName, savedAtStep }: { fileName: string; savedAtStep: string }) => {
      // Given: an export, and one after it during which the person writes into a file that is already finished
      await exportDay(day, WITH_LIST);
      const path = join(day.outFolder, fileName);
      let isSaved = false;
      await exportDay(day, WITH_LIST, {
        onProgress: (step) => {
          if (step !== savedAtStep || isSaved) return;
          isSaved = true;
          writeFileSync(path, "meine Notizen");
        },
      });
      // Then: it went through and left the file; its checksum list does not vouch for it
      expect(isSaved).toBe(true);
      expect(readFileSync(path, "utf8")).toBe("meine Notizen");
      const { changedFileNames, unlistedFileNames } = await verifyFolder(day.outFolder);
      expect([...changedFileNames, ...unlistedFileNames]).toEqual([fileName]);
      // When: exported again. Then
      await expect(exportDay(day, WITH_LIST)).rejects.toMatchObject(getStopAt(fileName));
      expect(readFileSync(path, "utf8")).toBe("meine Notizen");
    },
  );

  it("stops the next export at a copy of an original that someone changes while the others are copied", async () => {
    // Given: an export during which the person draws on the copy of the photo, once it lies there
    let photoCopyName: string | undefined;
    await exportDay(day, WITH_LIST, {
      onFolderStateChange: (folderState) => {
        const copyName = folderState.files.find((fileName) => fileName.endsWith(".jpg"));
        if (photoCopyName || !copyName || !folderState.fileStamps[copyName]) return;
        photoCopyName = copyName;
        writeFileSync(join(day.outFolder, copyName), "meine Zeichnung");
      },
    });
    expect(photoCopyName).toBeDefined();
    // When, Then
    await expect(exportDay(day, WITH_LIST)).rejects.toMatchObject(getStopAt(photoCopyName!));
    expect(readFileSync(join(day.outFolder, photoCopyName!), "utf8")).toBe("meine Zeichnung");
  });

  it("stops at a copy of an original that someone changes before it is its turn to be checked", async () => {
    // Given: an export whose list knows the copy, which therefore need not be read
    await exportDay(day, WITH_LIST);
    const photoCopyName = getRecord().files.find((fileName) => fileName.endsWith(".jpg"))!;
    const photoCopyPath = join(day.outFolder, photoCopyName);
    // When: the next one is under way, and the person changes a byte of it
    let isChanged = false;
    const nextExport = exportDay(day, WITH_LIST, {
      onProgress: (step) => {
        if (step !== "sessionTranscript" || isChanged) return;
        isChanged = true;
        const content = readFileSync(photoCopyPath);
        writeFileSync(photoCopyPath, Buffer.concat([content.subarray(0, -1), Buffer.from([content.at(-1)! ^ 1])]));
        shiftModifiedTime(photoCopyPath, 60_000);
      },
    });
    // Then
    await expect(nextExport).rejects.toMatchObject(getStopAt(photoCopyName));
    expect(isChanged).toBe(true);
  });

  it("stops at a changed file also if the project knows nothing of the export, as long as the list does", async () => {
    // Given: an export, and the project from before it (a backup)
    await exportDay(day, WITH_LIST);
    day.store.deleteExportRecord(day.sessionId);
    const transcriptPath = join(day.outFolder, TRANSCRIPT_NAME);
    writeFileSync(transcriptPath, "meine Notizen");
    const folderBefore = readFolder(day.outFolder);
    // Then
    await expect(exportDay(day, WITH_LIST)).rejects.toMatchObject(getStopAt(TRANSCRIPT_NAME));
    expect(readFolder(day.outFolder)).toEqual(folderBefore);
    // When: the file is out of the way. Then: the unchanged ones do not stop it
    rmSync(transcriptPath);
    await exportDay(day, WITH_LIST);
    expect(getRecord().isIncomplete).toBe(false);
  });

  it("does not believe a checksum list that the export did not write", async () => {
    // Given: an export without the list; the person changes a file and makes a list of their own afterwards
    const settings = { ...WITH_LIST, manifest: false };
    await exportDay(day, settings);
    const transcriptPath = join(day.outFolder, TRANSCRIPT_NAME);
    writeFileSync(transcriptPath, "meine Notizen");
    const checksum = createHash("sha256").update("meine Notizen").digest("hex");
    writeFileSync(join(day.outFolder, MANIFEST_NAME), `${checksum}  ${TRANSCRIPT_NAME}\n`);
    // Then
    await expect(exportDay(day, settings)).rejects.toMatchObject(getStopAt(TRANSCRIPT_NAME));
    expect(readFileSync(transcriptPath, "utf8")).toBe("meine Notizen");
  });

  it("can be cancelled while it reads the files, and has changed nothing then", async () => {
    // Given
    await exportDay(day, WITH_LIST);
    shiftAllModifiedTimes(day.outFolder, HOUR_DURATION_MS);
    const folderBefore = readFolder(day.outFolder);
    const recordBefore = getRecord();
    // When
    const controller = new AbortController();
    const cancelledExport = exportDay(day, WITH_LIST, {
      abortSignal: controller.signal,
      onProgress: (step) => step === "checksumList" && controller.abort(),
    });
    // Then
    await expect(cancelledExport).rejects.toMatchObject({ name: "AbortError" });
    expect(readFolder(day.outFolder)).toEqual(folderBefore);
    expect(getRecord()).toEqual(recordBefore);
  });

  it("still stops at a copy of the project file that was only opened: opening rewrites its first bytes", async () => {
    // Given: an export with originals and the list
    await exportDay(day, WITH_LIST);
    const projectCopyPath = join(day.outFolder, PROJECT_COPY_NAME);
    // When: someone opens the copy and closes it again, without changing anything
    ProjectStore.open(projectCopyPath).close();
    shiftModifiedTime(projectCopyPath, 60_000);
    // Then: the list cannot vouch for it
    await expect(exportDay(day, WITH_LIST)).rejects.toMatchObject(getStopAt(PROJECT_COPY_NAME));
  });
});

/** All files below a folder with their content, to compare before and after. */
function readFolder(folder: string) {
  return Object.fromEntries(findFilePaths(folder).map((path) => [path, readFileSync(path).toString("base64")]));
}

function findFilePaths(folder: string) {
  return readdirSync(folder, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath, entry.name))
    .toSorted();
}

function shiftAllModifiedTimes(folder: string, shiftDurationMs: number) {
  for (const path of findFilePaths(folder)) shiftModifiedTime(path, shiftDurationMs);
}

/** Sets the time a file was changed, so that a test need not wait for the clock. */
function shiftModifiedTime(path: string, shiftDurationMs: number) {
  const { atime, mtimeMs } = statSync(path);
  utimesSync(path, atime, new Date(mtimeMs + shiftDurationMs));
}
