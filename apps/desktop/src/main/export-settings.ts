/**
 * The settings of an export and how they compare with the last one: what the choices for an export mean for the result
 * (`getExportSettings`), whether the last export is still current (`getExportStatus`) and the key figures per session
 * for the project overview (`getOverviewSessions`). Read-only; the export itself runs in `export.ts`.
 */
import type { ExportSettings, MontageMode, ProjectStore } from "@feldspur/core";
import {
  compareExport,
  getMethodsSummary,
  toValidMontageFormat,
  type ExportStatus,
  type MontageFormat,
} from "@feldspur/media";
import type { ExportChoices, OverviewSession } from "../shared/api.ts";
import { getProjectFormat } from "./montage-format.ts";

/** The format that an export with these settings renders. */
export const getMontageFormat = (settings: ExportSettings): MontageFormat =>
  toValidMontageFormat({ height: settings.videoHeight, fps: settings.videoFps });

/**
 * How the montage of a session is made: cut by episodes only if the session forms episodes, otherwise in real time.
 *
 * @param montageMode The kind asked for; real time by default.
 * @returns The options `createSessionTranscript` takes.
 */
export function getExportMode(store: ProjectStore, sessionId: string, montageMode: MontageMode = "realtime") {
  const episodes = store.getSession(sessionId).episodes;
  return { montageMode: episodes ? montageMode : "realtime", episodes } as const;
}

/** The kind of montage an export choice names (`ExportChoices.realtime`): real time unless it was switched off. */
export const getChosenMontageMode = (options: Pick<ExportChoices, "realtime">): MontageMode =>
  options.realtime === false ? "episodes" : "realtime";

/** Settings as they determine the result (episode cut only if the session forms episodes). */
export function getExportSettings(store: ProjectStore, sessionId: string, options: ExportChoices): ExportSettings {
  // Without a value, the format chosen for the project applies.
  const projectFormat = getProjectFormat(store);
  const format = toValidMontageFormat({
    height: options.videoHeight ?? projectFormat.height,
    fps: options.videoFps ?? projectFormat.fps,
  });
  return {
    video: options.video,
    resolve: options.resolve === true,
    mixAudio: options.mixAudio !== false,
    realtime: getExportMode(store, sessionId, getChosenMontageMode(options)).montageMode === "realtime",
    // Without video there are no audio tracks: then the setting does not matter.
    deviceTracks: options.video && options.deviceTracks !== false,
    // The viewer belongs to the video.
    viewer: options.video && options.viewer !== false,
    readme: options.readme !== false,
    changeLog: options.changeLog !== false,
    manifest: options.manifest !== false,
    // On request (issue #206): without an explicit choice, no metadata goes into the folder.
    roCrate: options.roCrate === true,
    // Off by default (issue #208): the originals of a field day easily reach 40 GB.
    originals: options.originals === true,
    videoHeight: format.height,
    videoFps: format.fps,
  };
}

/** Last export of the session compared with the current state; null if it has never been exported. */
export function getExportStatus(store: ProjectStore, sessionId: string, options: ExportChoices): ExportStatus | null {
  const lastExport = store.getExportRecord(sessionId);
  return lastExport ? compareExport(store, lastExport, getExportSettings(store, sessionId, options)) : null;
}

/**
 * Project overview (issue #203): per session the key figures and its state. The numbers describe the state in the
 * project. The comparison is with the last export in its own settings: “stale” means something in the session has
 * changed since. A session without an export is described as it would be exported with a montage video.
 */
export function getOverviewSessions(store: ProjectStore): OverviewSession[] {
  return store.listSessions().map((session) => {
    const settings =
      store.getExportRecord(session.id)?.options ?? getExportSettings(store, session.id, { video: true });
    return { ...getMethodsSummary(store, session.id, settings), place: session.place ?? "" };
  });
}
