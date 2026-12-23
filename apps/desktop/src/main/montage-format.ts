/**
 * Resolution and frame rate of the montage video per project (issue #250). Stored in the project file (`project_meta`)
 * so they travel with the project and the export is the same on every machine.
 *
 * Read by `export-preview.ts` (size estimate), `export-settings.ts` and `export-defaults.ts`; nothing in the UI writes it
 * any more, because it belongs to the defaults of the export (`setExportDefaults`). The selectable values live in `packages/media/src/layout.ts`.
 */
import type { ProjectStore } from "@feldspur/core";
import { toValidMontageFormat, type MontageFormat } from "@feldspur/media";

/** Key in `project_meta` under which the format is stored. */
const FORMAT_KEY = "montage_format";

/** Montage video format for this project; without a (valid) entry the default, 1280 × 720 at 25 frames/s. */
export function getProjectFormat(store: ProjectStore): MontageFormat {
  const storedJson = store.getMeta(FORMAT_KEY);
  try {
    return toValidMontageFormat(storedJson ? JSON.parse(storedJson) : null);
  } catch {
    return toValidMontageFormat(null);
  }
}

/**
 * Store the format in the project. A height or frame rate that is not one of the selectable values is replaced by the
 * default first, so the project file only ever holds a valid format.
 */
export function setProjectFormat(store: ProjectStore, format: MontageFormat): void {
  const validFormat = toValidMontageFormat(format);
  store.setMeta(FORMAT_KEY, JSON.stringify({ height: validFormat.height, fps: validFormat.fps }));
}
