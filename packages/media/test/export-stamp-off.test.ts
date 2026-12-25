/**
 * What an export does with a file of the last export whose stamp is off, but which nobody changed (`findChangedFile` in
 * `packages/media/src/export-check.ts`): the checksum list in the folder vouches for it, and the export does not stop.
 * Without the list, without the file in it, or with another checksum it stops as for any changed file
 * (`export-changed-files.test.ts`). With real FFmpeg.
 */
import { readdirSync, readFileSync, rmSync, statSync, utimesSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import { ProjectStore, type ExportSettings } from "@feldspur/core";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vite-plus/test";
import { MANIFEST_NAME, README_NAME } from "../src/dataset.ts";
import { verifyFolder } from "../src/originals-copy.ts";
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
import { hasFFmpeg } from "./fixtures.ts";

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

const findFilePaths = (dir: string) =>
  readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath, entry.name))
    .toSorted();
/** All files below a folder with their content, to compare before and after. */
const readFolder = (dir: string) =>
  Object.fromEntries(findFilePaths(dir).map((path) => [path, readFileSync(path).toString("base64")]));
/** Sets the time a file was changed, so that a test need not wait for the clock. */
const shiftModifiedTime = (path: string, shiftDurationMs: number) => {
  const { atime, mtimeMs } = statSync(path);
  utimesSync(path, atime, new Date(mtimeMs + shiftDurationMs));
};
const shiftAllModifiedTimes = (dir: string, shiftDurationMs: number) => {
  for (const path of findFilePaths(dir)) shiftModifiedTime(path, shiftDurationMs);
};

