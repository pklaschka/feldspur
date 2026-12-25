/**
 * Export: session transcript (.docx), document variables (.xlsx), companion log (.csv) and montage video into one
 * folder.
 *
 * Context: last step of the app. The UI triggers the export via IPC; `apps/desktop/src/main/export.ts` chooses folder
 * and settings and calls `exportSession`. This file runs an export from start to end; its parts:
 *
 * - `export-options.ts`: what is asked for and what comes back
 * - `export-plan.ts`, `export-folder-plan.ts`, `export-names.ts`: which files, under which names, in which order
 * - `export-keep.ts`: which of them can be kept from the last export
 * - `export-ownership.ts`: which files in the folder are Feldspur's own, and may be replaced
 * - `export-check.ts`, `export-space.ts`, `export-protection.ts`: what must hold before anything is written
 * - `export-folder.ts`, `export-write.ts`: creating each file complete, and the state of the folder
 * - `export-work-dir.ts`: the folder for intermediate files
 * - `export-writers.ts`: one function per kind of file; `companion-log.ts`, `document-variables.ts` and
 *   `export-stills.ts` make some of the content
 *
 * What the UI has to draw (overlays, PDF pages) comes in as a callback (`overlay`, `renderImage`).
 */
import { existsSync } from "node:fs";
import { rm } from "node:fs/promises";
import { basename, dirname, join } from "node:path";
import { formatDuration, type Id, type ProjectStore } from "@feldspur/core";
import { getSessionAppliedVolumes } from "./analyze.ts";
import { prepareFolder } from "./export-check.ts";
import { EXPORT_ERRORS } from "./export-errors.ts";
import type { ExportFileKind } from "./export-files.ts";
import {
  getFileNamesToWrite,
  getSpaceNeeds,
  getKindsToKeep,
  planFolder,
  type FolderPlan,
} from "./export-folder-plan.ts";
import { ExportFolder } from "./export-folder.ts";
import { getBaseName } from "./export-names.ts";
import { getFileChoiceSettings, type ExportOptions, type ExportResult } from "./export-options.ts";
import { createProtectionCheck, type ProtectionCheck } from "./export-protection.ts";
import { getChosenKinds } from "./export-settings.ts";
import { renderExportStills } from "./export-stills.ts";
import { createWorkDir, removeWorkDir } from "./export-work-dir.ts";
import { EXPORT_FILE_WRITERS, getKnownChecksums, noteKeptChecksum, type ExportJob } from "./export-writers.ts";
import { getOutPath, removeLeftPartFiles } from "./export-write.ts";
import { DEFAULT_FORMAT } from "./layout.ts";
import { log, logSince } from "./log.ts";
import { ORIGINALS_DIR, pruneOriginalsDir } from "./originals-copy.ts";
import { createSessionTranscript, type SessionTranscript } from "./session-transcript.ts";
import { toFriendlyWriteErrorIn } from "./write-check.ts";

/**
 * The files `clearFolder` takes out: what does not belong to this export, and checksum list, LIESMICH and metadata also
 * if they are written again, because until then they would describe a folder of two exports. Never a file of the
 * person's, an original or the open project file (see `export-protection.ts`).
 */
function getFileNamesToClear(
  outDir: string,
  { exportNames, leftoverFileNames }: FolderPlan,
  folder: ExportFolder,
  isProtected: ProtectionCheck,
): string[] {
  const describingFileNames = (["checksumList", "readme", "roCrate"] as const).flatMap(
    (kind) => exportNames.fileNamesByKind.get(kind) ?? [],
  );
  return [...describingFileNames, ...leftoverFileNames].filter((fileName) => {
    if (folder.isForeign(fileName)) return false;
    if (!isProtected(getOutPath(outDir, fileName))) return true;
    log("export", `stays because it is an original or the open project file: ${fileName}`);
    return false;
  });
}

/** Takes out of the folder what does not belong to this export, and what an unfinished one left. */
async function clearFolder(
  outDir: string,
  fileNamesToClear: readonly string[],
  { leftoverFileNames }: FolderPlan,
  folder: ExportFolder,
): Promise<void> {
  const hadOriginals = leftoverFileNames.some((fileName) => fileName.startsWith(`${ORIGINALS_DIR}/`));
  for (const fileName of fileNamesToClear) {
    folder.requireUnchanged(fileName);
    await rm(getOutPath(outDir, fileName), { force: true, maxRetries: 3, retryDelay: 100 });
    folder.forget(fileName);
  }
  log("export", `cleared away what is not included this time: ${leftoverFileNames.join(", ") || "nothing"}`);
  await removeLeftPartFiles(outDir);
  await removeLeftPartFiles(join(outDir, ORIGINALS_DIR), { recursive: true });
  if (hadOriginals) await pruneOriginalsDir(outDir);
}

