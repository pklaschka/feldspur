/**
 * Undo and redo for a project file.
 *
 * Follows the proven pattern from the SQLite documentation (“Automatic Undo/Redo Using SQLite”): temporary triggers
 * write the inverse SQL statement of every change into a log. A step is the range of the log that one action produced.
 * On undo its statements run backwards; the triggers in turn log the inverse, and that becomes the step for redo.
 *
 * Everything lives in the TEMP schema: the project file does not change because of it, and after closing the history is
 * gone. Changes outside a step (collecting, audio analysis) clear the history, so an old step is never played back over
 * newer data. Cache tables do not count here.
 *
 * Besides that, the same class writes the permanent change log (table `change_log`): it lives in the project file, so
 * it is kept, and it is never played back.
 *
 * Who uses it: `ProjectStore` creates a `History` when opening (`packages/core/src/db/store.ts`). The main process
 * registers every modifying IPC call as a step via `undoable` (`apps/desktop/src/main/ipc/undoable.ts`); undo, redo and
 * the log reach the UI via `apps/desktop/src/main/ipc/project.ts` (`apps/desktop/src/renderer/project/changeLog/ChangeLog.tsx`).
 */
import type Database from "better-sqlite3";
import { createBugError } from "../errors.ts";
import {
  getGroupSql,
  groupInverseStatements,
  type InverseStatement,
  parseInverseStatement,
} from "./inverse-statements.ts";
import { getStepError } from "./save-failure.ts";

/** A logged change to one row. */
export interface ChangeEntry {
  table: string;
  op: "insert" | "update" | "delete";
  /** id of the row, otherwise its rowid. */
  rowKey: string;
  /** Columns before; null for "insert". */
  before: Record<string, unknown> | null;
  /** Columns after; null for "delete". */
  after: Record<string, unknown> | null;
}

/** A step in the permanent log: one action with all rows it changed. */
export interface ChangeStep {
  stepNumber: number;
  /** ISO time (UTC) of the first change. */
  at: string;
  /** Label of the action; null for changes without a label (collecting, audio analysis). */
  label: string | null;
  changes: ChangeEntry[];
}

/** State of the history for the “Rückgängig” (undo) and “Wiederholen” (redo) buttons. */
export interface HistoryState {
  /** Label of the step that would be undone next. */
  undo: string | null;
  /** Label of the step that would be redone next. */
  redo: string | null;
  /** Counts every newly recorded step; that is how the UI notices that something just happened. */
  serial: number;
}

/** A row the last step changed, with its columns (before or after, whichever exists). */
export interface TouchedRow {
  table: string;
  row: Record<string, unknown>;
}

/** A step in the history: label and its range in the log `temp.undolog` (seq from–to). */
interface HistoryStep {
  label: string;
  from: number;
  to: number;
}

/**
 * Tables that only hold intermediate results or the state of the last export. They are logged as well, but do not clear
 * the history and do not appear in the change log.
 */
const CACHE_TABLES = new Set(["audio_analysis", "export_records", "scan_page_counts"]);
/**
 * Columns that hold work state, by their table: how far somebody got, like a scroll position, not what they recorded.
 * A change to these columns alone is no step, does not clear the history and does not appear in the change log. Undoing
 * or redoing another change to the row leaves them as they are now; a row that comes back gets them back with it.
 */
const WORK_STATE_COLUMNS: Readonly<Record<string, readonly string[]>> = {
  transcript_lines: ["is_unread_import"],
};
/**
 * Columns whose value follows from other rows and is only stored to be at hand, by their table. Undo and redo take them
 * along like any other column, but the change log leaves them out: what they follow from is in it already.
 */
const DERIVED_COLUMNS: Readonly<Record<string, readonly string[]>> = {
  sessions: ["is_date_unknown"],
};
/** The permanent change log itself: never undone, never logged. */
const LOG_TABLE = "change_log";
/** Keep at most this many steps. */
const MAX_STEPS = 100;

/**
 * History of an open project file. The constructor creates temporary triggers for every table; new tables are therefore
 * included automatically.
 */
