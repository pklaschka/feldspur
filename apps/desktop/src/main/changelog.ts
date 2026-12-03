/**
 * Change log as CSV: one row per changed field, like the companion log (= „Begleitprotokoll“) with semicolons and a
 * BOM, so that Excel and LibreOffice read umlauts correctly. Without Electron, so it can be tested directly.
 *
 * Two users: “Änderungsprotokoll speichern” (save change log) for the whole project (`ipc/project.ts`) and the file
 * `…_Aenderungsprotokoll.csv` in a session's output folder (`export.ts`). The file shares its German labels with the
 * display in the UI (`apps/desktop/src/shared/changelog.ts`).
 */
import type { ChangeEntry, ChangeStep, History } from "@feldspur/core";
import { excelCsv } from "@feldspur/media/csv";
import { decisionText, fieldChanges, OP_LABEL, stepLabel, TABLE_LABEL } from "../shared/changelog.ts";

/** Steps as table rows (columns as in `HEAD`); a change without a changed field gets a row without a field. */
function changeLogRows(steps: ChangeStep[]): unknown[][] {
  const rows: unknown[][] = [];
  // Oldest first: that is how one reads a log.
  for (const s of steps.toReversed()) {
    for (const c of s.changes) {
      const fields = fieldChanges(c);
      const base = [s.at, s.step, stepLabel(s), TABLE_LABEL[c.table] ?? c.table, OP_LABEL[c.op], c.rowKey];
      if (!fields.length) rows.push([...base, "", "", ""]);
      // Decisions in readable form instead of JSON (the raw value is in the project file).
      const show = (field: string, v: unknown) => (field === "decision" && v !== null ? decisionText(v) : v);
      for (const f of fields) rows.push([...base, f.field, show(f.field, f.before), show(f.field, f.after)]);
    }
  }
  return rows;
}

/** All steps of the log, newest first. */
function allSteps(history: History): ChangeStep[] {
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
export function changeLogCsv(history: History): string {
  return excelCsv([HEAD, ...changeLogRows(allSteps(history))]);
}

/**
 * Only the changes that concern a session (issue #204): the session itself, everything with its session_id and
 * everything on its sources (including ones deleted since). Project-wide things such as persons stay out, so that a
 * session's output folder reveals nothing about other sessions.
 */
function sessionSteps(steps: ChangeStep[], sessionId: string, sourceIds: Iterable<string> = []): ChangeStep[] {
  const val = (c: ChangeEntry, k: string) => c.after?.[k] ?? c.before?.[k];
  const sources = new Set(sourceIds);
  for (const s of steps)
    for (const c of s.changes) if (c.table === "sources" && val(c, "session_id") === sessionId) sources.add(c.rowKey);
  const mine = (c: ChangeEntry) =>
    c.table === "sessions"
      ? c.rowKey === sessionId
      : val(c, "session_id") === sessionId ||
        ["source_id", "a_source_id", "b_source_id"].some((k) => sources.has(String(val(c, k))));
  return steps.map((s) => ({ ...s, changes: s.changes.filter(mine) })).filter((s) => s.changes.length > 0);
}

/** Change log of a session for its output folder. */
export function sessionChangeLogCsv(history: History, sessionId: string, sourceIds: Iterable<string> = []): string {
  return excelCsv([HEAD, ...changeLogRows(sessionSteps(allSteps(history), sessionId, sourceIds))]);
}