/** Writes all files into the prepared folder, one kind after the other. */
async function writeFolder(exportJob: ExportJob, folderPlan: FolderPlan, isProtected: ProtectionCheck): Promise<void> {
  const { options, folder, outDir } = exportJob;
  const fileNamesToClear = getFileNamesToClear(outDir, folderPlan, folder, isProtected);
  // Once more (`prepareFolder`): someone may have saved one while the stills were made. Nothing is changed yet.
  for (const fileName of fileNamesToClear) folder.requireUnchanged(fileName);
  options.onWriting?.();
  folder.reportFolderState();
  await clearFolder(outDir, fileNamesToClear, folderPlan, folder);
  folder.reportFolderState();
  // Once more, because someone may have opened and saved one of the files while the stills were made.
  const kindsToKeep: ExportFileKind[] = getKindsToKeep(folderPlan, outDir);
  for (const kind of kindsToKeep) {
    log("export", `kept in the folder: ${folderPlan.exportNames.fileNamesByKind.get(kind)?.join(", ")}`);
    folder.finish(kind, "kept");
    await noteKeptChecksum(exportJob, kind);
  }
  folder.reportFiles();
  const kindsToWrite = [...folderPlan.exportNames.fileNamesByKind.keys()].filter((kind) => !kindsToKeep.includes(kind));
  try {
    for (const kind of kindsToWrite) {
      options.signal?.throwIfAborted();
      await EXPORT_FILE_WRITERS[kind](exportJob);
    }
  } catch (error) {
    folder.endEarly(options.signal?.aborted === true);
    throw error;
  }
}

/** One line in the work log on what this export is asked to do. */
function logStart(
  baseName: string,
  sessionTranscript: SessionTranscript,
  outDir: string,
  options: ExportOptions,
): void {
  const chosenKinds = getChosenKinds(getFileChoiceSettings(options));
  const format = (kind: ExportFileKind) => (chosenKinds.has(kind) ? "yes" : "no");
  log(
    "export",
    `starts ${baseName} to ${outDir} (montage video ${format("montageVideo")}, viewer ${format("viewer")}, originals ${format("originals")}, LIESMICH ${format("readme")}, metadata ${format("roCrate")}, change log ${format("changeLog")}, checksums ${format("checksumList")}, edit list ${format("editList")}, ${sessionTranscript.entries.length} entries, ${formatDuration(sessionTranscript.plan.durationMs)})`,
  );
}

/**
 * What an error while writing means. If the folder itself is gone, that is what counts, not what the step at work then
 * stumbled over (ffmpeg only says that it cannot open a file).
 */
function getErrorWhileWriting(exportError: unknown, outDir: string): unknown {
  if (existsSync(outDir)) return exportError;
  const exportDir = dirname(outDir);
  return existsSync(exportDir)
    ? EXPORT_ERRORS.sessionExportDirGone({ folderName: basename(outDir) }, { cause: exportError })
    : EXPORT_ERRORS.exportDirMissing({ dir: exportDir }, { cause: exportError });
}

/** What is known before an export looks at its folder. */
type ExportJobBasis = Pick<ExportJob, "options" | "sessionTranscript" | "appliedVolumes" | "workDir">;

/**
 * Everything that comes before the first file: the plan which files are written and which are kept, all checks, the
 * folder itself, the stills. If something fails on the way, folders created for this export disappear again.
 */
