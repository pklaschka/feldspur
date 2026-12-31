/**
 * A very short field day with sound, video, photo and diary, in a project file on disk, for the tests of writing an
 * export (`export-keep.test.ts`, `export-folder.test.ts`). An export of it takes about a second.
 */
import { copyFileSync, mkdirSync, mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  ProjectExportDefaults,
  ProjectStore,
  type ExportSettings,
  type Id,
  type ReusableFileKeys,
} from "@feldspur/core";
import { exportSession } from "../../src/export/export.ts";
import type { ExportOptions, ExportResult } from "../../src/export/export-options.ts";
import { planExportFiles } from "../../src/export/export-plan.ts";
import { applyImport, scanPaths } from "../../src/import/import.ts";
import type { OverlayFrame, OverlayHeader } from "../../src/montage/montage-video.ts";
import { getSessionTranscriptOptions } from "../../src/session-transcript/session-transcript.ts";
import { makeDiaryPage, makePhoto, makeSyncAudio, makeSyncVideo, runFFmpeg, SMALL } from "../fixtures.ts";
import { type MontageFormat, toValidMontageFormat } from "../../src/montage/layout.shared.ts";
import { getExportFingerprint } from "../../src/export/last-export/export-state.ts";

export interface ExportDay {
  folder: string;
  /** Folder with the originals. */
  rawFolder: string;
  /** Folder the export goes to; created by the first one. */
  outFolder: string;
  projectPath: string;
  store: ProjectStore;
  sessionId: Id;
}

/** Common part of the file names of its export. */
export const BASE_NAME = "2026-09-14_Testmarkt";

/** Only the three small files and the smallest video; each test adds what it is about. */
export const DAY_SETTINGS: ExportSettings = {
  ...ProjectExportDefaults.parse({}),
  viewer: false,
  readme: false,
  changeLog: false,
  manifest: false,
  videoHeight: SMALL.height,
  videoFps: SMALL.fps,
};

let transparentPng: Buffer | null = null;

/** Exports as the app does: options from the settings, with the session's last export in the same folder. */
export async function exportDay(
  day: ExportDay,
  exportSettings: ExportSettings = DAY_SETTINGS,
  options: ExportOptions = {},
): Promise<ExportResult> {
  const { store, sessionId, outFolder } = day;
  const lastExport = findRecordOfOutFolder(day);
  const fingerprint = getExportFingerprint(store, sessionId, exportSettings);
  const saveRecord = (record: {
    files: string[];
    reusableFileKeys: ReusableFileKeys;
    fileStamps: Record<string, string>;
  }) =>
    store.saveExportRecord({
      sessionId,
      exportedAt: new Date().toISOString(),
      folder: outFolder,
      durationMs: 1000,
      exportSettings,
      fingerprint,
      isIncomplete: true,
      files: record.files,
      reusableFileKeys: record.reusableFileKeys,
      fileStamps: record.fileStamps,
    });
  const result = await exportSession(store, sessionId, outFolder, {
    video: exportSettings.video,
    viewer: exportSettings.viewer,
    resolve: exportSettings.resolve,
    readme: exportSettings.readme,
    manifest: exportSettings.manifest,
    roCrate: exportSettings.roCrate,
    originals: exportSettings.originals,
    changeLog: exportSettings.changeLog ? "Zeit;Was\r\n" : undefined,
    audioMixSetting: exportSettings.mixAudio ? "all" : "main",
    deviceTracks: exportSettings.deviceTracks,
    format: toValidMontageFormat({
      height: exportSettings.videoHeight,
      fps: exportSettings.videoFps,
      quality: exportSettings.videoQuality,
    }),
    overlay: drawNothing,
    ...getSessionTranscriptOptions(store, sessionId, exportSettings.realtime ? "realtime" : "episodes"),
    previousExport: lastExport ?? undefined,
    onFolderStateChange: saveRecord,
    ...options,
  });
  saveRecord(result);
  store.saveExportRecord({ ...findRecordOfOutFolder(day)!, isIncomplete: false });
  return result;
}

