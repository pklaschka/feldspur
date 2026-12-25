/**
 * Writes the files of an export, one function per kind (`EXPORT_FILE_WRITERS`). Each creates its file completely in the
 * export folder (`export-folder.ts`); in which order is told by `EXPORT_FILE_KINDS_IN_WRITING_ORDER`.
 *
 * Context: called by `exportSession` (`export.ts`). The content of each file comes from its own module.
 */
import { createHash } from "node:crypto";
import { rm, stat, writeFile } from "node:fs/promises";
import type { AppliedVolume, AudioAnalysis, Id, Person, ProjectStore } from "@feldspur/core";
import { getNowIso } from "@feldspur/core/time";
import { unpackEnvelope } from "./audio.ts";
import { getExportDescription, MANIFEST_NAME, README_NAME, type ExportDescription } from "./dataset.ts";
import { createSessionTranscriptDocx } from "./docx.ts";
import type { ExportFileKind } from "./export-files.ts";
import type { ExportFolder } from "./export-folder.ts";
import { isFileUntouched, type ExportFolderState, type KeepableFiles } from "./export-keep.ts";
import { getSessionProperty } from "./export-identity.ts";
import { EXPORT_FILE_NAME_BY_KIND } from "./export-names.ts";
import type { ExportOptions } from "./export-options.ts";
import type { ExportNames } from "./export-plan.ts";
import { isSameFile } from "./export-protection.ts";
import type { ExportStills } from "./export-stills.ts";
import { createMontageFcpxml } from "./fcpxml.ts";
import { computeFileSha256 } from "./hash.ts";
import type { MontageFormat } from "./layout.ts";
import { log } from "./log.ts";
import { planShots } from "./montage-shots.ts";
import { planMontageAudioTracks, renderMontage, type MontageResult } from "./montage-video.ts";
import { copyOriginals, readChecksumsInFolder, type CopyResult } from "./originals-copy.ts";
import { writeViaPartFile } from "./export-write.ts";
import { formatReadmeHtml } from "./readme.ts";
import { createRoCrateJson } from "./ro-crate.ts";
import type { SessionTranscript } from "./session-transcript.ts";
import { formatSessionTranscriptHtml } from "./viewer/html.ts";
import { createXlsx } from "./xlsx.ts";

/** Everything the writers need: the state of the session at the start of the export, and where it goes. */
export interface ExportJob {
  store: ProjectStore;
  outDir: string;
  options: ExportOptions;
  /** The options with their defaults. */
  format: MontageFormat;
  sessionTranscript: SessionTranscript;
  persons: Person[];
  analyses: AudioAnalysis[];
  appliedVolumes: Map<Id, AppliedVolume | null>;
  exportNames: ExportNames;
  keepableFiles: KeepableFiles;
  /** What the last export left in this folder; undefined if there was none or everything is to be written anew. */
  reusableState: ExportFolderState | undefined;
  /** Checksums of the last export's copies nobody touched since (`getKnownChecksums`). */
  knownChecksums: ReadonlyMap<string, string>;
  stills: ExportStills;
  workDir: string;
  folder: ExportFolder;
  /** Set once the montage video is rendered; null while there is none or if it was kept in the folder. */
  montageResult: MontageResult | null;
  /** Set once the originals are copied. */
  copyResult: CopyResult;
  /**
   * Checksums of the files as this export left them, by name, as far as they are known without reading a large file.
   * The person may save one of them while the montage video is still rendered: the checksum list then names the file
   * Feldspur wrote, not theirs. Otherwise the next export would take their work for Feldspur's and replace it.
   */
  checksumByFileName: Map<string, string>;
}

/**
 * Checksums of copies in the folder that need not be read again: as the last export's list states them, if neither the
 * list nor the copy was touched since. Must be read before the export removes the list.
 */
export async function getKnownChecksums(
  outDir: string,
  { copies }: ExportNames,
  reusableState: ExportFolderState | undefined,
): Promise<Map<string, string>> {
  if (!reusableState || !copies.length || !isFileUntouched(outDir, MANIFEST_NAME, reusableState)) return new Map();
  const checksums = await readChecksumsInFolder(outDir);
  return new Map([...checksums].filter(([path]) => isFileUntouched(outDir, path, reusableState)));
}

