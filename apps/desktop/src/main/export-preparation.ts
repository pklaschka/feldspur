/**
 * The steps of an export before anything is written (`runExport` in `export.ts`): check the originals, then measure
 * missing volume levels. Either can end the export: a cancel, or findings of the check for the person to decide on.
 */
import type { ProjectStore } from "@feldspur/core";
import { getSessionAppliedVolumes } from "@feldspur/media";
import type { ExportChoices, ExportRunResult } from "./export-choices.ts";
import { checkOriginals } from "./originals.ts";
import { throttleProgress, type ExportProgressReporter } from "./export-progress.ts";

/** Runs one step before writing; a cancel during it ends the export as cancelled. */
async function runUnlessCancelled<T>(signal: AbortSignal, step: Promise<T>): Promise<T | null> {
  try {
    return await step;
  } catch (error) {
    if (signal.aborted) return null;
    throw error;
  }
}

/**
 * The steps before writing: check the originals, then measure missing volume levels.
 *
 * @returns what ends the export before writing (cancelled, or findings of the check for the person to decide on), or
 *   null if the files may be written.
 */
export async function prepareExport(
  store: ProjectStore,
  sessionId: string,
  parentDir: string,
  exportOptions: { options: ExportChoices & { acceptOriginals?: boolean }; signal: AbortSignal },
  progress: ExportProgressReporter,
): Promise<ExportRunResult | null> {
  const { options, signal } = exportOptions;
  // First step of the export, only after the folder has been chosen (issue #116): check originals with a checksum.
  // For large sessions this takes minutes; the app remembers files already checked. If the check finds something,
  // the person decides; the chosen folder comes back too, so that “Trotzdem ausgeben” (export anyway) does not ask
  // again.
  const reportCheckedBytes = throttleProgress((done, total) => progress.reportStep("originalsCheck", done, total));
  const originalsCheck = await runUnlessCancelled(
    signal,
    checkOriginals(store, sessionId, { video: options.video, signal, onBytes: reportCheckedBytes }),
  );
  if (!originalsCheck) return { cancelled: true, exportFiles: [] };
  if (originalsCheck.blocking.length || (originalsCheck.warnings.length && !options.acceptOriginals))
    return { originals: originalsCheck, parentDir };
  // Measure missing volume levels first: they are part of the export's state (loudness in the video, companion log).
  // Measured only during the export, a fresh export would immediately show as “Veraltet” (stale).
  const volumeLevelsMeasured = await runUnlessCancelled(
    signal,
    getSessionAppliedVolumes(store, sessionId, {
      measureMissing: options.video,
      signal,
      onProgress: (done, total) => progress.reportStep("volumeLevelMeasurement", done, total),
    }).then(() => true),
  );
  return volumeLevelsMeasured ? null : { cancelled: true, exportFiles: [] };
}