export async function createExportDay(): Promise<ExportDay> {
  const folder = mkdtempSync(join(tmpdir(), "feldspur-export-day-"));
  const rawFolder = join(folder, "roh");
  mkdirSync(rawFolder);
  makeSyncAudio(join(rawFolder, "ZOOM0001.m4a"), {
    seconds: 6,
    creationTime: "2026-09-14T08:15:00.000000Z",
    talk: [[0, 5]],
  });
  makeSyncVideo(join(rawFolder, "C0001.MP4"), {
    seconds: 3,
    creationTime: "2026-09-14T08:15:01.000000Z",
    talk: [[0, 2]],
  });
  makePhoto(join(rawFolder, "IMG_20260914_101503.jpg"), "0x8a4fbf");
  makeDiaryPage(join(rawFolder, "Tagebuch_S01.jpg"), 1);
  const projectPath = join(folder, "Projekt.feldspur");
  const store = ProjectStore.create(projectPath, { projectName: "Test" });
  const sessionId = store.addSession({ title: "Testmarkt", date: "2026-09-14" }).id;
  applyImport(store, sessionId, await scanPaths([rawFolder]));
  const day = { folder, rawFolder, outFolder: join(folder, "Ausgabe"), projectPath, store, sessionId };
  store.setReferenceDevice(findSource(day, "ZOOM0001.m4a").deviceId!);
  store.addDiaryEntry({
    sessionId,
    frames: [{ sourceId: findSource(day, "Tagebuch_S01.jpg").id, x: 0, y: 0, width: 1, height: 0.5 }],
    notedAtPlainDateTimeMs: Date.UTC(2026, 8, 14, 10, 15, 2),
    diaryEntryMode: "short",
    shortText: "Ankunft",
  });
  return day;
}

export function removeExportDay(day: ExportDay | undefined): void {
  day?.store.close();
  if (day) rmSync(day.folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
}

export function findSource({ store, sessionId }: ExportDay, fileName: string) {
  return store.listSources(sessionId).find((source) => source.fileName === fileName)!;
}

/** The same day with a copy of the project file, so that a test can change it without the others noticing. */
export function branchExportDay(day: ExportDay, name: string): ExportDay {
  const projectPath = join(day.folder, `${name}.feldspur`);
  day.store.backupTo(projectPath);
  return { ...day, projectPath, store: ProjectStore.open(projectPath) };
}

/** Another export folder with the same day, as if copied with everything in it. */
export function copyFolder(fromFolder: string, toFolder: string): void {
  mkdirSync(toFolder, { recursive: true });
  for (const fileName of readdirSync(fromFolder)) copyFileSync(join(fromFolder, fileName), join(toFolder, fileName));
}

/** Overlays without content; what they show is not what these tests are about. */
export async function drawNothing(
  _header: OverlayHeader,
  frames: OverlayFrame[],
  format: MontageFormat,
): Promise<Buffer[]> {
  transparentPng ??= runFFmpeg(
    "-f",
    "lavfi",
    "-i",
    `color=c=black@0:size=${(format.height * 16) / 9}x${format.height},format=rgba`,
    "-frames:v",
    "1",
    "-f",
    "image2pipe",
    "-c:v",
    "png",
    "-",
  );
  return frames.map(() => transparentPng!);
}

/** What the room “Ausgabe” announces for the next export, by kind. */
export function getNextActions(day: ExportDay, exportSettings: ExportSettings = DAY_SETTINGS) {
  const { store, sessionId, outFolder } = day;
  const plannedFiles = planExportFiles(store, sessionId, {
    exportSettings,
    lastExport: findRecordOfOutFolder(day),
    sessionExportFolder: outFolder,
  });
  return Object.fromEntries(plannedFiles.map(({ exportFileKind, nextAction }) => [exportFileKind, nextAction]));
}

/** The session's export into the folder of the day, as the app looks it up: every folder has its own record. */
function findRecordOfOutFolder({ store, sessionId, outFolder }: ExportDay) {
  return store.listExportRecords(sessionId).find(({ folder }) => folder === outFolder) ?? null;
}
