/**
 * Export: session transcript (.docx), document variables (.xlsx), companion log (.csv) and montage video into one
 * folder.
 *
 * Context: last step of the app. The UI triggers the export via IPC; `apps/desktop/src/main/export/runs/session-export.ts` chooses
 * folder and settings and calls `exportSession`. This file runs an export from start to end; its parts:
 *
 * - `export-options.ts`: what is asked for and what comes back
 * - `export-plan.ts`, `export-folder-plan.ts`, `export-names.ts`: which files, under which names, in which order
 * - `export-keep.ts`: which of them can be kept from the last export
 * - `export-ownership.ts`: which files in the folder are Feldspur's own, and may be replaced
 * - `export-check.ts`, `export-space.ts`, `export-protection.ts`: what must hold before anything is written
 * - `export-clear.ts`: taking out what no longer belongs to the export
 * - `export-folder.ts`, `export-folder-inventory.ts`, `export-write.ts`: creating each file complete, the state of the
 *   folder, and the guard of what the person changed in it
 * - `export-work-folder.ts`: the folder for intermediate files
 * - `export-job.ts`, `export-writers.ts`, `export-checksums.ts`: what an export works with, one function per kind of
 *   file, and what the checksum list says; `companion-log.ts`, `document-variables.ts` and `export-stills.ts` make some
 *   of the content
 *
 * What the UI has to draw (overlays, PDF pages) comes in as a callback (`overlay`, `renderImage`).
 */
import { existsSync } from "node:fs";
import { basename, dirname } from "node:path";
import { formatDuration, type Id, type ProjectStore } from "@feldspur/core";
import { getSessionAppliedVolumes } from "../analysis/analyze.ts";
import { prepareFolder } from "./export-check.ts";
import { getKnownChecksums, noteKeptChecksum } from "./export-checksums.ts";
import { clearFolder, getFileNamesToClear } from "./folder/export-clear.ts";
import { EXPORT_ERRORS } from "./export-errors.ts";
import type { ExportFileKind } from "./export-files.ts";
import {
  getFileNamesToWrite,
  getSpaceNeeds,
  getExportFileKindsToKeep,
  planFolder,
  type FolderPlan,
} from "./folder/export-folder-plan.ts";
import { ExportFolder } from "./folder/export-folder.ts";
import type { ExportJob } from "./export-job.ts";
import { getBaseName } from "./export-names.ts";
import { getFileChoiceSettings, type ExportOptions, type ExportResult } from "./export-options.ts";
import { createProtectionCheck, type ProtectionCheck } from "./folder/export-protection.ts";
import { getChosenExportFileKinds } from "./export-settings.ts";
import { renderExportStills } from "./export-stills.ts";
import { createWorkFolder, removeWorkFolder } from "./folder/export-work-folder.ts";
import { EXPORT_FILE_WRITERS } from "./export-writers.ts";
import { DEFAULT_FORMAT } from "../montage/layout.ts";
import { log, logSince } from "../log.ts";
import { createSessionTranscript, type SessionTranscript } from "../documents/session-transcript.ts";
import { toFriendlyWriteErrorIn } from "./write-check.ts";

/** What is known before an export looks at its folder. */
type ExportJobBasis = Pick<ExportJob, "exportOptions" | "sessionTranscript" | "appliedVolumes" | "workFolder">;

/**
 * Export a session (`FieldSession`) to `outFolder`. Up to and including the stills nothing in the folder changes:
 * session transcript, volume levels, the plan which files are written and which are kept, all checks. Then what does
 * not belong to this export is taken out, and the files follow one after the other (`FILE_NAME_BY_EXPORT_FILE_KIND`),
 * LIESMICH, metadata and checksum list last. An export that ends early leaves the files already finished, whole. A file
 * of the last export that someone changed since is never replaced or taken out: the export stops at it
 * (`media/export.changedFileInFolder`), before the first change if it shows by then.
 *
 * Intermediate files live in a folder of their own in the temp directory, which disappears again at the end.
 */