export class History {
  private undoStack: HistoryStep[] = [];
  private redoStack: HistoryStep[] = [];
  /** Last log row that belongs to a known step (or has already been checked). */
  private seen = 0;
  /** Siehe `HistoryState.serial`. */
  private serial = 0;
  private touched: TouchedRow[] = [];

  constructor(private readonly sqlite: Database.Database) {
    sqlite.exec(
      "CREATE TEMP TABLE IF NOT EXISTS undolog(seq INTEGER PRIMARY KEY AUTOINCREMENT, table_name TEXT NOT NULL, sql TEXT NOT NULL)",
    );
    const tables = sqlite
      .prepare(
        "SELECT name FROM main.sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '__drizzle%'",
      )
      .pluck()
      .all() as string[];
    const hasLog = tables.includes(LOG_TABLE);
    for (const table of tables) {
      if (table === LOG_TABLE) continue;
      // generic: SQLite calls the column of `table_info` that holds the name of a column `name`.
      const columnNames = (
        sqlite.prepare(`PRAGMA main.table_info(${toSqlIdentifier(table)})`).all() as { name: string }[]
      ).map((column) => column.name);
      // Three triggers per table that assemble the inverse statement as text: after INSERT a DELETE, after UPDATE an
      // UPDATE with the old values, after DELETE an INSERT of the old row. quote() writes the values so that SQL can
      // read them again.
      const log = (sql: string) =>
        `INSERT INTO temp.undolog(table_name, sql) VALUES (${toSqlStringLiteral(table)}, ${sql});`;
      const workStateColumnNames = WORK_STATE_COLUMNS[table] ?? [];
      const undoneColumnNames = columnNames.filter((columnName) => !workStateColumnNames.includes(columnName));
      const updateCondition = workStateColumnNames.length ? `WHEN ${toChangedConditionSql(undoneColumnNames)}` : "";
      const oldValueAssignments = undoneColumnNames
        .map(
          (columnName) =>
            `${toSqlStringLiteral(`${toSqlIdentifier(columnName)}=`)}||quote(OLD.${toSqlIdentifier(columnName)})`,
        )
        .join(`||','||`);
      const values = columnNames.map((columnName) => `quote(OLD.${toSqlIdentifier(columnName)})`).join(`||','||`);
      sqlite.exec(`
        DROP TRIGGER IF EXISTS temp.${toSqlIdentifier(`undo_ins_${table}`)};
        DROP TRIGGER IF EXISTS temp.${toSqlIdentifier(`undo_upd_${table}`)};
        DROP TRIGGER IF EXISTS temp.${toSqlIdentifier(`undo_del_${table}`)};
        CREATE TEMP TRIGGER ${toSqlIdentifier(`undo_ins_${table}`)} AFTER INSERT ON main.${toSqlIdentifier(table)} BEGIN
          ${log(`${toSqlStringLiteral(`DELETE FROM main.${toSqlIdentifier(table)} WHERE rowid=`)}||NEW.rowid`)}
        END;
        CREATE TEMP TRIGGER ${toSqlIdentifier(`undo_upd_${table}`)} AFTER UPDATE ON main.${toSqlIdentifier(table)} ${updateCondition} BEGIN
          ${log(`${toSqlStringLiteral(`UPDATE main.${toSqlIdentifier(table)} SET `)}||${oldValueAssignments}||' WHERE rowid='||OLD.rowid`)}
        END;
        CREATE TEMP TRIGGER ${toSqlIdentifier(`undo_del_${table}`)} AFTER DELETE ON main.${toSqlIdentifier(table)} BEGIN
          ${log(`${toSqlStringLiteral(`INSERT INTO main.${toSqlIdentifier(table)}(rowid,${columnNames.map(toSqlIdentifier).join(",")}) VALUES(`)}||OLD.rowid||','||${values}||')'`)}
        END;
      `);
      if (!hasLog || CACHE_TABLES.has(table)) continue;
      const isStatedColumn = (columnName: string) => !DERIVED_COLUMNS[table]?.includes(columnName);
      this.changeTriggers(table, columnNames.filter(isStatedColumn), undoneColumnNames.filter(isStatedColumn));
    }
    this.seen = this.maxSeq();
  }

