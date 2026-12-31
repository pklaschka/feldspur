/**
 * The steps of an export before anything is written (`exportSessionInRun` in `session-export.ts`): check the originals,
 * then measure missing volume levels. The findings of the check can end the export; a cancel ends either step with the
 * error of the signal.
 */
import type { ProjectStore } from "@feldspur/core";
import { getSessionAppliedVolumes, type FileState } from "@feldspur/media";
import type { OriginalsCheck, OriginalsCheckCounts } from "../../shared/api/index.ts";
import type { ExportProgressReporter } from "./export-progress.ts";
import { checkOriginals } from "../originals/index.ts";

/** What the check of the originals found, in numbers, for the row “Originale geprüft”. */
export function countOriginalsCheck({ checks }: OriginalsCheck): OriginalsCheckCounts {
  const countState = (...states: FileState[]) => checks.filter((check) => states.includes(check.state)).length;
  return {
    unchangedCount: countState("ok"),
    missingCount: countState("missing", "unreadable"),
    changedCount: countState("changed"),
  };
}

/**
 * The steps before writing: check the originals, then measure missing volume levels.
 *
 * @param options.acceptOriginals Skip findings the export can go on with; missing required originals still stop it.
 * @returns What the check found, and whether the person has to decide on it first (`isHeld`); then nothing was measured.
 */
export async function prepareExport(
  store: ProjectStore,
  sessionId: string,
  options: { video: boolean; acceptOriginals: boolean; abortSignal: AbortSignal },
  progress: ExportProgressReporter,
): Promise<{ originalsCheck: OriginalsCheck; isHeld: boolean }> {
  const { video, acceptOriginals, abortSignal } = options;
  // First step of the export, only after the folder has been chosen (issue #116): check originals with a checksum.
  // For large sessions this takes minutes; the app remembers files already checked.
  const originalsCheck = await checkOriginals(store, sessionId, {
    video,
    abortSignal,
    onBytes: (done, total) => progress.reportStep("originalsCheck", done, total),
  });
  abortSignal.throwIfAborted();
  if (originalsCheck.blocking.length || (originalsCheck.warnings.length && !acceptOriginals))
    return { originalsCheck, isHeld: true };
  // Measure missing volume levels first: they are part of the export's state (loudness in the video, companion log).
  // Measured only during the export, a fresh export would immediately show as “Veraltet” (stale).
  await getSessionAppliedVolumes(store, sessionId, {
    measureMissing: video,
    abortSignal,
    onProgress: (done, total) => progress.reportStep("volumeLevelMeasurement", done, total),
  });
  abortSignal.throwIfAborted();
  return { originalsCheck, isHeld: false };
}
