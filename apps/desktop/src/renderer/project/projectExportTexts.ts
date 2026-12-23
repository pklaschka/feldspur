/** Words on how “Alle Einsätze ausgeben” ended, shared by the dialog over the overview and the message elsewhere. */
import type { MessageDescriptor } from "@lingui/core";
import { msg } from "@lingui/core/macro";
import type { ProjectExportOutcome } from "../../shared/api.ts";

/** What the export of all sessions came to, in one line, untranslated. */
export const getProjectExportOutcomeTitle = ({ complete }: ProjectExportOutcome): MessageDescriptor =>
  complete
    ? msg({
        comment: "Heading of a dialog, and a message: the export of all sessions is done",
        message: "Alle Einsätze ausgegeben",
      })
    : msg({
        comment: "Heading of a dialog, and a message: the export of all sessions ended before all were written",
        message: "Nicht alle Einsätze sind fertig geworden",
      });
