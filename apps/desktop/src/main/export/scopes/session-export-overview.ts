/**
 * What the room “Ausgabe” (export) shows of a session while no export of it runs (`getSessionExportOverview`): where it
 * goes, what is written, how large and how long, and how the last export compares with the session now. Read-only.
 */
import { statSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import type { ExportRecord, ProjectStore } from "@feldspur/core";
import {
  countOriginalsBytes,
  getExportFileKind,
  getSizeBytesFromStamp,
  getMontageFormat,
  getMontageRenderWorkMs,
  isSamePath,
  type PlannedExportFile,
  type SessionTranscript,
} from "@feldspur/media";
import type {
  LastSessionExport,
  NothingToExportReason,
  SessionExportability,
  SessionExportOutcomeMatch,
  SessionExportOverview,
} from "../../../shared/api/index.ts";
import { getProjectExportDefaults } from "./project-export-defaults.ts";
import { estimateMontageRenderDurationMs } from "../export-duration.ts";
import { getSessionExportOutcome } from "../export-run.ts";
import { findExportRecordInFolder, getExportFolderReadiness, isFolder } from "../export-folder.ts";
import { getExportStatus } from "../export-settings.ts";
import { estimateExportDurationMs } from "../export-workload.ts";
import { getOneTimeExportFolder } from "../one-time-export-folder.ts";
import { estimateMontageSize } from "../montage-size.ts";
import { planSessionExport, type SessionExportPlan } from "./session-export-plan.ts";

/** What the next export of a session would do with the project's defaults, with the sizes estimated. */
export interface NextSessionExport extends SessionExportPlan {
  /** Estimated size of the montage video with the audio tracks per device, if chosen; also while it is not chosen. */
  montageVideoBytes: number;
  /** Size of the originals, as large as their copies. */
  originalsBytes: number;
}

/** Everything the room “Ausgabe” shows of a session while no export of it runs. */
export function getSessionExportOverview(store: ProjectStore, sessionId: string): SessionExportOverview {
  // 1. Determine the target folder: the one chosen for this one time, otherwise the project's export folder.
  const oneTimeExportFolder = getOneTimeExportFolder(store, sessionId);
  const projectExportFolder = getProjectExportDefaults(store).exportFolder;
  const targetExportFolder = oneTimeExportFolder ?? projectExportFolder;

  // 2. Plan the next export into it: its settings, files and sizes.
  const nextSessionExport = getNextSessionExport(store, sessionId, targetExportFolder);
  const { exportSettings, sessionTranscript, sessionExportFolder, exportWorkload } = nextSessionExport;
  const montageDurationMs = sessionTranscript.plan.durationMs;
  const montageFormat = getMontageFormat(exportSettings);
  const { montageId } = sessionTranscript.header;

  // 3. Find the last export: the one in the target folder, and the newest one if that lies elsewhere.
  const { recordInFolder, recordElsewhere } = findLastExportRecords(store, sessionId, sessionExportFolder);

  // 4. Put together what the room shows, with estimates for the next export and the last one compared with the session.
  return {
    exportability: getSessionExportability(sessionTranscript),
    oneTimeExportFolder,
    sessionExportFolder: sessionExportFolder
      ? {
          parentFolder: dirname(sessionExportFolder),
          folderName: sessionTranscript.header.isDateUnknown ? null : basename(sessionExportFolder),
        }
      : null,
    exportFolderReadiness: getExportFolderReadiness(sessionExportFolder ? dirname(sessionExportFolder) : null),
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
      renderDurationMs: estimateMontageRenderDurationMs(
        getMontageRenderWorkMs(sessionTranscript, montageFormat),
        montageFormat,
      ),
    },
    nextExportDurationMs: estimateExportDurationMs(exportWorkload),
    lastExport: getLastSessionExport(store, sessionId, sessionTranscript, recordInFolder),
    lastExportElsewhere: getLastSessionExport(store, sessionId, sessionTranscript, recordElsewhere),
    outcomeMatch: findOutcomeMatch(sessionId, {
      projectExportFolder,
      targetExportFolder,
      lastExportFolder: recordInFolder?.folder ?? null,
      lastExportElsewhereFolder: recordElsewhere?.folder ?? null,
    }),
  };
}

/**
 * Works out the next export of a session: what it writes where, how large and how much there is to do.
 *
 * @param targetExportFolder The export folder it goes into; null while none is chosen.
 */
export function getNextSessionExport(
  store: ProjectStore,
  sessionId: string,
  targetExportFolder: string | null,
): NextSessionExport {
  const projectExportDefaults = getProjectExportDefaults(store);
  const sessionExportPlan = planSessionExport(store, sessionId, {
    chosenSettings: projectExportDefaults,
    targetExportFolder,
  });
  const { exportSettings, sessionTranscript } = sessionExportPlan;
  const sizeEstimate = estimateMontageSize(sessionTranscript, getMontageFormat(exportSettings));
  // The defaults keep the choice of audio tracks while the montage video is off; `settings` does not.
  const montageVideoBytes = sizeEstimate.video + (projectExportDefaults.deviceTracks ? sizeEstimate.deviceTracks : 0);
  const originalsBytes = countOriginalsBytes(sessionTranscript.timelineInput.sources);
  // The plan knows what lies in the folder; what does not lie there yet is estimated here.
  const estimatedBytes: Partial<Record<PlannedExportFile["exportFileKind"], number>> = {
    montageVideo: montageVideoBytes,
    originals: originalsBytes,
  };
  const plannedExportFiles = sessionExportPlan.plannedExportFiles.map((plannedFile): PlannedExportFile => {
    const sizeBytes = estimatedBytes[plannedFile.exportFileKind];
    if (plannedFile.sizeBytes !== null || sizeBytes === undefined) return plannedFile;
    return { ...plannedFile, sizeBytes, isSizeEstimated: true };
  });
  return { ...sessionExportPlan, plannedExportFiles, montageVideoBytes, originalsBytes };
}

