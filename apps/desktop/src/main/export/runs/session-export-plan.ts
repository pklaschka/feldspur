/**
 * What the next export of a session into a folder does (`planSessionExport`): the same plan for the room “Ausgabe”
 * (`session-export-overview.ts`), for the export itself (`session-export.ts`) and for its share of an export of all
 * sessions (`project-export.ts`), so that what the room announces is what happens. Read-only.
 */
import type { ExportSettings, ProjectStore } from "@feldspur/core";
import {
  createSessionTranscriptForExport,
  getBaseName,
  planExportFiles,
  type PlannedExportFile,
  type SessionTranscript,
} from "@feldspur/media";
import { findExportRecordInFolder, getSessionExportFolder } from "../export-folder.ts";
import { getExportSettings } from "../export-settings.ts";
import { getExportWorkload, type ExportWorkload } from "../export-workload.ts";
import { getExpectedOriginalStates } from "../../project/originals.ts";

/** What the next export of a session does. */
export interface SessionExportPlan {
  /** The settings as they determine the result of this session (`getExportSettings`). */
  exportSettings: ExportSettings;
  sessionTranscript: SessionTranscript;
  /** The session's folder in the export folder; null while no export folder is chosen. */
  sessionExportFolder: string | null;
  plannedExportFiles: PlannedExportFile[];
  exportWorkload: ExportWorkload;
}

/**
 * Works out the next export of a session.
 *
 * @param options.chosenSettings The project's defaults, or them with a one-off deviation.
 * @param options.targetExportFolder The export folder; null while none is chosen.
 * @param options.rewriteAll Also what could be kept is written.
 */
export function planSessionExport(
  store: ProjectStore,
  sessionId: string,
  options: { chosenSettings: ExportSettings; targetExportFolder: string | null; rewriteAll?: boolean },
): SessionExportPlan {
  const exportSettings = getExportSettings(store, sessionId, options.chosenSettings);
  const sessionTranscript = createSessionTranscriptForExport(store, sessionId, exportSettings);
  const { targetExportFolder } = options;
  const sessionExportFolder =
    targetExportFolder === null
      ? null
      : getSessionExportFolder(store, sessionId, targetExportFolder, getBaseName(store, sessionTranscript));
  const plannedExportFiles = planExportFiles(store, sessionId, {
    exportSettings,
    lastExport:
      targetExportFolder === null || sessionExportFolder === null
        ? null
        : findExportRecordInFolder(store, sessionId, {
            exportFolder: targetExportFolder,
            getSessionExportFolder: () => sessionExportFolder,
          }),
    sessionExportFolder,
    sessionTranscript,
    originalStates: getExpectedOriginalStates(sessionTranscript.timelineInput.sources),
  });
  return {
    exportSettings,
    sessionTranscript,
    sessionExportFolder,
    plannedExportFiles,
    exportWorkload: getExportWorkload(sessionTranscript, exportSettings, plannedExportFiles, options.rewriteAll),
  };
}