describe.skipIf(!hasFFmpeg())("A file of the last export whose stamp is off", () => {
  let importedDay: ExportDay;
  let day: ExportDay;
  let branchNumber = 0;
  const getRecord = () => day.store.getExportRecord(day.sessionId)!;
  const getStopAt = (fileName: string) => ({
    code: "media/export.changedFileInFolder",
    params: { folderName: basename(day.outDir), fileName },
  });

  beforeAll(async () => {
    importedDay = await createExportDay();
  }, 120_000);
  afterAll(() => removeExportDay(importedDay));
  beforeEach(() => {
    const name = `Stempel${++branchNumber}`;
    day = { ...branchExportDay(importedDay, name), outDir: join(importedDay.dir, name) };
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
    const fileNamesBefore = findFilePaths(day.outDir);
    // When: every file has another time, none another content
    shiftAllModifiedTimes(day.outDir, shiftDurationMs);
    const steps: string[] = [];
    await exportDay(day, settings, { onProgress: (step) => steps.push(step) });
    // Then: it went through, and said what it was reading before it wrote
    expect(getRecord().isIncomplete).toBe(false);
    expect(findFilePaths(day.outDir)).toEqual(fileNamesBefore);
    expect(await verifyFolder(day.outDir)).toMatchObject({ missingFileNames: [], changedFileNames: [] });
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
    const backupPath = join(day.dir, `${basename(day.outDir)}-Sicherung.feldspur`);
    day.store.backupTo(backupPath);
    day.store.addDiaryEntry({
      sessionId: day.sessionId,
      frames: [{ sourceId: findSource(day, "Tagebuch_S01.jpg").id, x: 0, y: 0.5, width: 1, height: 0.5 }],
      notedAtPlainDateTimeMs: Date.UTC(2026, 8, 14, 10, 15, 4),
      mode: "short",
      shortText: "Nach der Sicherung",
    });
    await exportDay(day, WITH_LIST);
    shiftAllModifiedTimes(day.outDir, HOUR_DURATION_MS);
    const transcriptOfLaterWork = readFileSync(join(day.outDir, TRANSCRIPT_NAME));
    // When: the backup is opened and exported into the same folder
    day.store.close();
    day = { ...day, store: ProjectStore.open(backupPath) };
    await exportDay(day, WITH_LIST);
    // Then: the files of the export it does not remember are replaced, none of them stopped it
    expect(readFileSync(join(day.outDir, TRANSCRIPT_NAME))).not.toEqual(transcriptOfLaterWork);
    expect(getRecord().isIncomplete).toBe(false);
    expect(await verifyFolder(day.outDir)).toMatchObject({ missingFileNames: [], changedFileNames: [] });
  });

  it("stops at a file someone changed, also if it has the size it had", async () => {
    // Given
    await exportDay(day, WITH_LIST);
    // When: a byte of the session transcript changes, and every file has another time
    const transcriptPath = join(day.outDir, TRANSCRIPT_NAME);
    const content = readFileSync(transcriptPath);
    writeFileSync(transcriptPath, Buffer.concat([content.subarray(0, -1), Buffer.from([content.at(-1)! ^ 1])]));
    shiftAllModifiedTimes(day.outDir, HOUR_DURATION_MS);
    const folderBefore = readFolder(day.outDir);
    const recordBefore = getRecord();
    // Then: nothing changes
    await expect(exportDay(day, WITH_LIST)).rejects.toMatchObject(getStopAt(TRANSCRIPT_NAME));
    expect(readFolder(day.outDir)).toEqual(folderBefore);
    expect(getRecord()).toEqual(recordBefore);
  });

  it("stops if the checksum list is missing, or does not name the file", async () => {
    // Given: an export with the list, one without; in both every file has another time
    const settingsWithoutViewer = { ...WITH_LIST, viewer: false };
    await exportDay(day, settingsWithoutViewer);
    const listPath = join(day.outDir, MANIFEST_NAME);
    const listText = readFileSync(listPath, "utf8");
    shiftAllModifiedTimes(day.outDir, HOUR_DURATION_MS);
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
    const folderBefore = readFolder(day.outDir);
    await expect(exportDay(day, settingsWithoutViewer)).rejects.toMatchObject(getStopAt(TRANSCRIPT_NAME));
    expect(readFolder(day.outDir)).toEqual(folderBefore);
  });

  it("stops at the checksum list itself if someone wrote something else into it", async () => {
    // Given
    await exportDay(day, WITH_LIST);
    const listPath = join(day.outDir, MANIFEST_NAME);
    // When
    writeFileSync(listPath, `${readFileSync(listPath, "utf8")}meine Anmerkung\n`);
    // Then
    await expect(exportDay(day, WITH_LIST)).rejects.toMatchObject(getStopAt(MANIFEST_NAME));
    expect(readFileSync(listPath, "utf8")).toContain("meine Anmerkung");
  });

  it("stops at a file that is saved after the list vouched for it, before anything changes", async () => {
    // Given: an export with LIESMICH, of which every file has another time
    await exportDay(day, WITH_LIST);
    shiftAllModifiedTimes(day.outDir, HOUR_DURATION_MS);
    const recordBefore = getRecord();
    // When: exported without it, and the person saves it while the stills are made
    let folderBefore: ReturnType<typeof readFolder> | null = null;
    const nextExport = exportDay(
      day,
      { ...WITH_LIST, readme: false },
      {
        onProgress: (step) => {
          if (step !== "stills" || folderBefore) return;
          writeFileSync(join(day.outDir, README_NAME), "meine Fassung");
          folderBefore = readFolder(day.outDir);
        },
      },
    );
    // Then
    await expect(nextExport).rejects.toMatchObject(getStopAt(README_NAME));
    expect(folderBefore).not.toBeNull();
    expect(readFolder(day.outDir)).toEqual(folderBefore);
    expect(getRecord()).toEqual(recordBefore);
  });

  it("does not stop the next export either if this one is cancelled before it has replaced them all", async () => {
    // Given: an export with video, of which every file has another time
    const settings = { ...WITH_LIST, video: true };
    await exportDay(day, settings);
    shiftAllModifiedTimes(day.outDir, HOUR_DURATION_MS);
    // When: the next one is cancelled while the video is rendered; the list is gone by then, the viewer not yet replaced
    const controller = new AbortController();
    const cancelledExport = exportDay(day, settings, {
      rewriteAll: true,
      signal: controller.signal,
      onProgress: (step) => step === "montageVideo" && controller.abort(),
    });
    await expect(cancelledExport).rejects.toMatchObject({ name: "AbortError" });
    expect(readdirSync(day.outDir)).not.toContain(MANIFEST_NAME);
    expect(getRecord().isIncomplete).toBe(true);
    // Then: the one after it goes through, and writes the video anew
    const actionsOfNextExport = getNextActions(day, settings);
    await exportDay(day, settings);
    expect(actionsOfNextExport.montageVideo).toBe("write");
    expect(getRecord().isIncomplete).toBe(false);
    expect(await verifyFolder(day.outDir)).toMatchObject({ missingFileNames: [], changedFileNames: [] });
  });

  it("can be cancelled while it reads the files, and has changed nothing then", async () => {
    // Given
    await exportDay(day, WITH_LIST);
    shiftAllModifiedTimes(day.outDir, HOUR_DURATION_MS);
    const folderBefore = readFolder(day.outDir);
    const recordBefore = getRecord();
    // When
    const controller = new AbortController();
    const cancelledExport = exportDay(day, WITH_LIST, {
      signal: controller.signal,
      onProgress: (step) => step === "checksumList" && controller.abort(),
    });
    // Then
    await expect(cancelledExport).rejects.toMatchObject({ name: "AbortError" });
    expect(readFolder(day.outDir)).toEqual(folderBefore);
    expect(getRecord()).toEqual(recordBefore);
  });

  it("still stops at a copy of the project file that was only opened: opening rewrites its first bytes", async () => {
    // Given: an export with originals and the list
    await exportDay(day, WITH_LIST);
    const projectCopyPath = join(day.outDir, PROJECT_COPY_NAME);
    // When: someone opens the copy and closes it again, without changing anything
    ProjectStore.open(projectCopyPath).close();
    shiftModifiedTime(projectCopyPath, 60_000);
    // Then: the list cannot vouch for it
    await expect(exportDay(day, WITH_LIST)).rejects.toMatchObject(getStopAt(PROJECT_COPY_NAME));
  });
});
