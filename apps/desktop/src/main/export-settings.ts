/**
 * The settings of an export and how they compare with the last one: what the project's defaults mean for one session
 * (`getExportSettings`), whether its last export is still current (`getExportStatus`) and the key figures per session
 * for the project overview (`getOverviewSessions`). Read-only; the export itself runs in `export.ts`.
 */
import { ExportSettings, type MontageMode, type ProjectStore } from "@feldspur/core";
import {
  compareExport,
  getExportFingerprint,
  getMethodsSummary,
  getSessionTranscriptOptions,
  toValidMontageFormat,
  type ExportStatus,
  type MontageFormat,
  type SessionTranscript,
} from "@feldspur/media";
import type { OverviewSession } from "../shared/api.ts";
import { getChangeLogReasons } from "./stale-export-reasons.ts";
import { getProjectExportDefaults } from "./project-export-defaults.ts";

/** The format that an export with these settings renders. */
export const getMontageFormat = (settings: ExportSettings): MontageFormat =>
  toValidMontageFormat({ height: settings.videoHeight, fps: settings.videoFps, quality: settings.videoQuality });

/** The kind of montage these settings ask for; a session without episodes stays in real time all the same. */
export const getChosenMontageMode = (settings: Pick<ExportSettings, "realtime">): MontageMode =>
  settings.realtime ? "realtime" : "episodes";

/**
 * Settings as they determine the result of one session: episode cut only if the session forms episodes, audio tracks
 * and viewer only with a montage video.
 *
 * @param chosenSettings The project's defaults, or them with a one-off deviation; anything beyond `ExportSettings`
 *   (export folder, language) is left out.
 */
export function getExportSettings(
  store: ProjectStore,
  sessionId: string,
  chosenSettings: ExportSettings = getProjectExportDefaults(store),
): ExportSettings {
  const settings = ExportSettings.parse(chosenSettings);
  const montageFormat = getMontageFormat(settings);
  return {
    ...settings,
    realtime: getSessionTranscriptOptions(store, sessionId, getChosenMontageMode(settings)).montageMode === "realtime",
    // Without video there are no audio tracks: then the setting does not matter.
    deviceTracks: settings.video && settings.deviceTracks,
    // The viewer belongs to the video.
    viewer: settings.video && settings.viewer,
    videoHeight: montageFormat.height,
    videoFps: montageFormat.fps,
    videoQuality: montageFormat.quality,
  };
}

/**
 * The session's last export compared with the session and the project's defaults as they are now; null if it has never
 * been exported. That the content changed is said with the steps of the change log, where they explain it.
 *
 * @param sessionTranscript The session as an export with these settings tells it, if the caller has it already.
 */
export function getExportStatus(
  store: ProjectStore,
  sessionId: string,
  sessionTranscript?: SessionTranscript,
): ExportStatus | null {
  const lastExport = store.getExportRecord(sessionId);
  if (!lastExport) return null;
  const settings = getExportSettings(store, sessionId);
  const exportStatus = compareExport(
    store,
    lastExport,
    settings,
    getExportFingerprint(store, sessionId, settings, sessionTranscript),
  );
  return {
    ...exportStatus,
    staleReasons: exportStatus.staleReasons.flatMap((staleReason) => {
      if (staleReason.kind !== "contentChanged") return [staleReason];
      const changeLogReasons = getChangeLogReasons(store, sessionId, lastExport);
      return changeLogReasons.length ? changeLogReasons : [staleReason];
    }),
  };
}

/**
 * Project overview (issue #203): per session the key figures and its state. The numbers describe the state in the
 * project. The comparison is with the last export in its own settings: “stale” means something in the session has
 * changed since. A session without an export is described as the project's defaults would export it.
 */
export function getOverviewSessions(store: ProjectStore): OverviewSession[] {
  return store.listSessions().map((session) => {
    const settings = store.getExportRecord(session.id)?.options ?? getExportSettings(store, session.id);
    return { ...getMethodsSummary(store, session.id, settings), place: session.place ?? "" };
  });
}
