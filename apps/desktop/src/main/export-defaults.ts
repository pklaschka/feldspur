/**
 * What the project exports by default (= „Vorgaben für die Ausgabe“, `ExportDefaults`): read by everything that exports
 * or compares an export, changed via `ipc/export.ts` as an undo step. Stored in the project file (`project_meta`), so
 * the defaults travel with the project and hold for all of its sessions.
 */
import { ExportDefaults, type ProjectStore } from "@feldspur/core";
import { toValidMontageFormat } from "@feldspur/media";

/** Key in `project_meta` under which the defaults are stored, as JSON. Migration 31 writes it too. */
const EXPORT_DEFAULTS_KEY = "export_defaults";

/** The stored defaults as they stand in the project file; empty without (readable) ones. */
function getStoredExportDefaults(store: ProjectStore): Record<string, unknown> {
  const storedJson = store.getMeta(EXPORT_DEFAULTS_KEY);
  if (!storedJson) return {};
  try {
    const storedDefaults: unknown = JSON.parse(storedJson);
    return storedDefaults && typeof storedDefaults === "object" ? { ...storedDefaults } : {};
  } catch {
    return {};
  }
}

/**
 * Stored or passed values as valid defaults: every part that is missing or not valid is as in a new project, the others
 * stay. The viewer plays the montage video, so without the video there is none.
 */
function toValidExportDefaults(given: Record<string, unknown>): ExportDefaults {
  const validParts = Object.entries(ExportDefaults.shape).flatMap(([key, partSchema]) => {
    const parsedPart = partSchema.safeParse(given[key]);
    return parsedPart.success ? [[key, parsedPart.data] as const] : [];
  });
  const exportDefaults = ExportDefaults.parse(Object.fromEntries(validParts));
  // The schema accepts any height and frame rate; only some can be chosen.
  const montageFormat = toValidMontageFormat({
    height: exportDefaults.videoHeight,
    fps: exportDefaults.videoFps,
    quality: exportDefaults.videoQuality,
  });
  return {
    ...exportDefaults,
    videoHeight: montageFormat.height,
    videoFps: montageFormat.fps,
    videoQuality: montageFormat.quality,
    viewer: exportDefaults.viewer && exportDefaults.video,
  };
}

/** The defaults of this project; whatever is not stored or not valid is as in a new project. */
export function getExportDefaults(store: ProjectStore): ExportDefaults {
  return toValidExportDefaults(getStoredExportDefaults(store));
}

/**
 * Changes the defaults of this project. Call it inside an undo step; without a real change nothing is written, so no
 * step arises.
 *
 * Montage video and viewer depend on each other: switching the video off takes the viewer with it, choosing the viewer
 * alone also chooses the video.
 *
 * @returns The defaults after the change.
 */
export function setExportDefaults(store: ProjectStore, patch: Partial<ExportDefaults>): ExportDefaults {
  const exportDefaults = getExportDefaults(store);
  const changedDefaults = toValidExportDefaults({
    ...exportDefaults,
    ...(patch.viewer ? { video: true } : {}),
    ...patch,
  });
  const changedJson = JSON.stringify(changedDefaults);
  if (changedJson !== JSON.stringify(exportDefaults)) store.setMeta(EXPORT_DEFAULTS_KEY, changedJson);
  return changedDefaults;
}