/** Writes text or bytes as the file of a kind. */
async function writeData(
  { exportNames, folder, checksumByFileName }: ExportJob,
  kind: ExportFileKind,
  what: string,
  data: string | Uint8Array,
): Promise<void> {
  await folder.writeFile(kind, what, (partPath) => writeFile(partPath, data));
  checksumByFileName.set(
    EXPORT_FILE_NAME_BY_KIND[kind](exportNames.base),
    createHash("sha256").update(data).digest("hex"),
  );
}

/** Notes the checksum of a file kept in the folder while it is still as it was recognized; not of the montage video. */
export async function noteKeptChecksum(exportJob: ExportJob, kind: ExportFileKind): Promise<void> {
  if (kind === "montageVideo" || !exportJob.exportNames.fileNamesByKind.has("checksumList")) return;
  const fileName = EXPORT_FILE_NAME_BY_KIND[kind](exportJob.exportNames.base);
  const { folder, options, checksumByFileName } = exportJob;
  const checksum = await computeFileSha256(folder.getPath(fileName), { signal: options.signal });
  if (!folder.isChanged(fileName)) checksumByFileName.set(fileName, checksum);
}

const getMontageVideoName = ({ exportNames }: ExportJob) => EXPORT_FILE_NAME_BY_KIND.montageVideo(exportNames.base);

async function writeSessionTranscript(exportJob: ExportJob): Promise<void> {
  exportJob.options.onProgress?.("sessionTranscript", 0, 1);
  const docx = await createSessionTranscriptDocx(exportJob.sessionTranscript, {
    isMontageVideoIncluded: exportJob.options.video !== false,
    mediaFileName: getMontageVideoName(exportJob),
    ...exportJob.stills,
  });
  await writeData(exportJob, "sessionTranscript", "session transcript", docx);
}

function writeDocumentVariables(exportJob: ExportJob): Promise<void> {
  const xlsx = createXlsx(exportJob.keepableFiles.documentVariables, "Dokumentvariablen", [
    getSessionProperty(exportJob.sessionTranscript.input.session.id),
  ]);
  return writeData(exportJob, "documentVariables", "document variables", xlsx);
}

const writeCompanionLog = (exportJob: ExportJob) =>
  writeData(exportJob, "companionLog", "companion log", exportJob.keepableFiles.companionLog);

function writeMontageVideo(exportJob: ExportJob): Promise<void> {
  const { options, sessionTranscript, folder } = exportJob;
  return folder.writeFile("montageVideo", "montage video", async (partPath) => {
    exportJob.montageResult = await renderMontage(sessionTranscript, partPath, {
      workDir: exportJob.workDir,
      overlay: options.overlay,
      cacheDir: options.cacheDir,
      audioMix: options.audioMix,
      deviceTracks: options.deviceTracks,
      format: exportJob.format,
      appliedVolumes: exportJob.appliedVolumes,
      signal: options.signal,
      onProgress: (done, total) => options.onProgress?.("montageVideo", done, total),
      onPosition: options.onMontagePosition,
    });
  });
}

