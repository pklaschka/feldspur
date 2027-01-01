/**
 * How much space an export of a session lacks that stopped for it, for the card that offers remedies (“Platz
 * geschaffen, erneut versuchen”, a smaller video).
 *
 * Context: `exportSessionInRun` (`session-export.ts`) asks once an export failed.
 */
import { join } from "node:path";
import type { ExportSettings, ProjectStore } from "@feldspur/core";
import { toFeldspurError, type FeldspurError } from "@feldspur/core/errors";
import {
  createSessionTranscriptForExport,
  ensureSpace,
  getMontageFormat,
  getMontageVideoSpaceNeeds,
  isExportFileInFolder,
  type ExportFileProgress,
} from "@feldspur/media";
import { getMontageCacheRoot } from "./export-folder.ts";
import { getExportSettings } from "./export-settings.ts";
import { getLearnedPictureSizeFactor } from "./estimates/index.ts";

/** The export that stopped: which session, into which export folder, with which settings asked for. */
interface StoppedSessionExport {
  store: ProjectStore;
  sessionId: string;
  targetExportFolder: string;
  /** The project's defaults, or them with a one-off deviation. */
  chosenSettings: ExportSettings;
}

/**
 * How much space is missing for an export that stopped for lack of it, in bytes.
 *
 * @param exportFiles The files of the export with their state when it stopped.
 * @returns null if the error is about something else, or if nothing useful can be said.
 */
export async function getMissingBytes(
  error: FeldspurError,
  { store, sessionId, targetExportFolder, chosenSettings }: StoppedSessionExport,
  exportFiles: readonly ExportFileProgress[],
): Promise<number | null> {
  if (error.code !== "media/write-check.diskFull") return getMissingBytesNamedInError(error);
  // The disk filled up although the check before had found enough. Now that the unfinished montage video is gone, the
  // same check says what it would still need.
  const isMontageVideoOpen = exportFiles.some(
    (exportFile) => exportFile.exportFileKind === "montageVideo" && !isExportFileInFolder(exportFile),
  );
  if (!isMontageVideoOpen) return null;
  try {
    const settings = getExportSettings(store, sessionId, chosenSettings);
    const spaceNeeds = await getMontageVideoSpaceNeeds(
      createSessionTranscriptForExport(store, sessionId, settings),
      targetExportFolder,
      {
        format: getMontageFormat(settings),
        deviceTracks: settings.deviceTracks,
        cacheFolder: join(getMontageCacheRoot(), sessionId),
        sizeFactor: getLearnedPictureSizeFactor(settings.videoQuality),
      },
    );
    await ensureSpace(spaceNeeds);
    return null;
  } catch (spaceError) {
    return getMissingBytesNamedInError(toFeldspurError(spaceError, "main/export"));
  }
}

/** How much space `media/export.notEnoughSpace` says is missing, in bytes; null for any other error. */
function getMissingBytesNamedInError(error: FeldspurError): number | null {
  if (error.code !== "media/export.notEnoughSpace") return null;
  const { missingBytes } = error.params as { missingBytes?: unknown };
  return typeof missingBytes === "number" ? missingBytes : null;
}
