/**
 * What the project exports by default (= „Vorgaben für die Ausgabe“, `ProjectExportDefaults`): read by everything that
 * exports or compares an export, changed via `ipc/export.ts` as an undo step. Stored in the project file
 * (`project_meta`), so the defaults travel with the project and hold for all of its sessions.
 */
import { ProjectExportDefaults, type ProjectStore } from "@feldspur/core";
import { toValidMontageFormat } from "@feldspur/media";

/** Key in `project_meta` under which the defaults are stored, as JSON. Migration 31 writes it too. */
const PROJECT_EXPORT_DEFAULTS_KEY = "export_defaults";

/**
 * Changes the defaults of this project. Call it inside an undo step; without a real change nothing is written, so no
 * step arises.
 *
 * Montage video and viewer depend on each other: switching the video off takes the viewer with it, choosing the viewer
 * alone also chooses the video.
 *
 * @returns The defaults after the change.
 */
export function setProjectExportDefaults(
  store: ProjectStore,
  patch: Partial<ProjectExportDefaults>,
): ProjectExportDefaults {
  const projectExportDefaults = getProjectExportDefaults(store);
  const changedDefaults = toValidProjectExportDefaults({
    ...projectExportDefaults,
    ...(patch.viewer ? { video: true } : {}),
    ...patch,
  });
  const changedJson = JSON.stringify(changedDefaults);
  if (changedJson !== JSON.stringify(projectExportDefaults)) store.setMeta(PROJECT_EXPORT_DEFAULTS_KEY, changedJson);
  return changedDefaults;
}

/** The defaults of this project; whatever is not stored or not valid is as in a new project. */
export function getProjectExportDefaults(store: ProjectStore): ProjectExportDefaults {
  return toValidProjectExportDefaults(getStoredProjectExportDefaults(store));
}

/** The stored defaults as they stand in the project file; empty without (readable) ones. */
function getStoredProjectExportDefaults(store: ProjectStore): Record<string, unknown> {
  const storedJson = store.getMeta(PROJECT_EXPORT_DEFAULTS_KEY);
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
function toValidProjectExportDefaults(given: Record<string, unknown>): ProjectExportDefaults {
  const validParts = Object.entries(ProjectExportDefaults.shape).flatMap(([key, partSchema]) => {
    const parsedPart = partSchema.safeParse(given[key]);
    return parsedPart.success ? [[key, parsedPart.data] as const] : [];
  });
  const projectExportDefaults = ProjectExportDefaults.parse(Object.fromEntries(validParts));
  // The schema accepts any height and frame rate; only some can be chosen.
  const montageFormat = toValidMontageFormat({
    height: projectExportDefaults.videoHeight,
    fps: projectExportDefaults.videoFps,
    quality: projectExportDefaults.videoQuality,
  });
  return {
    ...projectExportDefaults,
    videoHeight: montageFormat.height,
    videoFps: montageFormat.fps,
    videoQuality: montageFormat.quality,
    viewer: projectExportDefaults.viewer && projectExportDefaults.video,
  };
}
