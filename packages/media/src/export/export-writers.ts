/**
 * Writes the files of an export, one function per kind of file (`EXPORT_FILE_WRITERS`). Each creates its file completely in the
 * export folder (`export-folder.ts`); in which order is told by `EXPORT_FILE_KINDS_IN_WRITING_ORDER`.
 *
 * Context: called by `exportSession` (`export.ts`) with what the export works with (`ExportJob` in `export-job.ts`). The
 * content of each file comes from its own module, the checksums from `export-checksums.ts`.
 */
import { rm, stat, writeFile } from "node:fs/promises";
import { getNowIso } from "@feldspur/core/time";
import { unpackEnvelope } from "../analysis/audio.ts";
import { getExportDescription, README_NAME, type ExportDescription } from "../dataset/dataset.ts";
import { createSessionTranscriptDocx } from "../documents/docx.ts";
import { getChecksumListText, noteWrittenChecksum } from "./export-checksums.ts";
import type { ExportFileKind } from "./export-files.ts";
import { getSessionProperty } from "./export-identity.ts";
import type { ExportJob } from "./export-job.ts";
import { isFileUntouched } from "./export-keep.ts";
import { FILE_NAME_BY_EXPORT_FILE_KIND } from "./export-names.ts";
import { writeViaPartFile } from "./export-write.ts";
import { createMontageFcpxml } from "../montage/fcpxml.ts";
import { log } from "../log.ts";
import { planShots } from "../montage/montage-shots.ts";
import { planMontageAudioTracks, renderMontage } from "../montage/montage-video.ts";
import { copyOriginals } from "./originals-copy.ts";
import { formatReadmeHtml } from "../documents/readme.ts";
import { createRoCrateJson } from "../dataset/ro-crate.ts";
import { formatSessionTranscriptHtml } from "../viewer/html.ts";
import { createXlsx } from "../documents/xlsx.ts";

/** How each kind of file of an export is written. */
export const EXPORT_FILE_WRITERS = {
  sessionTranscript: writeSessionTranscript,
  documentVariables: writeDocumentVariables,
  companionLog: writeCompanionLog,
  montageVideo: writeMontageVideo,
  viewer: writeViewer,
  editList: writeEditList,
  originals: writeOriginals,
  changeLog: writeChangeLog,
  readme: writeReadme,
  roCrate: writeRoCrate,
  checksumList: writeChecksumList,
} as const satisfies Record<ExportFileKind, (exportJob: ExportJob) => Promise<void>>;

async function writeSessionTranscript(exportJob: ExportJob): Promise<void> {
  exportJob.exportOptions.onProgress?.("sessionTranscript", 0, 1);
  const docx = await createSessionTranscriptDocx(exportJob.sessionTranscript, {
    isMontageVideoIncluded: exportJob.exportOptions.video !== false,
    mediaFileName: getMontageVideoName(exportJob),
    ...exportJob.stills,
  });
  await writeData(exportJob, "sessionTranscript", "session transcript", docx);
}

/** Writes text or bytes as the file of this kind of export file. */
async function writeData(
  exportJob: ExportJob,
  exportFileKind: ExportFileKind,
  what: string,
  data: string | Uint8Array,
): Promise<void> {
  await exportJob.folder.writeFile(exportFileKind, what, (partPath) => writeFile(partPath, data));
  noteWrittenChecksum(exportJob, exportFileKind, data);
}

function getMontageVideoName({ exportNames }: ExportJob) {
  return FILE_NAME_BY_EXPORT_FILE_KIND.montageVideo(exportNames.base);
}

function writeDocumentVariables(exportJob: ExportJob): Promise<void> {
  const xlsx = createXlsx(exportJob.keepableFiles.documentVariables, "Dokumentvariablen", [
    getSessionProperty(exportJob.sessionTranscript.timelineInput.session.id),
  ]);
  return writeData(exportJob, "documentVariables", "document variables", xlsx);
}

