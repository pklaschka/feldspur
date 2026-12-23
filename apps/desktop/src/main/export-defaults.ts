/**
 * What the project exports by default (= „Vorgaben für die Ausgabe“, `ExportDefaults`): read by everything that exports
 * or compares an export, changed via `ipc/export.ts` as an undo step.
 *
 * So far only resolution and frame rate are stored in the project (`montage-format.ts`); everything else is the default
 * of a new project, and changing the defaults is not built yet.
 */
import { ExportDefaults, type ProjectStore } from "@feldspur/core";
import { createBugError } from "@feldspur/core/errors";
import { getProjectFormat } from "./montage-format.ts";

/** The defaults of this project; whatever is not stored or not valid is as in a new project. */
export function getExportDefaults(store: ProjectStore): ExportDefaults {
  const montageFormat = getProjectFormat(store);
  return ExportDefaults.parse({
    videoHeight: montageFormat.height,
    videoFps: montageFormat.fps,
    videoQuality: montageFormat.quality,
  });
}

/**
 * Changes the defaults of this project. Call it inside an undo step.
 *
 * @returns The defaults after the change.
 */
export function setExportDefaults(_store: ProjectStore, patch: Partial<ExportDefaults>): ExportDefaults {
  throw createBugError("main/export-defaults", `Storing defaults is not built yet: ${Object.keys(patch).join(", ")}`);
}