  /**
   * Permanent log: every change to a row ends up in change_log with the columns before and after (JSON). record() or
   * undo()/redo() then set the label for all rows of their step.
   *
   * @param columnNames The columns an entry holds: all but derived ones (`DERIVED_COLUMNS`).
   * @param loggedColumnNames The columns whose change is logged: of these, all but work state (`WORK_STATE_COLUMNS`).
   */
  private changeTriggers(table: string, columnNames: string[], loggedColumnNames: string[]): void {
    const toJsonObjectSql = (row: "OLD" | "NEW") =>
      `json_object(${columnNames.map((columnName) => `${toSqlStringLiteral(columnName)}, ${row}.${toSqlIdentifier(columnName)}`).join(", ")})`;
    const toRowKeySql = (row: "OLD" | "NEW") =>
      columnNames.includes("id") ? `CAST(${row}."id" AS TEXT)` : `CAST(${row}.rowid AS TEXT)`;
    const toLogInsertSql = (operation: string, rowKeySql: string, before: string, after: string) =>
      `INSERT INTO main.${LOG_TABLE}(at, table_name, op, row_key, before, after) VALUES (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), ${toSqlStringLiteral(table)}, '${operation}', ${rowKeySql}, ${before}, ${after});`;
    this.sqlite.exec(`
      DROP TRIGGER IF EXISTS temp.${toSqlIdentifier(`log_ins_${table}`)};
      DROP TRIGGER IF EXISTS temp.${toSqlIdentifier(`log_upd_${table}`)};
      DROP TRIGGER IF EXISTS temp.${toSqlIdentifier(`log_del_${table}`)};
      CREATE TEMP TRIGGER ${toSqlIdentifier(`log_ins_${table}`)} AFTER INSERT ON main.${toSqlIdentifier(table)} BEGIN
        ${toLogInsertSql("insert", toRowKeySql("NEW"), "NULL", toJsonObjectSql("NEW"))}
      END;
      CREATE TEMP TRIGGER ${toSqlIdentifier(`log_upd_${table}`)} AFTER UPDATE ON main.${toSqlIdentifier(table)} WHEN ${toChangedConditionSql(loggedColumnNames)} BEGIN
        ${toLogInsertSql("update", toRowKeySql("NEW"), toJsonObjectSql("OLD"), toJsonObjectSql("NEW"))}
      END;
      CREATE TEMP TRIGGER ${toSqlIdentifier(`log_del_${table}`)} AFTER DELETE ON main.${toSqlIdentifier(table)} BEGIN
        ${toLogInsertSql("delete", toRowKeySql("OLD"), toJsonObjectSql("OLD"), "NULL")}
      END;
    `);
    this.logging = true;
  }

  /** True once the triggers for the permanent log exist (the file has the table `change_log`). */
  private logging = false;

  private maxLogId(): number {
    if (!this.logging) return 0;
    return (this.sqlite.prepare(`SELECT coalesce(max(id), 0) FROM main.${LOG_TABLE}`).pluck().get() as number) ?? 0;
  }

  private maxLoggedStepNumber(): number {
    return this.sqlite.prepare(`SELECT coalesce(max(step_number), 0) FROM main.${LOG_TABLE}`).pluck().get() as number;
  }

  /** Label the log rows after `after` as one step. Without rows no step is created. */
  private labelLog(after: number, label: string | null): void {
    if (!this.logging) return;
    const next = this.maxLoggedStepNumber() + 1;
    this.sqlite
      .prepare(`UPDATE main.${LOG_TABLE} SET step_number = ?, label = ? WHERE id > ? AND step_number IS NULL`)
      .run(next, label, after);
  }