function writeCompanionLog(exportJob: ExportJob) {
  return writeData(exportJob, "companionLog", "companion log", exportJob.keepableFiles.companionLog);
}

function writeMontageVideo(exportJob: ExportJob): Promise<void> {
  const { exportOptions, sessionTranscript, folder } = exportJob;
  return folder.writeFile("montageVideo", "montage video", async (partPath) => {
    exportJob.montageResult = await renderMontage(sessionTranscript, partPath, {
      workFolder: exportJob.workFolder,
      overlay: exportOptions.overlay,
      cacheFolder: exportOptions.cacheFolder,
      audioMixSetting: exportOptions.audioMixSetting,
      deviceTracks: exportOptions.deviceTracks,
      format: exportJob.format,
      appliedVolumes: exportJob.appliedVolumes,
      abortSignal: exportOptions.abortSignal,
      onProgress: (done, total) => exportOptions.onProgress?.("montageVideo", done, total),
      onPosition: exportOptions.onMontagePosition,
    });
  });
}

async function writeViewer(exportJob: ExportJob): Promise<void> {
  const { exportOptions, sessionTranscript, format, analyses } = exportJob;
  exportOptions.onProgress?.("viewer", 0, 1);
  exportJob.folder.start("viewer");
  // A kept video has the tracks it would get now.
  const audioTracks =
    exportJob.montageResult?.audioTracks ??
    (await planMontageAudioTracks(sessionTranscript, {
      audioMixSetting: exportOptions.audioMixSetting,
      deviceTracks: exportOptions.deviceTracks,
      format,
      abortSignal: exportOptions.abortSignal,
    }));
  const html = formatSessionTranscriptHtml(sessionTranscript, {
    mediaFileName: getMontageVideoName(exportJob),
    ...exportJob.stills,
    audioTracks,
    fps: format.fps,
    // Waveform of the device tracks from the audio analysis; without analysis the recording stays a plain bar.
    envelopes: new Map(
      analyses.map((analysis) => [analysis.sourceId, unpackEnvelope(analysis.envelope, analysis.envelopeRate)]),
    ),
  });
  await writeData(exportJob, "viewer", "viewer", html);
}

function writeEditList(exportJob: ExportJob): Promise<void> {
  const { exportOptions, sessionTranscript, format, exportNames } = exportJob;
  const xml = createMontageFcpxml(sessionTranscript, planShots(sessionTranscript, format.fps), {
    projectName: exportNames.base,
    audioMixSetting: exportOptions.audioMixSetting,
    format,
  });
  return writeData(exportJob, "editList", "edit list", xml);
}

/** The copies of the originals, and next to them a self-consistent copy of the project file, also while it is open. */
async function writeOriginals(exportJob: ExportJob): Promise<void> {
  const { exportOptions, folder, store, reusableState, knownChecksums } = exportJob;
  const { copies, projectFileName } = exportJob.exportNames;
  folder.start("originals");
  const copyResult = await copyOriginals(exportJob.outFolder, copies, {
    previousFiles: folder.getFolderState().files,
    copyAllAnew: reusableState === undefined,
    // Someone may have changed the copy while the montage video was rendered: then it is read.
    getKnownChecksum: (path) =>
      reusableState && isFileUntouched(exportJob.outFolder, path, reusableState) ? knownChecksums.get(path) : undefined,
    abortSignal: exportOptions.abortSignal,
    onProgress: (done, total) => exportOptions.onProgress?.("originalsCopy", done, total),
    onCopyComplete: (path) => folder.claim(path),
    onCopyInFolder: (path) => folder.addCopy(path),
  });
  exportJob.copyResult = copyResult;
  if (projectFileName) {
    const path = folder.getPath(projectFileName);
    await writeViaPartFile(path, async (partPath) => store.backupTo(partPath), {
      abortSignal: exportOptions.abortSignal,
      beforeReplacing: async () => {
        folder.claim(projectFileName);
        // Someone may have opened the earlier copy: SQLite would take the journals it left for part of the new one.
        for (const suffix of ["-wal", "-shm", "-journal"]) await rm(path + suffix, { force: true });
        // Once more: removing them took a moment in which the person may have saved the copy.
        folder.claim(projectFileName);
      },
    });
    // Written anew every time, also when all copies stay: its stamp must not be the one of the copy it replaced.
    folder.addCopy(projectFileName);
    log("export", `project file copied: ${projectFileName}`);
  }
  // “Unverändert übernommen” (kept unchanged) only if copies really lie there and none was newly copied.
  const areAllKept = copyResult.files.length > 0 && copyResult.kept.length === copyResult.files.length;
  folder.finish("originals", areAllKept ? "kept" : "done", [
    ...copyResult.files,
    ...(projectFileName ? [projectFileName] : []),
  ]);
}