async function prepareExportJob(
  store: ProjectStore,
  outDir: string,
  exportJobBasis: ExportJobBasis,
): Promise<{ exportJob: ExportJob; folderPlan: FolderPlan; isProtected: ProtectionCheck }> {
  const { options, sessionTranscript, appliedVolumes, workDir } = exportJobBasis;
  const { signal } = options;
  // Read before the first wait: what changes while the export runs belongs to the next one.
  const persons = store.listPersons();
  const analyses = store.listAudioAnalyses(sessionTranscript.input.session.id);
  const folderPlan = planFolder(store, sessionTranscript, outDir, options, appliedVolumes);
  const { exportNames, keepableFiles, reusableState } = folderPlan;
  const isProtected = createProtectionCheck(store);
  const fileNamesToWrite = getFileNamesToWrite(folderPlan, outDir);
  const { removeCreatedDirs, vouchedFileStamps } = await prepareFolder({
    outDir,
    fileNamesToWrite,
    fileNamesToRemove: folderPlan.leftoverFileNames,
    ownFileNames: folderPlan.ownFileNames,
    fileStampsAtLastExport: options.previousExport?.fileStamps ?? {},
    copies: exportNames.copies,
    projectFile: { copyName: exportNames.projectFileName, openPath: store.path },
    spaceNeeds: await getSpaceNeeds(sessionTranscript, outDir, folderPlan, fileNamesToWrite, options),
    isProtected,
    signal,
    onStampCheckProgress: (doneCount, totalCount) => options.onProgress?.("checksumList", doneCount, totalCount),
  });
  log("export", `target folder writable; working folder ${workDir}`);
  try {
    const stills = await renderExportStills(sessionTranscript, {
      workDir,
      renderImage: options.renderImage,
      signal,
      onProgress: (done, total) => options.onProgress?.("stills", done, total),
    });
    signal?.throwIfAborted();
    const folder = new ExportFolder({
      dir: outDir,
      exportNames,
      reusableFileKeys: keepableFiles.reusableFileKeys,
      ownFileNames: folderPlan.ownFileNames,
      lastExportState: options.previousExport,
      vouchedFileStamps,
      onFiles: options.onFiles,
      onFolderStateChange: options.onFolderStateChange,
      signal,
    });
    const exportJob: ExportJob = {
      ...exportJobBasis,
      store,
      outDir,
      format: options.format ?? DEFAULT_FORMAT,
      persons,
      analyses,
      exportNames,
      keepableFiles,
      reusableState,
      knownChecksums: await getKnownChecksums(outDir, exportNames, reusableState),
      stills,
      folder,
      montageResult: null,
      copyResult: { files: [], kept: [], missing: [] },
      checksumByFileName: new Map(),
    };
    return { exportJob, folderPlan, isProtected };
  } catch (error) {
    await removeCreatedDirs();
    throw error;
  }
}

/**
 * Export a session (`FieldSession`) to `outDir`. Up to and including the stills nothing in the folder changes: session
 * transcript, volume levels, the plan which files are written and which are kept, all checks. Then what does not belong
 * to this export is taken out, and the files follow one after the other (`EXPORT_FILE_NAME_BY_KIND`), LIESMICH,
 * metadata and checksum list last. An export that ends early leaves the files already finished, whole. A file of the
 * last export that someone changed since is never replaced or taken out: the export stops at it
 * (`media/export.changedFileInFolder`), before the first change if it shows by then.
 *
 * Intermediate files live in a folder of their own in the temp directory, which disappears again at the end.
 */
export async function exportSession(
  store: ProjectStore,
  sessionId: Id,
  outDir: string,
  options: ExportOptions = {},
): Promise<ExportResult> {
  const { signal } = options;
  signal?.throwIfAborted();
  const started = performance.now();
  const sessionTranscript =
    options.sessionTranscript ??
    createSessionTranscript(store, sessionId, { montageMode: options.montageMode, episodes: options.episodes });
  if (sessionTranscript.plan.durationMs <= 0)
    throw sessionTranscript.context.length ? EXPORT_ERRORS.onlyContext() : EXPORT_ERRORS.nothingTimed();
  logStart(getBaseName(store, sessionTranscript), sessionTranscript, outDir, options);
  // Levels are only measured for the montage video (decodes whole files); without video what has already been measured
  // applies. The app already measures before (`apps/desktop/src/main/export-preparation.ts`); only what was not
  // readable then remains here, and the step is reported a second time.
  const appliedVolumes = await getSessionAppliedVolumes(store, sessionId, {
    measureMissing: options.video !== false,
    signal,
    onProgress: (done, total) => options.onProgress?.("volumeLevelMeasurement", done, total),
  });
  const workDir = await createWorkDir();
  let isWriting = false;
  try {
    const { exportJob, folderPlan, isProtected } = await prepareExportJob(store, outDir, {
      options,
      sessionTranscript,
      appliedVolumes,
      workDir,
    });
    // From here on the folder belongs to this export, also if it ends early.
    isWriting = true;
    await writeFolder(exportJob, folderPlan, isProtected);
    options.onProgress?.("finished", 1, 1);
    const files = exportJob.folder.getFinishedFileNames();
    log("export", `done after ${logSince(started)}: ${files.join(", ")}`);
    return {
      dir: outDir,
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
      isWriting && !signal?.aborted ? getErrorWhileWriting(exportError, outDir) : exportError,
      outDir,
    );
  } finally {
    await removeWorkDir(workDir);
  }
}

/** The stamps of the files of this export; without those of protected files (an original in the folder). */
function getStampsOf(fileNames: readonly string[], folder: ExportFolder): Record<string, string> {
  const { fileStamps } = folder.getFolderState();
  return Object.fromEntries(
    fileNames.flatMap((fileName) => (fileStamps[fileName] ? [[fileName, fileStamps[fileName]]] : [])),
  );
}
