/**
 * Files an export keeps in the folder instead of writing them anew (= „bleibt liegen“): montage video, document
 * variables and companion log. One is kept only if everything that determines it is as at the last export (its key) and
 * nobody touched the file since (its stamp). Whatever cannot be proven is written anew: a file too many costs time, an
 * outdated one the research.
 *
 * Context: `export.ts` decides with it and records keys and stamps for the next export (`ExportRecord` in the project
 * file); `export-plan.ts` predicts the same for the list in the room “Ausgabe”.
 */
import { createHash } from "node:crypto";
import { statSync } from "node:fs";
import type { AppliedVolume, ExportRecord, Id, ReusableFileKeys, ProjectStore } from "@feldspur/core";
import { toMilliseconds } from "@feldspur/core/time";
import { formatCompanionLogCsv, type CompanionLogDetails } from "../documents/companion-log.ts";
import { getDocumentVariables } from "../documents/document-variables.ts";
import { getOutPath } from "./export-write.ts";
import type { MontageFormat, AudioMixSetting } from "../montage/layout.ts";
import { getDeviceTracks, planShots, type MediaRef } from "../montage/montage-shots.ts";
import { DEVICE_TRACK_KBPS, MIX_KBPS } from "../montage/montage-size.ts";
import { formatChapterFile, formatMixTrackTitle, getOverlayHeader, LOOK_VERSION } from "../montage/montage-video.ts";
import type { SessionTranscript } from "../documents/session-transcript.ts";
import type { Cell } from "../documents/xlsx.ts";

/**
 * What lies in the session's export folder from an export, as the project file remembers it: which files, and what
 * tells the next export whether it may leave them there.
 */
export type ExportFolderState = Pick<ExportRecord, "files" | "reusableFileKeys" | "fileStamps"> &
  // Left out while an export runs: only its record says whether it finished.
  Partial<Pick<ExportRecord, "isIncomplete">>;

/** The three files that can be kept: their keys, and the content of the two that are ready at once. */
export interface KeepableFiles {
  reusableFileKeys: ReusableFileKeys;
  documentVariables: Cell[][];
  companionLog: string;
}

/** What determines the montage video besides the session transcript. */
interface MontageVideoKeyOptions {
  format: MontageFormat;
  audioMixSetting: AudioMixSetting;
  /** Whether each device gets an audio track of its own after the mix. */
  deviceTracks: boolean;
  /** What is done to the sound per source, as for `renderMontage`. */
  appliedVolumes: ReadonlyMap<Id, AppliedVolume | null>;
  /** Whether time of day and origin are drawn into the picture. */
  hasOverlays: boolean;
}

/**
 * Increase when document variables or companion log are written differently from the same content, or the montage video
 * is joined differently from the same segments (for the segments themselves: `LOOK_VERSION`).
 */
const KEPT_FILES_VERSION = 1;

/** What `getFileStampText` says about a file that is not there. */
export const MISSING_FILE_STAMP = "missing";

/**
 * How far the time of a file may be off from its stamp while it still counts as the same: drives with FAT keep it to two
 * seconds, and some report the coarser value only once they are plugged in again.
 */
const FILE_STAMP_TOLERANCE_DURATION_MS = toMilliseconds({ seconds: 2 });

/** “size:mtime” of the file, or “missing”. Does not read the file. */
export function getFileStampText(path: string): string {
  try {
    const stats = statSync(path);
    return stats.isFile() ? `${stats.size}:${Math.round(stats.mtimeMs)}` : MISSING_FILE_STAMP;
  } catch {
    return MISSING_FILE_STAMP;
  }
}

/**
 * Whether someone changed a file since an export wrote it: it is there, with another size or another time than its
 * stamp says. Such a file holds work of the person's (notes in the session transcript, a copy of the project file they
 * went on working in): an export does not replace or remove it, it stops (`media/export.changedFileInFolder`). Stricter
 * than `isFileUntouched` in what it takes for a change: a time that is only a little off makes the export write a file
 * anew, but does not make it the person's.
 *
 * @param stampAtExport The stamp the export noted; undefined if it noted none, and then nothing can be said.
 * @returns false also for a file that is gone.
 */
export function isFileChangedSince(path: string, stampAtExport: string | undefined): boolean {
  const stampedFile = parseFileStamp(stampAtExport);
  const fileNow = parseFileStamp(getFileStampText(path));
  if (!stampedFile || !fileNow) return false;
  return (
    fileNow.sizeBytes !== stampedFile.sizeBytes ||
    Math.abs(fileNow.modifiedEpochMs - stampedFile.modifiedEpochMs) > FILE_STAMP_TOLERANCE_DURATION_MS
  );
}

/** The size of a file in bytes as its stamp says (`getFileStampText`); null if the file was missing or has no stamp. */
export function getSizeBytesFromStamp(fileStamp: string | undefined): number | null {
  const sizeBytes = Number.parseInt(fileStamp ?? "", 10);
  return Number.isFinite(sizeBytes) ? sizeBytes : null;
}