async function writeChangeLog(exportJob: ExportJob): Promise<void> {
  await writeData(exportJob, "changeLog", "change log", exportJob.exportOptions.changeLog ?? "");
}

function writeReadme(exportJob: ExportJob): Promise<void> {
  const { exportOptions, exportNames, folder, copyResult } = exportJob;
  const html = formatReadmeHtml(exportJob.sessionTranscript, {
    files: [
      ...folder.getFinishedFileNames(),
      README_NAME,
      ...(exportNames.fileNamesByExportFileKind.get("roCrate") ?? []),
      ...(exportNames.fileNamesByExportFileKind.get("checksumList") ?? []),
    ],
    video: exportOptions.video !== false,
    format: exportJob.format,
    software: exportOptions.software,
    description: getExportDescriptionForJob(exportJob),
    missingOriginals: copyResult.missing.map((source) => source.label),
  });
  return writeData(exportJob, "readme", "LIESMICH (readme)", html);
}

/**
 * LIESMICH and metadata describe the same export from one data object (issue #206). Both come after all content, so
 * they name every file of the export, including themselves and the checksum list.
 */
function getExportDescriptionForJob(exportJob: ExportJob): ExportDescription {
  const { exportOptions, exportNames, copyResult, folder } = exportJob;
  const { copies, fileNamesByExportFileKind } = exportNames;
  return getExportDescription(exportJob.sessionTranscript, {
    copies: new Map(
      copies.filter((copy) => copyResult.files.includes(copy.path)).map((copy) => [copy.source.id, copy.path] as const),
    ),
    dataset: exportOptions.dataset,
    persons: exportJob.persons,
    presentPersons: exportOptions.presentPersons,
    files: [
      ...folder.getFinishedFileNames().filter((fileName) => fileName !== README_NAME),
      ...(fileNamesByExportFileKind.get("readme") ?? []),
      ...(fileNamesByExportFileKind.get("checksumList") ?? []),
    ],
    format: exportJob.format,
  });
}

async function writeRoCrate(exportJob: ExportJob): Promise<void> {
  const { exportOptions, folder } = exportJob;
  // Sizes of the files already written; the checksum list is only created afterwards and appears without a size.
  const sizes = new Map<string, number>();
  for (const fileName of folder.getFinishedFileNames())
    sizes.set(fileName, (await stat(folder.getPath(fileName))).size);
  const json = createRoCrateJson(getExportDescriptionForJob(exportJob), {
    exportedAt: exportOptions.exportedAt ?? getNowIso(),
    sizes,
    software: exportOptions.softwareRef,
  });
  await writeData(exportJob, "roCrate", "metadata", json);
}

/** At the very end: the checksums of all other files (`getChecksumListText`). */
async function writeChecksumList(exportJob: ExportJob): Promise<void> {
  exportJob.folder.start("checksumList");
  await writeData(exportJob, "checksumList", "checksum list", await getChecksumListText(exportJob));
}
