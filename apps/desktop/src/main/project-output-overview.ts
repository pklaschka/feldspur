/**
 * What the dialog “Alle Einsätze ausgeben” (export all sessions) shows before it starts (`getProjectOutputOverview`):
 * the output folder, and for each session whether it needs exporting, how large and how long. Read-only.
 */
import type { FieldSession, ProjectStore } from "@feldspur/core";
import type { ProjectExportState, ProjectOutputOverview, ProjectOutputSession } from "../shared/api.ts";
import { getExportDefaults } from "./export-defaults.ts";
import { getOutputDirState } from "./export-folder.ts";
import { estimateExportDurationMs } from "./export-workload.ts";
import { getExportInFolder } from "./project-export-folder.ts";
import { getNextSessionExport, type NextSessionExport } from "./session-output-overview.ts";

/**
 * Estimated size of an export: montage video and copies of the originals, as far as they are chosen.
 *
 * @returns null if neither is: the small files alone are not estimated.
 */
function estimateExportBytes({ settings, montageVideoBytes, originalsBytes }: NextSessionExport): number | null {
  if (!settings.video && !settings.originals) return null;
  return (settings.video ? montageVideoBytes : 0) + (settings.originals ? originalsBytes : 0);
}

/** One session in the dialog. */
function getProjectOutputSession(store: ProjectStore, session: FieldSession): ProjectOutputSession {
  const nextSessionExport = getNextSessionExport(store, session.id);
  const { outputDir, ...settings } = getExportDefaults(store);
  const isEmpty = nextSessionExport.sessionTranscript.plan.durationMs <= 0;
  const getExportState = (): ProjectExportState => {
    if (isEmpty) return "empty";
    if (!store.getExportRecord(session.id)) return "never";
    return outputDir && getExportInFolder(store, session, outputDir, settings).sessionInFolder ? "current" : "stale";
  };
  return {
    sessionId: session.id,
    title: session.title,
    plainDateString: session.date,
    exportState: getExportState(),
    sizeBytes: isEmpty ? null : estimateExportBytes(nextSessionExport),
    exportDurationMs: isEmpty ? null : estimateExportDurationMs(nextSessionExport.exportWorkload),
  };
}

/** What the dialog “Alle Einsätze ausgeben” shows before it starts: every session of the project, by date. */
export function getProjectOutputOverview(store: ProjectStore): ProjectOutputOverview {
  const { outputDir } = getExportDefaults(store);
  return {
    outputDir,
    outputDirState: getOutputDirState(outputDir),
    sessions: store
      .listSessions()
      .toSorted((a, b) => a.date.localeCompare(b.date) || a.title.localeCompare(b.title))
      .map((session) => getProjectOutputSession(store, session)),
  };
}
