/** Words on how “Alle Einsätze ausgeben” ended, shared by the dialog over the overview and the message elsewhere. */
import type { MessageDescriptor } from "@lingui/core";
import { msg } from "@lingui/core/macro";
import type { ProjectExportOutcome } from "../../shared/api.ts";

/** Whether the export folder could not be used at all, so that no session was begun. */
export const isNotBegun = ({ exportDirError, sessions }: ProjectExportOutcome): boolean =>
  exportDirError !== null && sessions.every(({ outcome }) => outcome === "pending");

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
  if (projectExportOutcome.exportDirError)
    return msg({
      comment: "Heading of a dialog, and a message: all sessions are exported, but not the readme they share",
      message: "Die gemeinsame LIESMICH fehlt",
    });
  return msg({
    comment: "Heading of a dialog, and a message: the export of all sessions ended before all were written",
    message: "Nicht alle Einsätze sind fertig geworden",
  });
}
