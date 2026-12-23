/**
 * What the room “Ausgabe” (output) shows of a session while no export of it runs (`getSessionOutputOverview`): where it
 * goes, what is written, how large and how long, and how the last export compares with the session now. Read-only.
 */
import { statSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import type { ExportRecord, ExportSettings, ProjectStore } from "@feldspur/core";
import {
  countOriginalsBytes,
  createSessionTranscript,
  getBaseName,
  getExportFileKind,
  getSessionTranscriptOptions,
  planExportFiles,
  type PlannedExportFile,
  type SessionTranscript,
} from "@feldspur/media";
import type { LastSessionExport, SessionExportability, SessionOutputOverview } from "../shared/api.ts";
import { getExportDefaults } from "./export-defaults.ts";
import { estimateMontageRenderDurationMs } from "./export-duration.ts";
import { getExportDir, getOutputDirState } from "./export-folder.ts";
import { getChosenMontageMode, getExportSettings, getExportStatus, getMontageFormat } from "./export-settings.ts";
import { estimateExportDurationMs, getExportWorkload, type ExportWorkload } from "./export-workload.ts";
import { estimateMontageSize } from "./montage-size.ts";

/** What the next export of a session would do with the project's defaults. */
export interface NextSessionExport {
  settings: ExportSettings;
  sessionTranscript: SessionTranscript;
  /** The session's folder in the output folder; null while none is chosen. */
  sessionOutputDir: string | null;
  plannedExportFiles: PlannedExportFile[];
  exportWorkload: ExportWorkload;
  /** Estimated size of the montage video with the audio tracks per device, if chosen; also while it is not chosen. */
  montageVideoBytes: number;
  /** Size of the originals, as large as their copies. */
  originalsBytes: number;
}

/** Works out the next export of a session: what it writes where, how large and how much there is to do. */
export function getNextSessionExport(store: ProjectStore, sessionId: string): NextSessionExport {
  const exportDefaults = getExportDefaults(store);
  const settings = getExportSettings(store, sessionId, exportDefaults);
  const sessionTranscript = createSessionTranscript(
    store,
    sessionId,
    getSessionTranscriptOptions(store, sessionId, getChosenMontageMode(settings)),
  );
  const sizeEstimate = estimateMontageSize(sessionTranscript, getMontageFormat(settings));
  // The defaults keep the choice of audio tracks while the montage video is off; `settings` does not.
  const montageVideoBytes = sizeEstimate.video + (exportDefaults.deviceTracks ? sizeEstimate.deviceTracks : 0);
  const originalsBytes = countOriginalsBytes(sessionTranscript.input.sources);
  const { outputDir } = exportDefaults;
  const sessionOutputDir = outputDir ? getExportDir(store, sessionId, outputDir, getBaseName(sessionTranscript)) : null;
  const lastExport = store.getExportRecord(sessionId);
  // The plan knows what lies in the folder; what does not lie there yet is estimated here.
  const estimatedBytes: Partial<Record<PlannedExportFile["kind"], number>> = {
    montageVideo: montageVideoBytes,
    originals: originalsBytes,
  };
  const plannedExportFiles = planExportFiles(store, sessionId, { settings, lastExport, sessionOutputDir }).map(
    (plannedFile): PlannedExportFile => {
      const sizeBytes = estimatedBytes[plannedFile.kind];
      if (plannedFile.sizeBytes !== null || sizeBytes === undefined) return plannedFile;
      return { ...plannedFile, sizeBytes, isSizeEstimated: true };
    },
  );
  return {
    settings,
    sessionTranscript,
    sessionOutputDir,
    plannedExportFiles,
    exportWorkload: getExportWorkload(sessionTranscript, settings, plannedExportFiles),
    montageVideoBytes,
    originalsBytes,
  };
}

/** Whether a session has something to export: anything with a time of day, or at least context. */
function getSessionExportability(sessionTranscript: SessionTranscript): SessionExportability {
  if (sessionTranscript.plan.durationMs > 0) return "exportable";
  return sessionTranscript.context.length ? "onlyContext" : "nothingTimed";
}

/** Size of a file of an export: as noted at the export, for older ones as it is now; 0 if neither is known. */
function getExportFileBytes({ dir, fileStamps }: ExportRecord, fileName: string): number {
  const notedBytes = Number.parseInt(fileStamps[fileName] ?? "", 10);
  if (Number.isFinite(notedBytes)) return notedBytes;
  return statSync(join(dir, fileName), { throwIfNoEntry: false })?.size ?? 0;
}

/**
 * Which part of a montage ID (`FS-XXXX-XXXX-XXXX`: two blocks for the video, one for the text) differs. An export from
 * before the ID was kept differs in both: nothing says that a part of it is still the same.
 */
export function getMontageIdChange(exportedMontageId: string, montageId: string): LastSessionExport["montageIdChange"] {
  const splitBlocks = (id: string) => ({ videoBlocks: id.slice(0, -5), textBlock: id.slice(-4) });
  const exportedBlocks = splitBlocks(exportedMontageId);
  const blocks = splitBlocks(montageId);
  return {
    videoBlocks: exportedBlocks.videoBlocks !== blocks.videoBlocks,
    textBlock: exportedBlocks.textBlock !== blocks.textBlock,
  };
}

/** The last export of a session as the room shows it; null if it was never exported. */
function getLastSessionExport(store: ProjectStore, sessionId: string, montageId: string): LastSessionExport | null {
  const exportStatus = getExportStatus(store, sessionId);
  if (!exportStatus) return null;
  const { record: lastExport, changeReasons, missingFileNames } = exportStatus;
  const kindsInFolder = lastExport.files
    .filter((fileName) => !missingFileNames.includes(fileName))
    .flatMap((fileName) => getExportFileKind(fileName) ?? []);
  return {
    exportedAt: lastExport.exportedAt,
    dir: lastExport.dir,
    montageId: lastExport.montageId,
    fileCount: lastExport.files.length,
    totalSizeBytes: lastExport.files.reduce(
      (byteSum, fileName) => byteSum + getExportFileBytes(lastExport, fileName),
      0,
    ),
    tookDurationMs: lastExport.tookDurationMs,
    fileKindsInFolder: [...new Set(kindsInFolder)],
    missingFileNames,
    changeReasons,
    montageIdChange: getMontageIdChange(lastExport.montageId, montageId),
  };
}

/** Everything the room “Ausgabe” shows of a session while no export of it runs. */
export function getSessionOutputOverview(store: ProjectStore, sessionId: string): SessionOutputOverview {
  const nextSessionExport = getNextSessionExport(store, sessionId);
  const { settings, sessionTranscript, sessionOutputDir, exportWorkload } = nextSessionExport;
  const montageDurationMs = sessionTranscript.plan.durationMs;
  const { montageId } = sessionTranscript.header;
  return {
    exportability: getSessionExportability(sessionTranscript),
    sessionOutputDir: sessionOutputDir
      ? { parentDir: dirname(sessionOutputDir), folderName: basename(sessionOutputDir) }
      : null,
    outputDirState: getOutputDirState(sessionOutputDir ? dirname(sessionOutputDir) : null),
    montageId,
    plannedExportFiles: nextSessionExport.plannedExportFiles,
    montageDurationMs,
    formsEpisodes: store.getSession(sessionId).episodes,
    sessionTranscriptLineCount: sessionTranscript.entries.length,
    // A card between episodes has no origin; it never comes first.
    firstLinePlainDateTimeMs:
      sessionTranscript.entries.find((transcriptEntry) => transcriptEntry.origin)?.origin?.plainDateTimeMs ?? null,
    montageVideoEstimate: {
      sizeBytes: nextSessionExport.montageVideoBytes,
      renderDurationMs: estimateMontageRenderDurationMs(montageDurationMs, getMontageFormat(settings)),
    },
    nextExportDurationMs: estimateExportDurationMs(exportWorkload),
    lastExport: getLastSessionExport(store, sessionId, montageId),
  };
}
