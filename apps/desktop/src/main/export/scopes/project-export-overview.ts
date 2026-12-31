/**
 * What the dialog “Alle Einsätze ausgeben” (export all sessions) shows before it starts (`getProjectExportOverview`):
 * the export folder, and for each session whether it needs exporting, how large and how long. Read-only.
 */
import type { FieldSession, ProjectStore } from "@feldspur/core";
import type {
  ProjectExportState,
  ProjectExportOverview,
  SessionInProjectExportOverview,
} from "../../../shared/api/index.ts";
import { getExportFolderReadiness } from "../export-folder.ts";
import { getSessionExportSummary } from "../export-settings.ts";
import { findNothingToExportReason, getNextSessionExport, type NextSessionExport } from "./session-export-overview.ts";
import { getProjectExportDefaults } from "../project-export-defaults.ts";
import { estimateExportDurationMs } from "../estimates/index.ts";

/** What the dialog “Alle Einsätze ausgeben” shows before it starts: every session of the project, by date. */
export function getProjectExportOverview(store: ProjectStore): ProjectExportOverview {
  const { exportFolder } = getProjectExportDefaults(store);
  return {
    exportFolder,
    exportFolderReadiness: getExportFolderReadiness(exportFolder),
    sessions: store
      .listSessions()
      .toSorted((a, b) => a.date.localeCompare(b.date) || a.title.localeCompare(b.title))
      .map((session) => getSessionInProjectExportOverview(store, session)),
  };
}

/** One session in the dialog. */
function getSessionInProjectExportOverview(store: ProjectStore, session: FieldSession): SessionInProjectExportOverview {
  const { exportFolder } = getProjectExportDefaults(store);
  const nextSessionExport = getNextSessionExport(store, session.id, exportFolder);
  const nothingToExportReason = findNothingToExportReason(store, session.id, nextSessionExport.sessionTranscript);
  const isEmpty = nothingToExportReason !== null;
  const getExportState = (): ProjectExportState => {
    if (isEmpty) return "empty";
    const { exported } = getSessionExportSummary(store, session.id).methodsSummary;
    // While no export folder is chosen, starting asks for one, and into that one even a current export is written.
    if (exported === "none" || (exported === "current" && !exportFolder)) return "never";
    return exported === "current" ? "current" : "stale";
  };
  return {
    sessionId: session.id,
    title: session.title,
    plainDateString: nextSessionExport.sessionTranscript.header.isDateUnknown ? null : session.date,
    exportState: getExportState(),
    nothingToExportReason,
    sizeBytes: isEmpty ? null : estimateExportBytes(nextSessionExport),
    deletedSizeBytes: isEmpty ? null : getDeletedBytes(nextSessionExport),
    exportDurationMs: isEmpty ? null : estimateExportDurationMs(nextSessionExport.exportWorkload),
  };
}

/**
 * Estimated size of an export: montage video and copies of the originals, as far as they are chosen.
 *
 * @returns null if neither is: the small files alone are not estimated.
 */
function estimateExportBytes({ exportSettings, montageVideoBytes, originalsBytes }: NextSessionExport): number | null {
  if (!exportSettings.video && !exportSettings.originals) return null;
  return (exportSettings.video ? montageVideoBytes : 0) + (exportSettings.originals ? originalsBytes : 0);
}

/** Size of what the export deletes from the session's folder; null if it deletes nothing. */
function getDeletedBytes({ plannedExportFiles }: NextSessionExport): number | null {
  const deletedFiles = plannedExportFiles.filter(({ nextAction }) => nextAction === "remove");
  if (deletedFiles.length === 0) return null;
  return deletedFiles.reduce((byteSum, { sizeBytes }) => byteSum + (sizeBytes ?? 0), 0);
}