  /** Permanent log, newest steps first. `before`: only steps before it (for paging). */
  getChangeLog(options: { limit?: number; before?: number } = {}): ChangeStep[] {
    if (!this.logging) return [];
    this.settle();
    const steps = this.sqlite
      .prepare(
        `SELECT step_number AS stepNumber, min(at) AS at, max(label) AS label FROM main.${LOG_TABLE}
         WHERE step_number IS NOT NULL AND step_number < ? GROUP BY step_number ORDER BY step_number DESC LIMIT ?`,
      )
      .all(options.before ?? Number.MAX_SAFE_INTEGER, options.limit ?? 50) as {
      stepNumber: number;
      at: string;
      label: string | null;
    }[];
    if (!steps.length) return [];
    const rows = this.sqlite
      .prepare(
        `SELECT step_number AS stepNumber, table_name, op, row_key, before, after FROM main.${LOG_TABLE} WHERE step_number BETWEEN ? AND ? ORDER BY id`,
      )
      .all(steps.at(-1)!.stepNumber, steps[0]!.stepNumber) as {
      stepNumber: number;
      table_name: string;
      op: ChangeEntry["op"];
      row_key: string;
      before: string | null;
      after: string | null;
    }[];
    const stepByNumber = new Map(steps.map((step) => [step.stepNumber, { ...step, changes: [] as ChangeEntry[] }]));
    for (const row of rows)
      stepByNumber.get(row.stepNumber)?.changes.push({
        table: row.table_name,
        op: row.op,
        rowKey: row.row_key,
        before: parseLoggedRow(row.before),
        after: parseLoggedRow(row.after),
      });
    return [...stepByNumber.values()];
  }

  /** Number of the newest step in the permanent log; 0 if it holds none. */
  getNewestLoggedStepNumber(): number {
    if (!this.logging) return 0;
    this.settle();
    return this.maxLoggedStepNumber();
  }

  /**
   * Number and time (ISO, UTC, of its first change) of every step in the permanent log, oldest first, without labels
   * and changes: for placing steps between two moments. One query that reads every log row but parses none.
   */
  getLoggedStepTimes(): { stepNumber: number; at: string }[] {
    if (!this.logging) return [];
    this.settle();
    return this.sqlite
      .prepare(
        `SELECT step_number AS stepNumber, min(at) AS at FROM main.${LOG_TABLE} WHERE step_number IS NOT NULL GROUP BY step_number ORDER BY step_number`,
      )
      .all() as { stepNumber: number; at: string }[];
  }

  /**
   * Every logged change to one table, oldest first, without their steps: for questions about rows across the whole
   * log, such as which session a source belonged to before it was deleted. One query over the log; the changes of
   * other tables are not read.
   */
  getLoggedChanges(table: string): ChangeEntry[] {
    if (!this.logging) return [];
    this.settle();
    const rows = this.sqlite
      .prepare(`SELECT op, row_key, before, after FROM main.${LOG_TABLE} WHERE table_name = ? ORDER BY id`)
      .all(table) as { op: ChangeEntry["op"]; row_key: string; before: string | null; after: string | null }[];
    return rows.map((row) => ({
      table,
      op: row.op,
      rowKey: row.row_key,
      before: parseLoggedRow(row.before),
      after: parseLoggedRow(row.after),
    }));
  }

  private maxSeq(): number {
    return (this.sqlite.prepare("SELECT coalesce(max(seq), 0) FROM temp.undolog").pluck().get() as number) ?? 0;
  }

  /**
   * Check changes since the last known step: if they touched real data, the history no longer holds. Cache rows are
   * simply discarded.
   */
  private settle(): void {
    // Changes without a label (collecting, analysis) form a step of their own in the log.
    this.labelLog(0, null);
    const max = this.maxSeq();
    if (max <= this.seen) return;
    const real = this.sqlite
      .prepare("SELECT table_name FROM temp.undolog WHERE seq > ? GROUP BY table_name")
      .pluck()
      .all(this.seen) as string[];
    if (real.some((tableName) => !CACHE_TABLES.has(tableName))) this.clear();
    else this.sqlite.prepare("DELETE FROM temp.undolog WHERE seq > ?").run(this.seen);
    this.seen = this.maxSeq();
  }

