/**
 * Words of “Alle Einsätze ausgeben” shared by the dialog before it, the one on how it ended and the message elsewhere.
 */
import type { MessageDescriptor } from "@lingui/core";
import { msg } from "@lingui/core/macro";
import type { NothingToExportReason, ProjectExportOutcome } from "../../../shared/api/index.ts";

/** Why a session has nothing to export, after its name. */
export const NOTHING_TO_EXPORT_TEXT = {
  // lingui-set comment="Dialogs that export all sessions, after a session's name: why it has nothing to export"
  noMaterial: msg`noch kein Material`,
  nothingTimed: msg`nichts hat eine Uhrzeit`,
  onlyContext: msg`nur Kontext, nichts auf der Zeitachse`,
  onlyPauses: msg`nichts gehört mehr zu einer Episode`,
  dateMissing: msg`noch kein Datum`,
  // lingui-reset
} as const satisfies Record<NothingToExportReason, MessageDescriptor>;

/** What the export of all sessions came to, in one line, untranslated. */
export function getProjectExportOutcomeTitle(projectExportOutcome: ProjectExportOutcome): MessageDescriptor {
  if (projectExportOutcome.isComplete)
    return msg({
      comment: "Heading of a dialog, and a message: the export of all sessions is done",
      message: "Alle Einsätze ausgegeben",
    });
  if (isNotBegun(projectExportOutcome))
    return msg({
      comment: "Heading of a dialog, and a message: the export of all sessions could not begin; why follows",
      message: "Die Ausgabe hat nicht begonnen",
    });
  // An error of the folder afterwards: only what stands on top of the sessions' folders is missing.
  if (projectExportOutcome.exportFolderError)
    return msg({
      comment: "Heading of a dialog, and a message: all sessions are exported, but not the readme they share",
      message: "Die gemeinsame LIESMICH fehlt",
    });
  return msg({
    comment: "Heading of a dialog, and a message: the export of all sessions ended before all were written",
    message: "Nicht alle Einsätze sind fertig geworden",
  });
}

/** Whether the export folder could not be used at all, so that no session was begun. */
export function isNotBegun({ exportFolderError, sessions }: ProjectExportOutcome): boolean {
  return exportFolderError !== null && sessions.every(({ outcome }) => outcome.outcomeKind === "pending");
}
