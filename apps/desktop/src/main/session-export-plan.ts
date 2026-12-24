/**
 * What the next export of a session into a folder does (`planSessionExport`): the same plan for the room “Ausgabe”
 * (`session-export-overview.ts`), for the export itself (`export.ts`) and for its share of an export of all sessions
 * (`project-export.ts`), so that what the room announces is what happens. Read-only.
 */
import type { ExportSettings, ProjectStore } from "@feldspur/core";
import {
  createSessionTranscriptForExport,
  getBaseName,
  planExportFiles,
  type PlannedExportFile,
  type SessionTranscript,
} from "@feldspur/media";
import { findExportRecordInFolder, getSessionExportDir } from "./export-folder.ts";
import { getExportSettings } from "./export-settings.ts";
import { getExportWorkload, type ExportWorkload } from "./export-workload.ts";
import { getExpectedOriginalStates } from "./originals.ts";

/** What the next export of a session does. */
export interface SessionExportPlan {
  /** The settings as they determine the result of this session (`getExportSettings`). */
  settings: ExportSettings;
  sessionTranscript: SessionTranscript;
  /** The session's folder in the export folder; null while no export folder is chosen. */
  sessionExportDir: string | null;
  plannedExportFiles: PlannedExportFile[];
  exportWorkload: ExportWorkload;
}

/**
 * Works out the next export of a session.
 *
 * @param options.chosenSettings The project's defaults, or them with a one-off deviation.
 * @param options.targetExportDir The export folder; null while none is chosen.
 * @param options.rewriteAll Also what could be kept is written.
 */
export function planSessionExport(
  store: ProjectStore,
  sessionId: string,
  options: { chosenSettings: ExportSettings; targetExportDir: string | null; rewriteAll?: boolean },
): SessionExportPlan {
  const settings = getExportSettings(store, sessionId, options.chosenSettings);
  const sessionTranscript = createSessionTranscriptForExport(store, sessionId, settings);
  const { targetExportDir } = options;
  const sessionExportDir =
    targetExportDir === null
      ? null
      : getSessionExportDir(store, sessionId, targetExportDir, getBaseName(store, sessionTranscript));
  const plannedExportFiles = planExportFiles(store, sessionId, {
    settings,
    lastExport:
      targetExportDir === null || sessionExportDir === null
        ? null
        : findExportRecordInFolder(store, sessionId, {
            exportDir: targetExportDir,
            getSessionExportDir: () => sessionExportDir,
          }),
    sessionExportDir,
    sessionTranscript,
    originalStates: getExpectedOriginalStates(sessionTranscript.input.sources),
  });
  return {
    settings,
    sessionTranscript,
    sessionExportDir,
    plannedExportFiles,
    exportWorkload: getExportWorkload(sessionTranscript, settings, plannedExportFiles, options.rewriteAll),
  };
}
