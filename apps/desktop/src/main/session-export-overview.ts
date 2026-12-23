/**
 * What the room “Ausgabe” (export) shows of a session while no export of it runs (`getSessionExportOverview`): where it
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
import type {
  LastSessionExport,
  NothingToExportReason,
  SessionExportability,
  SessionExportOverview,
} from "../shared/api.ts";
import { getProjectExportDefaults } from "./project-export-defaults.ts";
import { estimateMontageRenderDurationMs } from "./export-duration.ts";
import { getSessionExportDir, getExportDirState } from "./export-folder.ts";
import { getChosenMontageMode, getExportSettings, getExportStatus, getMontageFormat } from "./export-settings.ts";
import { estimateExportDurationMs, getExportWorkload, type ExportWorkload } from "./export-workload.ts";
import { getExpectedOriginalStates } from "./originals.ts";
import { estimateMontageSize } from "./montage-size.ts";

/** What the next export of a session would do with the project's defaults. */
export interface NextSessionExport {
  settings: ExportSettings;
  sessionTranscript: SessionTranscript;
  /** The session's folder in the export folder; null while none is chosen. */
  sessionExportDir: string | null;
  plannedExportFiles: PlannedExportFile[];
  exportWorkload: ExportWorkload;
  /** Estimated size of the montage video with the audio tracks per device, if chosen; also while it is not chosen. */
  montageVideoBytes: number;
  /** Size of the originals, as large as their copies. */
  originalsBytes: number;
}

/** Works out the next export of a session: what it writes where, how large and how much there is to do. */
export function getNextSessionExport(store: ProjectStore, sessionId: string): NextSessionExport {
  const projectExportDefaults = getProjectExportDefaults(store);
  const settings = getExportSettings(store, sessionId, projectExportDefaults);
  const sessionTranscript = createSessionTranscript(
    store,
    sessionId,
    getSessionTranscriptOptions(store, sessionId, getChosenMontageMode(settings)),
  );
  const sizeEstimate = estimateMontageSize(sessionTranscript, getMontageFormat(settings));
  // The defaults keep the choice of audio tracks while the montage video is off; `settings` does not.
  const montageVideoBytes = sizeEstimate.video + (projectExportDefaults.deviceTracks ? sizeEstimate.deviceTracks : 0);
  const originalsBytes = countOriginalsBytes(sessionTranscript.input.sources);
  const { exportDir } = projectExportDefaults;
  const sessionExportDir = exportDir
    ? getSessionExportDir(store, sessionId, exportDir, getBaseName(store, sessionTranscript))
    : null;
  const lastExport = store.getExportRecord(sessionId);
  // The plan knows what lies in the folder; what does not lie there yet is estimated here.
  const estimatedBytes: Partial<Record<PlannedExportFile["kind"], number>> = {
    montageVideo: montageVideoBytes,
    originals: originalsBytes,
  };
  const plannedExportFiles = planExportFiles(store, sessionId, {
    settings,
    lastExport,
    sessionExportDir,
    sessionTranscript,
    originalStates: getExpectedOriginalStates(sessionTranscript.input.sources),
  }).map((plannedFile): PlannedExportFile => {
    const sizeBytes = estimatedBytes[plannedFile.kind];
    if (plannedFile.sizeBytes !== null || sizeBytes === undefined) return plannedFile;
    return { ...plannedFile, sizeBytes, isSizeEstimated: true };
  });
  return {
    settings,
    sessionTranscript,
    sessionExportDir,
    plannedExportFiles,
    exportWorkload: getExportWorkload(sessionTranscript, settings, plannedExportFiles),
    montageVideoBytes,
    originalsBytes,
  };
}

/** Whether a session has something to export, and if not, why. */
export function getSessionExportability(sessionTranscript: SessionTranscript): SessionExportability {
  if (sessionTranscript.plan.durationMs > 0) return "exportable";
  if (sessionTranscript.resolvedTimeline.placements.size > 0) return "onlyPauses";
  return sessionTranscript.context.length ? "onlyContext" : "nothingTimed";
}

/** Why a session has nothing to export; null if it has. */
export function findNothingToExportReason(
  store: ProjectStore,
  sessionId: string,
  sessionTranscript: SessionTranscript,
): NothingToExportReason | null {
  const sessionExportability = getSessionExportability(sessionTranscript);
  if (sessionExportability === "exportable") return null;
  const hasMaterial = store.listSources(sessionId).length > 0 || store.listDiaryEntries(sessionId).length > 0;
  return hasMaterial ? sessionExportability : "noMaterial";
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
function getLastSessionExport(
  store: ProjectStore,
  sessionId: string,
  sessionTranscript: SessionTranscript,
): LastSessionExport | null {
  const exportStatus = getExportStatus(store, sessionId, sessionTranscript);
  if (!exportStatus) return null;
  const { record: lastExport, staleReasons, missingFileNames } = exportStatus;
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
    staleReasons,
    montageIdChange: getMontageIdChange(lastExport.montageId, sessionTranscript.header.montageId),
  };
}

/** Everything the room “Ausgabe” shows of a session while no export of it runs. */
export function getSessionExportOverview(store: ProjectStore, sessionId: string): SessionExportOverview {
  const nextSessionExport = getNextSessionExport(store, sessionId);
  const { settings, sessionTranscript, sessionExportDir, exportWorkload } = nextSessionExport;
  const montageDurationMs = sessionTranscript.plan.durationMs;
  const { montageId } = sessionTranscript.header;
  return {
    exportability: getSessionExportability(sessionTranscript),
    sessionExportDir: sessionExportDir
      ? { parentDir: dirname(sessionExportDir), folderName: basename(sessionExportDir) }
      : null,
    exportDirState: getExportDirState(sessionExportDir ? dirname(sessionExportDir) : null),
    montageId,
    plannedExportFiles: nextSessionExport.plannedExportFiles,
    montageDurationMs,
    formsEpisodes: sessionTranscript.episodes,
    sessionTranscriptLineCount: sessionTranscript.entries.length,
    // A card between episodes has no origin; it never comes first.
    firstSessionTranscriptLinePlainDateTimeMs:
      sessionTranscript.entries.find((transcriptEntry) => transcriptEntry.origin)?.origin?.plainDateTimeMs ?? null,
    montageVideoEstimate: {
      sizeBytes: nextSessionExport.montageVideoBytes,
      renderDurationMs: estimateMontageRenderDurationMs(montageDurationMs, getMontageFormat(settings)),
    },
    nextExportDurationMs: estimateExportDurationMs(exportWorkload),
    lastExport: getLastSessionExport(store, sessionId, sessionTranscript),
  };
}