/** Whether a file of the last export still lies in the folder exactly as that export left it. */
export function isFileUntouched(outFolder: string, fileName: string, lastExportState: ExportFolderState): boolean {
  const stampAtExport = lastExportState.fileStamps[fileName];
  if (!stampAtExport || stampAtExport === MISSING_FILE_STAMP || !lastExportState.files.includes(fileName)) return false;
  return getFileStampText(getOutPath(outFolder, fileName)) === stampAtExport;
}

/**
 * Whether a file of the last export can be kept in the folder.
 *
 * @param reusableFileKeys The keys of the state now; null for a file that is not part of the export.
 * @param lastExportState What the last export left in this folder; undefined if there was none.
 */
export function canKeepFile(
  exportFileKind: keyof ReusableFileKeys,
  fileName: string,
  outFolder: string,
  reusableFileKeys: ReusableFileKeys,
  lastExportState: ExportFolderState | undefined,
): boolean {
  const key = reusableFileKeys[exportFileKind];
  if (key === null || !lastExportState || lastExportState.reusableFileKeys[exportFileKind] !== key) return false;
  return isFileUntouched(outFolder, fileName, lastExportState);
}

/**
 * Builds the files that can be kept from the current state, up to writing them, and their keys. Content and key come
 * from the same data, so the key cannot say something else than what is written.
 *
 * @param montageVideoOptions null for an export without montage video.
 */
export function getKeepableFiles(
  store: ProjectStore,
  sessionTranscript: SessionTranscript,
  documentName: string,
  companionLogDetails: { appliedVolumes: Map<Id, AppliedVolume | null> } & CompanionLogDetails,
  montageVideoOptions: Omit<MontageVideoKeyOptions, "appliedVolumes"> | null,
): KeepableFiles {
  const documentVariables = getDocumentVariables(sessionTranscript, documentName);
  const companionLog = formatCompanionLogCsv(store, sessionTranscript, companionLogDetails);
  return {
    documentVariables,
    companionLog,
    reusableFileKeys: {
      montageVideo: montageVideoOptions
        ? getMontageVideoKey(sessionTranscript, {
            ...montageVideoOptions,
            appliedVolumes: companionLogDetails.appliedVolumes,
          })
        : null,
      // With the session's id, which the file carries as a property (`export-identity.ts`).
      documentVariables: toKey([sessionTranscript.timelineInput.session.id, documentVariables]),
      companionLog: toKey(companionLog),
    },
  };
}

/** Size and time of the last change from a stamp (`getFileStampText`); null without a stamp, or for a missing file. */
function parseFileStamp(fileStamp: string | undefined): { sizeBytes: number; modifiedEpochMs: number } | null {
  const [sizeBytes, modifiedEpochMs] = (fileStamp ?? "").split(":").map(Number);
  return Number.isFinite(sizeBytes) && Number.isFinite(modifiedEpochMs)
    ? { sizeBytes: sizeBytes!, modifiedEpochMs: modifiedEpochMs! }
    : null;
}

/**
 * Key of the montage video: everything that goes into picture, sound, chapters and metadata. Not the encoder, so that a
 * project opened on another computer keeps its video.
 *
 * Besides its checksum from collecting, every recording goes in with size and modification time of its file: the video
 * is made from the file as it is now, not from the one that was collected.
 */
function getMontageVideoKey(
  sessionTranscript: SessionTranscript,
  { format, audioMixSetting, deviceTracks, appliedVolumes, hasOverlays }: MontageVideoKeyOptions,
): string {
  const shots = planShots(sessionTranscript, format.fps);
  const stampBySourceId = new Map<Id, string>();
  const getMediaRefParts = ({ source, fromMediaMs, label }: MediaRef) => {
    if (!stampBySourceId.has(source.id)) stampBySourceId.set(source.id, getFileStampText(source.originalPath));
    return [source.sha256, stampBySourceId.get(source.id), source.fileName, fromMediaMs, label];
  };
  return toKey({
    look: LOOK_VERSION,
    header: getOverlayHeader(sessionTranscript),
    timeZone: sessionTranscript.timelineInput.session.timeZone,
    chapters: formatChapterFile(sessionTranscript),
    format: [format.height, format.fps, format.quality],
    hasOverlays,
    mix: [audioMixSetting, formatMixTrackTitle(audioMixSetting), MIX_KBPS],
    deviceTracks: deviceTracks
      ? [
          DEVICE_TRACK_KBPS,
          ...getDeviceTracks(sessionTranscript, shots).map(({ deviceId, title }) => [deviceId, title]),
        ]
      : null,
    shots: shots.map(
      ({ startFrame, endFrame, kind: montageShotKind, startPlainDateTimeMs, title, body, videos, audios }) => [
        [startFrame, endFrame, montageShotKind, startPlainDateTimeMs, title, body],
        videos.map(getMediaRefParts),
        audios.map((audio) => [
          ...getMediaRefParts(audio),
          audio.source.sourceKind,
          audio.source.deviceId,
          appliedVolumes.get(audio.source.id) ?? null,
        ]),
      ],
    ),
  });
}

function toKey(content: unknown) {
  return createHash("sha256")
    .update(JSON.stringify([KEPT_FILES_VERSION, content]))
    .digest("hex");
}