  /**
   * Record an action as one step. If it changes nothing, no step is created. If the storage refuses the write (drive
   * gone, read-only, full, locked), the step is rolled back as a whole and fails with `core/db/save.changeNotSaved`
   * (`save-failure.ts`), which names the step; any other error comes through as it is.
   */
  record<T>(label: string, work: () => T): T {
    try {
      return this.recordStep(label, work);
    } catch (thrown) {
      throw getStepError(thrown, label, this.sqlite.name);
    }
  }

  /**
   * Save a change to work state only (`WORK_STATE_COLUMNS`): no step, and the steps before it stay undoable. Fails like
   * `record` if the storage refuses the write; `label` then names the change.
   */
  saveWorkState<T>(label: string, work: () => T): T {
    try {
      this.settle();
      return this.sqlite.transaction(() => {
        const result = work();
        if (this.maxSeq() > this.seen)
          throw createBugError("core/db/history", `“${label}” changes more than work state`);
        return result;
      })();
    } catch (thrown) {
      throw getStepError(thrown, label, this.sqlite.name);
    }
  }

  /** `record` without telling the storage's refusal apart from other errors. */
  private recordStep<T>(label: string, work: () => T): T {
    this.settle();
    const from = this.seen + 1;
    const logFrom = this.maxLogId();
    const result = this.sqlite.transaction(() => {
      const result = work();
      this.labelLog(logFrom, label);
      return result;
    })();
    const to = this.maxSeq();
    this.seen = to;
    if (to >= from) {
      this.undoStack.push({ label, from, to });
      this.serial++;
      this.dropRedo();
      if (this.undoStack.length > MAX_STEPS) {
        const old = this.undoStack.shift()!;
        this.sqlite.prepare("DELETE FROM temp.undolog WHERE seq <= ?").run(old.to);
      }
    }
    return result;
  }

  /** Undo the last step; returns its label (null if there is none). */
  undo(): string | null {
    this.settle();
    const step = this.undoStack.pop();
    if (!step) return null;
    this.redoStack.push(this.replay(step, `Rückgängig: ${step.label}`));
    return step.label;
  }

  /** Redo the most recently undone step; returns its label (null if there is none). */
  redo(): string | null {
    this.settle();
    const step = this.redoStack.pop();
    if (!step) return null;
    this.undoStack.push(this.replay(step, `Wiederholt: ${step.label}`));
    return step.label;
  }

  /**
   * How many steps were recorded so far (`HistoryState.serial`), without touching the project file: a caller can tell
   * from it whether a step was recorded, even while the file cannot be written.
   */
  getRecordedStepCount(): number {
    return this.serial;
  }

  /** State for the UI. Checks along the way whether changes from outside have invalidated the history. */
  getState(): HistoryState {
    this.settle();
    return {
      undo: this.undoStack.at(-1)?.label ?? null,
      redo: this.redoStack.at(-1)?.label ?? null,
      serial: this.serial,
    };
  }

  /**
   * Read the project as it stood before the last recorded step, without changing it: the step's inverse statements
   * run inside a transaction (a savepoint, if one is open) that is always rolled back, so neither the data nor the
   * history nor the change log keep anything of it. The main process uses this to tell the UI where files lay before
   * a change (`handleSessionChange`).
   *
   * @returns What `read` returns; `null` when there is no step to look behind.
   */
  readBeforeLastStep<T>(read: () => T): T | null {
    this.settle();
    const step = this.undoStack.at(-1);
    if (!step) return null;
    const rollbackSignal = Symbol("rollback");
    let result: T | null = null;
    try {
      this.sqlite.transaction(() => {
        this.sqlite.pragma("defer_foreign_keys = ON");
        const statements = this.sqlite
          .prepare("SELECT sql FROM temp.undolog WHERE seq BETWEEN ? AND ? ORDER BY seq DESC")
          .pluck()
          .all(step.from, step.to) as string[];
        for (const group of groupInverseStatements(statements.map(parseInverseStatement)))
          this.sqlite.exec(getGroupSql(group));
        result = read();
        throw rollbackSignal;
      })();
    } catch (thrown) {
      if (thrown !== rollbackSignal) throw thrown;
    }
    return result;
  }