export async function exportSession(
  store: ProjectStore,
  sessionId: Id,
  outFolder: string,
  exportOptions: ExportOptions = {},
): Promise<ExportResult> {
  const { abortSignal } = exportOptions;
  abortSignal?.throwIfAborted();
  const started = performance.now();
  const sessionTranscript =
    exportOptions.sessionTranscript ??
    createSessionTranscript(store, sessionId, {
      montageMode: exportOptions.montageMode,
      episodes: exportOptions.episodes,
    });
  if (sessionTranscript.plan.durationMs <= 0)
    throw sessionTranscript.context.length ? EXPORT_ERRORS.onlyContext() : EXPORT_ERRORS.nothingTimed();
  if (sessionTranscript.header.isDateUnknown) throw EXPORT_ERRORS.dateMissing();
  logStart(getBaseName(store, sessionTranscript), sessionTranscript, outFolder, exportOptions);
  // Levels are only measured for the montage video (decodes whole files); without video what has already been measured
  // applies. The app already measures before (`apps/desktop/src/main/export/export-preparation.ts`); only what was not
  // readable then remains here, and the step is reported a second time.
  const appliedVolumes = await getSessionAppliedVolumes(store, sessionId, {
    measureMissing: exportOptions.video !== false,
    abortSignal,
    onProgress: (done, total) => exportOptions.onProgress?.("volumeLevelMeasurement", done, total),
  });
  const workFolder = await createWorkFolder();
  let isWriting = false;
  try {
    const { exportJob, folderPlan, isProtected } = await prepareExportJob(store, outFolder, {
      exportOptions,
      sessionTranscript,
      appliedVolumes,
      workFolder,
    });
    // From here on the folder belongs to this export, also if it ends early.
    isWriting = true;
    await writeFolder(exportJob, folderPlan, isProtected);
    exportOptions.onProgress?.("finished", 1, 1);
    const files = exportJob.folder.getFinishedFileNames();
    log("export", `done after ${logSince(started)}: ${files.join(", ")}`);
    return {
      folder: outFolder,
      files,
      durationMs: sessionTranscript.plan.durationMs,
      montageId: sessionTranscript.header.montageId,
      reusableFileKeys: exportJob.keepableFiles.reusableFileKeys,
      fileStamps: getStampsOf(files, exportJob.folder),
      montageRenderDurationMs: exportJob.montageResult?.renderDurationMs ?? null,
    };
  } catch (exportError) {
    log(
      "export",
      `cancelled after ${logSince(started)}: ${exportError instanceof Error ? exportError.message : String(exportError)}`,
    );
    throw toFriendlyWriteErrorIn(
      isWriting && !abortSignal?.aborted ? getErrorWhileWriting(exportError, outFolder) : exportError,
      outFolder,
    );
  } finally {
    await removeWorkFolder(workFolder);
  }
}

/** Writes all files into the prepared folder, one kind of file after the other. */
async function writeFolder(exportJob: ExportJob, folderPlan: FolderPlan, isProtected: ProtectionCheck): Promise<void> {
  const { exportOptions, folder, outFolder } = exportJob;
  const fileNamesToClear = getFileNamesToClear(outFolder, folderPlan, folder, isProtected);
  // Once more (`prepareFolder`): someone may have saved one while the stills were made. Nothing is changed yet.
  for (const fileName of fileNamesToClear) folder.requireUnchanged(fileName);
  exportOptions.onWriting?.();
  folder.reportFolderState();
  await clearFolder(outFolder, fileNamesToClear, folderPlan, folder);
  folder.reportFolderState();
  // Once more, because someone may have opened and saved one of the files while the stills were made.
  const exportFileKindsToKeep: ExportFileKind[] = getExportFileKindsToKeep(folderPlan, outFolder);
  for (const exportFileKind of exportFileKindsToKeep) {
    log(
      "export",
      `kept in the folder: ${folderPlan.exportNames.fileNamesByExportFileKind.get(exportFileKind)?.join(", ")}`,
    );
    folder.finish(exportFileKind, "kept");
    await noteKeptChecksum(exportJob, exportFileKind);
  }
  folder.reportFiles();
  const exportFileKindsToWrite = [...folderPlan.exportNames.fileNamesByExportFileKind.keys()].filter(
    (exportFileKind) => !exportFileKindsToKeep.includes(exportFileKind),
  );
  try {
    for (const exportFileKind of exportFileKindsToWrite) {
      exportOptions.abortSignal?.throwIfAborted();
      await EXPORT_FILE_WRITERS[exportFileKind](exportJob);
    }
  } catch (error) {
    folder.endEarly(exportOptions.abortSignal?.aborted === true);
    throw error;
  }
}

/** One line in the work log on what this export is asked to do. */
function logStart(
  baseName: string,
  sessionTranscript: SessionTranscript,
  outFolder: string,
  options: ExportOptions,
): void {
  const chosenExportFileKinds = getChosenExportFileKinds(getFileChoiceSettings(options));
  const format = (exportFileKind: ExportFileKind) => (chosenExportFileKinds.has(exportFileKind) ? "yes" : "no");
  log(
    "export",
    `starts ${baseName} to ${outFolder} (montage video ${format("montageVideo")}, viewer ${format("viewer")}, originals ${format("originals")}, LIESMICH ${format("readme")}, metadata ${format("roCrate")}, change log ${format("changeLog")}, checksums ${format("checksumList")}, edit list ${format("editList")}, ${sessionTranscript.entries.length} entries, ${formatDuration(sessionTranscript.plan.durationMs)})`,
  );
}

