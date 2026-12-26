/**
 * The inverse SQL statements the history logs for every change (`history.ts`), taken apart and joined for running
 * them: a step over thousands of rows (an imported transcript) must not take seconds to undo. SQLite prepares every
 * statement together with the triggers it fires, and that costs far more than the row itself.
 */
import { createBugError } from "../errors.ts";

/** A logged inverse statement and which row of which table it is about. */
export interface InverseStatement {
  /** What it does: a key of `ROW_ID_PATTERNS`. */
  operation: keyof typeof ROW_ID_PATTERNS;
  sql: string;
  table: string;
  rowId: number;
}

/** The statements the triggers of the history write, each with where it says which row it is about. */
const ROW_ID_PATTERNS = {
  /** Removes a row again. */
  DELETE: /rowid=(-?\d+)$/,
  /** Gives a row its old values. */
  UPDATE: /rowid=(-?\d+)$/,
  /** Brings a row back. */
  INSERT: / VALUES\((-?\d+),/,
} as const satisfies Record<string, RegExp>;

/** So many rows come back with one INSERT at most, so that no statement grows without bound. */
const MAX_ROWS_PER_INSERT = 500;

/** Where the values of an INSERT begin; what stands before (table and columns) never contains it. */
const INSERT_VALUES_MARKER = " VALUES(";

/** Puts INSERTs into the same table that follow one another into one group, every other statement on its own. */
export function groupInverseStatements(statements: readonly InverseStatement[]): InverseStatement[][] {
  const groups: InverseStatement[][] = [];
  for (const statement of statements) {
    const lastGroup = groups.at(-1);
    const joinsLastGroup =
      lastGroup !== undefined &&
      lastGroup.length < MAX_ROWS_PER_INSERT &&
      statement.operation === "INSERT" &&
      lastGroup[0]?.operation === "INSERT" &&
      lastGroup[0].table === statement.table;
    if (joinsLastGroup) lastGroup.push(statement);
    else groups.push([statement]);
  }
  return groups;
}

/** Takes a logged inverse statement apart; it must have the form the triggers of the history write. */
export function parseInverseStatement(sql: string): InverseStatement {
  const operation = sql.slice(0, sql.indexOf(" ")) as InverseStatement["operation"];
  const table = /^(?:DELETE FROM|UPDATE|INSERT INTO) main\."((?:[^"]|"")+)"/.exec(sql)?.[1];
  const rowIdText = table === undefined ? undefined : ROW_ID_PATTERNS[operation].exec(sql)?.[1];
  if (table === undefined || rowIdText === undefined)
    throw createBugError("core/db/history", "logged statement without a table or a row");
  return { operation, sql, table: table.replace(/""/g, '"'), rowId: Number(rowIdText) };
}

/** The SQL of a group from `groupInverseStatements`: the statement itself, or one INSERT with the rows of all. */
export function getGroupSql(group: readonly InverseStatement[]): string {
  const [firstStatement, ...furtherStatements] = group;
  const furtherRows = furtherStatements.map(({ sql }) =>
    sql.slice(sql.indexOf(INSERT_VALUES_MARKER) + INSERT_VALUES_MARKER.length - 1),
  );
  return [firstStatement!.sql, ...furtherRows].join(",");
}