async function writeViewer(exportJob: ExportJob): Promise<void> {
  const { options, sessionTranscript, format, analyses } = exportJob;
  options.onProgress?.("viewer", 0, 1);
  exportJob.folder.start("viewer");
  // A kept video has the tracks it would get now.
  const audioTracks =
    exportJob.montageResult?.audioTracks ??
    (await planMontageAudioTracks(sessionTranscript, {
      audioMix: options.audioMix,
      deviceTracks: options.deviceTracks,
      format,
      signal: options.signal,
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
  const { options, sessionTranscript, format, exportNames } = exportJob;
  const xml = createMontageFcpxml(sessionTranscript, planShots(sessionTranscript, format.fps), {
    projectName: exportNames.base,
    audioMix: options.audioMix,
    format,
  });
  return writeData(exportJob, "editList", "edit list", xml);
}

/** The copies of the originals, and next to them a self-consistent copy of the project file, also while it is open. */
async function writeOriginals(exportJob: ExportJob): Promise<void> {
  const { options, folder, store, reusableState, knownChecksums } = exportJob;
  const { copies, projectFileName } = exportJob.exportNames;
  folder.start("originals");
  const copyResult = await copyOriginals(exportJob.outDir, copies, {
    previousFiles: folder.getFolderState().files,
    copyAllAnew: reusableState === undefined,
    // Someone may have changed the copy while the montage video was rendered: then it is read.
    getKnownChecksum: (path) =>
      reusableState && isFileUntouched(exportJob.outDir, path, reusableState) ? knownChecksums.get(path) : undefined,
    signal: options.signal,
    onProgress: (done, total) => options.onProgress?.("originalsCopy", done, total),
    onCopyComplete: (path) => folder.claim(path),
    onCopyInFolder: (path) => folder.addCopy(path),
  });
  exportJob.copyResult = copyResult;
  if (projectFileName) {
    const path = folder.getPath(projectFileName);
    await writeViaPartFile(path, async (partPath) => store.backupTo(partPath), {
      signal: options.signal,
      beforeReplacing: async () => {
        folder.claim(projectFileName);
        // Someone may have opened the earlier copy: SQLite would take the journals it left for part of the new one.
        for (const suffix of ["-wal", "-shm", "-journal"]) await rm(path + suffix, { force: true });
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
  await writeData(exportJob, "changeLog", "change log", exportJob.options.changeLog ?? "");
}

/**
 * LIESMICH and metadata describe the same export from one data object (issue #206). Both come after all content, so
 * they name every file of the export, including themselves and the checksum list.
 */
function getDescription(exportJob: ExportJob): ExportDescription {
  const { options, exportNames, copyResult, folder } = exportJob;
  const { copies, fileNamesByKind } = exportNames;
  return getExportDescription(exportJob.sessionTranscript, {
    copies: new Map(
      copies.filter((copy) => copyResult.files.includes(copy.path)).map((copy) => [copy.source.id, copy.path] as const),
    ),
    dataset: options.dataset,
    persons: exportJob.persons,
    presentPersons: options.presentPersons,
    files: [
      ...folder.getFinishedFileNames().filter((fileName) => fileName !== README_NAME),
      ...(fileNamesByKind.get("readme") ?? []),
      ...(fileNamesByKind.get("checksumList") ?? []),
    ],
    format: exportJob.format,
  });
}

function writeReadme(exportJob: ExportJob): Promise<void> {
  const { options, exportNames, folder, copyResult } = exportJob;
  const html = formatReadmeHtml(exportJob.sessionTranscript, {
    files: [
      ...folder.getFinishedFileNames(),
      README_NAME,
      ...(exportNames.fileNamesByKind.get("roCrate") ?? []),
      ...(exportNames.fileNamesByKind.get("checksumList") ?? []),
    ],
    video: options.video !== false,
    format: exportJob.format,
    software: options.software,
    description: getDescription(exportJob),
    missingOriginals: copyResult.missing.map((source) => source.label),
  });
  return writeData(exportJob, "readme", "LIESMICH (readme)", html);
}

async function writeRoCrate(exportJob: ExportJob): Promise<void> {
  const { options, folder } = exportJob;
  // Sizes of the files already written; the checksum list is only created afterwards and appears without a size.
  const sizes = new Map<string, number>();
  for (const fileName of folder.getFinishedFileNames())
    sizes.set(fileName, (await stat(folder.getPath(fileName))).size);
  const json = createRoCrateJson(getDescription(exportJob), {
    exportedAt: options.exportedAt ?? getNowIso(),
    sizes,
    software: options.softwareRef,
  });
  await writeData(exportJob, "roCrate", "metadata", json);
}

/** At the very end: checksums of all other files, in sha256sum format (checkable with `sha256sum -c`). */
async function writeChecksumList(exportJob: ExportJob): Promise<void> {
  const { options, folder, exportNames, checksumByFileName } = exportJob;
  folder.start("checksumList");
  // Copies of the originals were just checked against their checksum: do not read them a second time. Except an
  // original that is its own copy: nobody compared it.
  const checkedChecksums = new Map(
    exportNames.copies
      .filter((copy) => !isSameFile(copy.source.originalPath, folder.getPath(copy.path)))
      .map((copy) => [copy.path, copy.source.sha256]),
  );
  const fileNames = folder.getFinishedFileNames();
  const lines: string[] = [];
  for (const [index, fileName] of fileNames.entries()) {
    options.onProgress?.("checksumList", index, fileNames.length);
    const knownChecksum = checkedChecksums.get(fileName) ?? checksumByFileName.get(fileName);
    const checksum = knownChecksum ?? (await computeFileSha256(folder.getPath(fileName), { signal: options.signal }));
    // The montage video or the copy of the project file, saved by someone while this export went on: what Feldspur
    // wrote is gone, and the list must not vouch for what lies there now (`checksumByFileName`).
    if (knownChecksum === undefined && folder.isChanged(fileName))
      log("export", `not in the checksum list, changed since it was written: ${fileName}`);
    else lines.push(`${checksum}  ${fileName}`);
  }
  await writeData(exportJob, "checksumList", "checksum list", `${lines.join("\n")}\n`);
}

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