/**
 * What an error while writing means. If the folder itself is gone, that is what counts, not what the step at work then
 * stumbled over (ffmpeg only says that it cannot open a file).
 */
function getErrorWhileWriting(exportError: unknown, outFolder: string): unknown {
  if (existsSync(outFolder)) return exportError;
  const exportFolder = dirname(outFolder);
  return existsSync(exportFolder)
    ? EXPORT_ERRORS.sessionExportFolderGone({ folderName: basename(outFolder) }, { cause: exportError })
    : EXPORT_ERRORS.exportFolderMissing({ folder: exportFolder }, { cause: exportError });
}

/**
 * Everything that comes before the first file: the plan which files are written and which are kept, all checks, the
 * folder itself, the stills. If something fails on the way, folders created for this export disappear again.
 */
async function prepareExportJob(
  store: ProjectStore,
  outFolder: string,
  exportJobBasis: ExportJobBasis,
): Promise<{ exportJob: ExportJob; folderPlan: FolderPlan; isProtected: ProtectionCheck }> {
  const { exportOptions, sessionTranscript, appliedVolumes, workFolder } = exportJobBasis;
  const { abortSignal } = exportOptions;
  // Read before the first wait: what changes while the export runs belongs to the next one.
  const persons = store.listPersons();
  const analyses = store.listAudioAnalyses(sessionTranscript.timelineInput.session.id);
  const folderPlan = planFolder(store, sessionTranscript, outFolder, exportOptions, appliedVolumes);
  const { exportNames, keepableFiles, reusableState } = folderPlan;
  const isProtected = createProtectionCheck(store);
  const fileNamesToWrite = getFileNamesToWrite(folderPlan, outFolder);
  const { removeCreatedFolders, vouchedFileStamps } = await prepareFolder({
    outFolder,
    fileNamesToWrite,
    fileNamesToRemove: folderPlan.leftoverFileNames,
    ownFileNames: folderPlan.ownFileNames,
    fileStampsAtLastExport: exportOptions.previousExport?.fileStamps ?? {},
    copies: exportNames.copies,
    projectFile: { copyName: exportNames.projectFileName, openPath: store.path },
    spaceNeeds: await getSpaceNeeds(sessionTranscript, outFolder, folderPlan, fileNamesToWrite, exportOptions),
    isProtected,
    abortSignal,
    onStampCheckProgress: (doneCount, totalCount) => exportOptions.onProgress?.("checksumList", doneCount, totalCount),
  });
  log("export", `target folder writable; working folder ${workFolder}`);
  try {
    const stills = await renderExportStills(sessionTranscript, {
      workFolder,
      renderImage: exportOptions.renderImage,
      abortSignal,
      onProgress: (done, total) => exportOptions.onProgress?.("stills", done, total),
    });
    abortSignal?.throwIfAborted();
    const folder = new ExportFolder({
      folder: outFolder,
      exportNames,
      reusableFileKeys: keepableFiles.reusableFileKeys,
      ownFileNames: folderPlan.ownFileNames,
      lastExportState: exportOptions.previousExport,
      vouchedFileStamps,
      onFiles: exportOptions.onFiles,
      onFolderStateChange: exportOptions.onFolderStateChange,
      abortSignal,
    });
    const exportJob: ExportJob = {
      ...exportJobBasis,
      store,
      outFolder,
      format: exportOptions.format ?? DEFAULT_FORMAT,
      persons,
      analyses,
      exportNames,
      keepableFiles,
      reusableState,
      knownChecksums: await getKnownChecksums(outFolder, exportNames, reusableState),
      stills,
      folder,
      montageResult: null,
      copyResult: { files: [], kept: [], missing: [] },
      checksumByFileName: new Map(),
    };
    return { exportJob, folderPlan, isProtected };
  } catch (error) {
    await removeCreatedFolders();
    throw error;
  }
}

/** The stamps of the files of this export; without those of protected files (an original in the folder). */
function getStampsOf(fileNames: readonly string[], folder: ExportFolder): Record<string, string> {
  const { fileStamps } = folder.getFolderState();
  return Object.fromEntries(
    fileNames.flatMap((fileName) => (fileStamps[fileName] ? [[fileName, fileStamps[fileName]]] : [])),
  );
}