/** Whether a session has something to export, and if not, why. */
export function getSessionExportability(sessionTranscript: SessionTranscript): SessionExportability {
  if (sessionTranscript.plan.durationMs > 0)
    return sessionTranscript.header.isDateUnknown ? "dateMissing" : "exportable";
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

/** An export of a session as the room shows it; null for none. */
function getLastSessionExport(
  store: ProjectStore,
  sessionId: string,
  sessionTranscript: SessionTranscript,
  exportRecord: ExportRecord | null,
): LastSessionExport | null {
  const exportStatus = getExportStatus(store, sessionId, exportRecord, sessionTranscript);
  if (!exportStatus) return null;
  const { lastExport, staleReasons, missingFileNames } = exportStatus;
  const exportFileKindsInFolder = lastExport.files
    .filter((fileName) => !missingFileNames.includes(fileName))
    .flatMap((fileName) => getExportFileKind(fileName) ?? []);
  return {
    exportedAt: lastExport.exportedAt,
    folder: lastExport.folder,
    montageId: lastExport.montageId,
    fileCount: lastExport.files.length,
    totalSizeBytes: lastExport.files.reduce(
      (byteSum, fileName) => byteSum + getExportFileSizeBytes(lastExport, fileName),
      0,
    ),
    sizeBytesByExportFileKind: getSizeBytesByExportFileKind(lastExport),
    tookDurationMs: lastExport.tookDurationMs,
    exportFileKindsInFolder: [...new Set(exportFileKindsInFolder)],
    missingFileNames,
    staleReasons,
    montageIdChange: getMontageIdChange(lastExport.montageId, sessionTranscript.header.montageId),
  };
}

/** Size of a file of an export: as noted at the export, for older ones as it is now; 0 if neither is known. */
function getExportFileSizeBytes({ folder, fileStamps }: ExportRecord, fileName: string): number {
  return (
    getSizeBytesFromStamp(fileStamps[fileName]) ??
    statSync(join(folder, fileName), { throwIfNoEntry: false })?.size ??
    0
  );
}

/** Size of an export per kind of file. */
function getSizeBytesByExportFileKind(exportRecord: ExportRecord): LastSessionExport["sizeBytesByExportFileKind"] {
  const sizeBytesByExportFileKind: LastSessionExport["sizeBytesByExportFileKind"] = {};
  for (const fileName of exportRecord.files) {
    const exportFileKind = getExportFileKind(fileName);
    if (exportFileKind)
      sizeBytesByExportFileKind[exportFileKind] =
        (sizeBytesByExportFileKind[exportFileKind] ?? 0) + getExportFileSizeBytes(exportRecord, fileName);
  }
  return sizeBytesByExportFileKind;
}

/**
 * The session's last export into the export folder, and its last one at all if that went elsewhere: a folder the person
 * chose anew holds nothing of the session yet, whatever lies in the one before.
 */
function findLastExportRecords(store: ProjectStore, sessionId: string, sessionExportFolder: string | null) {
  const newestRecord = store.getExportRecord(sessionId);
  if (sessionExportFolder === null) return { recordInFolder: newestRecord, recordElsewhere: null };
  const exportFolder = dirname(sessionExportFolder);
  const recordInFolder = findExportRecordInFolder(store, sessionId, {
    exportFolder,
    getSessionExportFolder: () => sessionExportFolder,
  });
  const isElsewhere =
    newestRecord !== null && !isSamePath(dirname(newestRecord.folder), exportFolder) && isFolder(newestRecord.folder);
  return { recordInFolder, recordElsewhere: isElsewhere ? newestRecord : null };
}

/**
 * Which export of the overview how the session's last export ended is about, by the folders. An export that stopped is
 * about the next one as long as that goes into the same folder: another folder is a new start, whether chosen for good
 * or for this one time. One that was written is about the last export as long as the project's export folder is the one
 * it started with.
 */
function findOutcomeMatch(
  sessionId: string,
  folders: {
    projectExportFolder: string | null;
    targetExportFolder: string | null;
    lastExportFolder: string | null;
    lastExportElsewhereFolder: string | null;
  },
): SessionExportOutcomeMatch | null {
  const sessionExportOutcome = getSessionExportOutcome(sessionId);
  if (!sessionExportOutcome) return null;
  const { outcomeId: matchedOutcomeId, startDefaults } = sessionExportOutcome;
  if (sessionExportOutcome.outcomeKind !== "written")
    return isSameFolder(sessionExportOutcome.targetExportFolder, folders.targetExportFolder)
      ? { matchedOutcomeId, matchedExport: "nextExport" }
      : null;
  if (!isSameFolder(startDefaults.exportFolder, folders.projectExportFolder)) return null;
  if (isSameFolder(sessionExportOutcome.folder, folders.lastExportFolder))
    return { matchedOutcomeId, matchedExport: "lastExport" };
  if (isSameFolder(sessionExportOutcome.folder, folders.lastExportElsewhereFolder))
    return { matchedOutcomeId, matchedExport: "lastExportElsewhere" };
  return null;
}

/** Whether two folders are the same one, however they are spelled; two that are not chosen (null) are the same too. */
function isSameFolder(folderA: string | null, folderB: string | null): boolean {
  return folderA === null || folderB === null ? folderA === folderB : isSamePath(folderA, folderB);
}