  /** Rows the last undo or redo changed (in the order of the action). */
  getLastTouchedRows(): TouchedRow[] {
    return this.touched;
  }

  /** Clear the history (the permanent change log stays). */
  clear(): void {
    this.undoStack = [];
    this.redoStack = [];
    this.sqlite.exec("DELETE FROM temp.undolog");
    this.seen = 0;
  }

  /** Run a step's statements backwards; the triggers provide the opposite step along the way. */
  private replay(step: HistoryStep, logLabel: string): HistoryStep {
    return this.sqlite.transaction(() => {
      const logFrom = this.maxLogId();
      // Rows with foreign keys come back in reverse order: check only at the end.
      this.sqlite.pragma("defer_foreign_keys = ON");
      const statements = this.sqlite
        .prepare("SELECT sql FROM temp.undolog WHERE seq BETWEEN ? AND ? ORDER BY seq DESC")
        .pluck()
        .all(step.from, step.to) as string[];
      this.sqlite.prepare("DELETE FROM temp.undolog WHERE seq BETWEEN ? AND ?").run(step.from, step.to);
      const from = this.maxSeq() + 1;
      const touched: TouchedRow[] = [];
      // Prepared once per table: a step can hold thousands of rows of one table.
      const queryBySql = new Map<string, Database.Statement>();
      const prepareOnce = (sql: string) => {
        const query = queryBySql.get(sql) ?? this.sqlite.prepare(sql);
        queryBySql.set(sql, query);
        return query;
      };
      const findRow = ({ table, rowId }: InverseStatement) =>
        prepareOnce(`SELECT * FROM main.${toSqlIdentifier(table)} WHERE rowid = ?`).get(rowId) as
          | Record<string, unknown>
          | undefined;
      for (const group of groupInverseStatements(statements.map(parseInverseStatement))) {
        // A row that comes back is read once it is there, any other as it stood before.
        const rowBefore = findRow(group[0]!);
        if (group[0]!.operation === "DELETE")
          prepareOnce(`DELETE FROM main.${toSqlIdentifier(group[0]!.table)} WHERE rowid = ?`).run(group[0]!.rowId);
        else this.sqlite.exec(getGroupSql(group));
        for (const statement of group) {
          const row = rowBefore ?? findRow(statement);
          if (row) touched.push({ table: statement.table, row });
        }
      }
      // Executed backwards: reverse, so the order of the original action applies.
      this.touched = touched.reverse();
      this.labelLog(logFrom, logLabel);
      const to = this.maxSeq();
      this.seen = to;
      return { label: step.label, from, to };
    })();
  }

  /** A new action after an undo discards what could still be redone. */
  private dropRedo(): void {
    for (const step of this.redoStack)
      this.sqlite.prepare("DELETE FROM temp.undolog WHERE seq BETWEEN ? AND ?").run(step.from, step.to);
    this.redoStack = [];
  }
}

function toSqlStringLiteral(text: string) {
  return `'${text.replace(/'/g, "''")}'`;
}

/** Condition of an update trigger: at least one of the columns has another value than before. */
function toChangedConditionSql(columnNames: readonly string[]) {
  return columnNames
    .map((columnName) => `OLD.${toSqlIdentifier(columnName)} IS NOT NEW.${toSqlIdentifier(columnName)}`)
    .join(" OR ");
}

// Quote a name as an SQL identifier, or a text as an SQL string literal, safely.
function toSqlIdentifier(name: string) {
  return `"${name.replace(/"/g, '""')}"`;
}

/** A row as the change log stores it (`before`, `after`: JSON of its columns); null where the row did not exist. */
function parseLoggedRow(json: string | null): Record<string, unknown> | null {
  return json === null ? null : (JSON.parse(json) as Record<string, unknown>);
}
