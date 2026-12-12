/**
 * Change log as CSV: one row per changed field, like the companion log (= „Begleitprotokoll“) with semicolons and a
 * BOM, so that Excel and LibreOffice read umlauts correctly. Without Electron, so it can be tested directly.
 *
 * Two users: “Änderungsprotokoll speichern” (save change log) for the whole project (`ipc/project.ts`) and the file
 * `…_Aenderungsprotokoll.csv` in a session's output folder (`export.ts`). The file shares its German labels with the
 * display in the UI (`apps/desktop/src/shared/changelog.ts`).
 */
import type { ChangeEntry, ChangeStep, History } from "@feldspur/core";
import { formatExcelCsv } from "@feldspur/media/csv";
import { formatDecision, getFieldChanges, OP_LABEL, formatStepLabel, TABLE_LABEL } from "../shared/changelog.ts";

/** Steps as table rows (columns as in `HEAD`); a change without a changed field gets a row without a field. */
function toChangeLogRows(steps: ChangeStep[]): unknown[][] {
  const rows: unknown[][] = [];
  // Oldest first: that is how one reads a log.
  for (const step of steps.toReversed()) {
    for (const rowChange of step.changes) {
      const fields = getFieldChanges(rowChange);
      const base = [
        step.at,
        step.step,
        formatStepLabel(step),
        TABLE_LABEL[rowChange.table] ?? rowChange.table,
        OP_LABEL[rowChange.op],
        rowChange.rowKey,
      ];
      if (!fields.length) rows.push([...base, "", "", ""]);
      // Decisions in readable form instead of JSON (the raw value is in the project file).
      const show = (field: string, value: unknown) =>
        field === "decision" && value !== null ? formatDecision(value) : value;
      for (const fieldChange of fields)
        rows.push([
          ...base,
          fieldChange.field,
          show(fieldChange.field, fieldChange.before),
          show(fieldChange.field, fieldChange.after),
        ]);
    }
  }
  return rows;
}

/** All steps of the log, newest first. */
function getAllSteps(history: History): ChangeStep[] {
  const steps: ChangeStep[] = [];
  for (let before: number | undefined; ;) {
    const page = history.changeLog({ limit: 500, before });
    if (!page.length) break;
    steps.push(...page);
    before = page.at(-1)!.step;
  }
  return steps;
}

const HEAD = ["Zeit (UTC)", "Schritt", "Aktion", "Bereich", "Art", "Zeile", "Feld", "vorher", "nachher"];

/** Change log of the whole project, oldest steps first. */
export function formatChangeLogCsv(history: History): string {
  return formatExcelCsv([HEAD, ...toChangeLogRows(getAllSteps(history))]);
}

/**
 * Only the changes that concern a session (issue #204): the session itself, everything with its session_id and
 * everything on its sources (including ones deleted since). Project-wide things such as persons stay out, so that a
 * session's output folder reveals nothing about other sessions.
 */
function filterSessionSteps(steps: ChangeStep[], sessionId: string, sourceIds: Iterable<string> = []): ChangeStep[] {
  const getColumnValue = (change: ChangeEntry, column: string) => change.after?.[column] ?? change.before?.[column];
  const sources = new Set(sourceIds);
  for (const step of steps)
    for (const entry of step.changes)
      if (entry.table === "sources" && getColumnValue(entry, "session_id") === sessionId) sources.add(entry.rowKey);
  const concernsSession = (change: ChangeEntry) =>
    change.table === "sessions"
      ? change.rowKey === sessionId
      : getColumnValue(change, "session_id") === sessionId ||
        ["source_id", "a_source_id", "b_source_id"].some((k) => sources.has(String(getColumnValue(change, k))));
  return steps.map((s) => ({ ...s, changes: s.changes.filter(concernsSession) })).filter((s) => s.changes.length > 0);
}

/** Change log of a session for its output folder. */
export function formatSessionChangeLogCsv(
  history: History,
  sessionId: string,
  sourceIds: Iterable<string> = [],
): string {
  return formatExcelCsv([HEAD, ...toChangeLogRows(filterSessionSteps(getAllSteps(history), sessionId, sourceIds))]);
}
