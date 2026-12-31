/**
 * The settings of an export and how they compare with the last one: what the project's defaults mean for one session
 * (`getExportSettings`), whether its last export is still current (`getExportStatus`) and the key figures per session
 * for the project overview (`getOverviewSessions`). Read-only; the export itself runs in `session-export.ts`.
 */
import { ExportSettings, type ExportRecord, type ProjectStore } from "@feldspur/core";
import {
  compareExport,
  createSessionTranscriptForExport,
  getExportFingerprint,
  getMethodsSummary,
  getBaseName,
  getChosenMontageMode,
  getMontageFormat,
  getSessionTranscriptOptions,
  type ExportStatus,
  type MethodsSessionSummary,
  type SessionTranscript,
} from "@feldspur/media";
import type { OverviewSession } from "../../shared/api/index.ts";
import { findExportRecordInFolder, getSessionExportFolder } from "./export-folder.ts";
import { getChangeLogReasons } from "./stale-export-reasons.ts";
import { getProjectExportDefaults } from "./project-export-defaults.ts";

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
 * The session's last export as every place of the UI understands it: the one in the project's export folder, in the
 * folder where the next one goes if there are several (the session was renamed and back). While no export folder is
 * chosen, the last one at all.
 *
 * @param projectExportDefaults The project's defaults, or the export folder and settings of a running export.
 */
export function findLastExportRecord(
  store: ProjectStore,
  sessionId: string,
  projectExportDefaults: ExportSettings & { exportFolder: string | null } = getProjectExportDefaults(store),
): ExportRecord | null {
  const { exportFolder } = projectExportDefaults;
  if (exportFolder === null) return store.getExportRecord(sessionId);
  return findExportRecordInFolder(store, sessionId, {
    exportFolder,
    getSessionExportFolder: () => {
      const { realtime } = getExportSettings(store, sessionId, projectExportDefaults);
      const baseName = getBaseName(store, {
        timelineInput: { session: store.getSession(sessionId) },
        plan: { montageMode: realtime ? "realtime" : "episodes" },
      });
      return getSessionExportFolder(store, sessionId, exportFolder, baseName);
    },
  });
}

/**
 * An export of the session compared with the session and the project's defaults as they are now; null if there is none.
 * That the content changed is said with the steps of the change log, where they explain it.
 *
 * @param lastExport The export to compare, null for none; left out, it is the session's last one (`findLastExportRecord`).
 * @param givenSessionTranscript The session as an export with the defaults tells it; left out, it is made here, and a
 *   session that has nothing to export any more gives null: the list “Offen” then has nothing to say about its export.
 */
export function getExportStatus(
  store: ProjectStore,
  sessionId: string,
  lastExport: ExportRecord | null = findLastExportRecord(store, sessionId),
  givenSessionTranscript?: SessionTranscript,
): ExportStatus | null {
  if (!lastExport) return null;
  const settings = getExportSettings(store, sessionId);
  const sessionTranscript = givenSessionTranscript ?? createSessionTranscriptForExport(store, sessionId, settings);
  if (!givenSessionTranscript && sessionTranscript.plan.durationMs <= 0) return null;
  const exportStatus = compareExport(
    store,
    lastExport,
    settings,
    getExportFingerprint(store, sessionId, settings, sessionTranscript),
  );
  return {
    ...exportStatus,
    staleReasons: exportStatus.staleReasons.flatMap((staleReason) => {
      if (staleReason.staleReasonKind !== "contentChanged") return [staleReason];
      const changeLogReasons = getChangeLogReasons(store, sessionId, lastExport);
      return changeLogReasons.length ? changeLogReasons : [staleReason];
    }),
  };
}

/**
 * The key figures of a session as the next export would write it, and how its last export compares with that: the same
 * comparison for the overview, for “Alle Einsätze ausgeben” and for which sessions that then writes.
 *
 * @param projectExportDefaults The project's defaults, or the export folder and settings of a running export.
 */
export function getSessionExportSummary(
  store: ProjectStore,
  sessionId: string,
  projectExportDefaults: ExportSettings & { exportFolder: string | null } = getProjectExportDefaults(store),
): { methodsSummary: MethodsSessionSummary; lastExport: ExportRecord | null } {
  const lastExport = findLastExportRecord(store, sessionId, projectExportDefaults);
  const settings = getExportSettings(store, sessionId, projectExportDefaults);
  return { methodsSummary: getMethodsSummary(store, sessionId, settings, lastExport), lastExport };
}

/** Project overview (issue #203): per session the key figures and its state (`getSessionExportSummary`). */
export function getOverviewSessions(store: ProjectStore): OverviewSession[] {
  return store.listSessions().map((session) => ({
    ...getSessionExportSummary(store, session.id).methodsSummary,
    place: session.place ?? "",
  }));
}
