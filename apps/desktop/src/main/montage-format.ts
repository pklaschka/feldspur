/**
 * Resolution and frame rate of the montage video per project (issue #250). Stored in the project file (`project_meta`)
 * so they travel with the project and the export is the same on every machine.
 *
 * Read by `export.ts` (preview, size estimate, export settings) and `view.ts` (`montageFormat` in the view); written
 * via `ipc/export.ts` as an undo step. The selectable values live in `packages/media/src/layout.ts`.
 */
import type { ProjectStore } from "@feldspur/core";
import { montageFormat, type MontageFormat } from "@feldspur/media";

/** Key in `project_meta` under which the format is stored. */
const FORMAT_KEY = "montage_format";

/** Montage video format for this project; without a (valid) entry the default, 1280 × 720 at 25 frames/s. */
export function projectFormat(store: ProjectStore): MontageFormat {
  const raw = store.getMeta(FORMAT_KEY);
  try {
    return montageFormat(raw ? JSON.parse(raw) : null);
  } catch {
    return montageFormat(null);
  }
}

/** Remember the format for the project; invalid parts fall back to the default. */
export function setProjectFormat(store: ProjectStore, format: MontageFormat): void {
  const checked = montageFormat(format);
  store.setMeta(FORMAT_KEY, JSON.stringify({ height: checked.height, fps: checked.fps }));
}
