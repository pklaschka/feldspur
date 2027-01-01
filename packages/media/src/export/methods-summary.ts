/**
 * The numbers of a session as the project overview shows them: what went into it, what the export yields and whether the
 * last one is still current. The counting is done by `documents/methods-numbers.ts`.
 *
 * Context: the main process calls `getMethodsSummary` (`getOverviewSessions` in
 * `apps/desktop/src/main/export/export-settings.ts`), shown in `apps/desktop/src/renderer/project/overview/Metrics.tsx`.
 * The basis is always a freshly built session transcript (`SessionTranscript`); nothing is stored.
 */
import type { ExportRecord, ExportSettings, Id, ProjectStore } from "@feldspur/core";
import { isExportCurrent } from "./export-files.shared.ts";
import { getCalendarMarks } from "../dataset/index.shared.ts";
import { getPresentPersons, toPresentPerson } from "../present-persons.shared.ts";
import { createSessionTranscriptForExport } from "./export-settings.ts";
import { getMethodsNumbers, type MethodsSessionSummary } from "./documents/index.ts";
import { compareExport, getExportFingerprint } from "./last-export/index.ts";

/**
 * A session's numbers for the settings `settings` (as the export would use them), plus the comparison with the last
 * export (`compareExport` in `packages/media/src/export/last-export/export-state.ts`).
 *
 * @param exportRecord The export to compare; without it the session's last one, whichever folder it went into.
 */
export function getMethodsSummary(
  store: ProjectStore,
  sessionId: Id,
  settings: ExportSettings,
  exportRecord: ExportRecord | null = store.getExportRecord(sessionId),
): MethodsSessionSummary {
  const sessionTranscript = createSessionTranscriptForExport(store, sessionId, settings);
  const empty = sessionTranscript.plan.durationMs <= 0;
  const status =
    exportRecord && !empty
      ? compareExport(
          store,
          exportRecord,
          settings,
          getExportFingerprint(store, sessionId, settings, sessionTranscript),
        )
      : undefined;
  // Missing files weigh more than a changed state: then there is no export at all that could be cited.
  const exported = !status
    ? "none"
    : isExportCurrent(status)
      ? "current"
      : status.missingFileNames.length
        ? "missing"
        : "stale";
  return {
    sessionId,
    ...getMethodsNumbers(sessionTranscript, settings.video),
    exported,
    exportedAt: exportRecord && !empty ? exportRecord.exportedAt : null,
    presentPersons: getPresentPersons(store, sessionId).map(toPresentPerson),
    marks: getCalendarMarks(sessionTranscript),
  };
}
