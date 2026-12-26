/**
 * The schema exists twice: as SQL in the migrations (that is what actually creates the file) and as a Drizzle
 * description in schema.ts (for queries and types). This test applies all migrations and compares the result with
 * Drizzle: tables, columns with type, NOT NULL, default and primary key, foreign keys (column, target, ON DELETE) and
 * indexes (name, UNIQUE, columns) (issue #191).
 *
 * Not compared: AUTOINCREMENT, ON UPDATE, composite foreign keys (only the first column), UNIQUE as a column or table
 * constraint (today there is only CREATE UNIQUE INDEX), partial indexes (WHERE) and the order in composite primary
 * keys. Whoever introduces something like that extends the comparison.
 */
import Database from "better-sqlite3";
import { is, SQL } from "drizzle-orm";
import { getTableConfig, SQLiteTable } from "drizzle-orm/sqlite-core";
import { describe, expect, it } from "vite-plus/test";
import { MIGRATIONS } from "../src/db/migrations.ts";
import * as schema from "../src/db/schema.ts";

interface Info {
  name: string;
  type: string;
  notnull: number;
  dflt_value: string | null;
  pk: number;
}
interface Fk {
  table: string;
  from: string;
  to: string;
  on_delete: string;
}
interface Idx {
  name: string;
  unique: number;
  origin: string;
}

const db = new Database(":memory:");

/**
 * Deliberate differences in the default value, per column with reason. Drizzle writes its default itself on inserts;
 * the file's default only applies to raw SQL.
 */
const DEFAULT_EXCEPTIONS: Record<string, { drizzle: string; file: string; why: string }> = {
  "devices.timestamps_are_utc": {
    drizzle: "1",
    file: "0",
    why: "Drizzle inserts should write “true” like Zod; “false” would read UTC timestamps as local time",
  },
};

for (const migrationSql of MIGRATIONS) db.exec(migrationSql);

const tables = (Object.values(schema) as unknown[]).filter((value): value is SQLiteTable => is(value, SQLiteTable));

describe("schema of the project file", () => {
  it("knows the same tables as the migrations", () => {
    const inFile = (
      db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'").all() as {
        name: string;
      }[]
    )
      .map((table) => table.name)
      .sort();
    expect(tables.map((table) => getTableConfig(table).name).sort()).toEqual(inFile);
  });

  describe.each(tables.map((table) => [getTableConfig(table).name, table] as const))("%s", (name, table) => {
    const tableConfig = getTableConfig(table);
    const info = db.pragma(`table_info(${name})`) as Info[];

    it("has the same columns with type, NOT NULL, default and primary key", () => {
      const file = info
        .map((column) => ({
          name: column.name,
          type: column.type.toLowerCase(),
          notNull: column.notnull === 1 || column.pk > 0,
          dflt: column.dflt_value,
          pk: column.pk > 0,
        }))
        .sort((a, b) => a.name.localeCompare(b.name));
      const pkCols = new Set(
        tableConfig.primaryKeys.flatMap((primaryKey) => primaryKey.columns.map((column) => column.name)),
      );
      const drizzle = tableConfig.columns
        .map((column) => ({
          name: column.name,
          type: column.getSQLType().toLowerCase(),
          notNull: column.notNull || column.primary || pkCols.has(column.name),
          dflt: DEFAULT_EXCEPTIONS[`${name}.${column.name}`]?.file ?? getDrizzleDefault(column),
          pk: column.primary || pkCols.has(column.name),
        }))
        .sort((a, b) => a.name.localeCompare(b.name));
      expect(drizzle).toEqual(file);
    });

    it.each(
      Object.entries(DEFAULT_EXCEPTIONS)
        .filter(([key]) => key.startsWith(`${name}.`))
        .map(([key, exception]) => [key.slice(name.length + 1), exception] as const),
    )("deliberately differs for %s", (column, exception) => {
      // The exception only holds as long as both sides look exactly like this; if one changes, it must be justified
      // again.
      expect(getDrizzleDefault(tableConfig.columns.find((tableColumn) => tableColumn.name === column)!)).toBe(
        exception.drizzle,
      );
      expect(info.find((columnInfo) => columnInfo.name === column)!.dflt_value).toBe(exception.file);
      expect(exception.why).not.toBe("");
    });

    it("has the same foreign keys", () => {
      const file = (db.pragma(`foreign_key_list(${name})`) as Fk[])
        .map(
          (foreignKey) =>
            `${foreignKey.from} → ${foreignKey.table}.${foreignKey.to} (${foreignKey.on_delete.toLowerCase()})`,
        )
        .sort();
      const drizzle = tableConfig.foreignKeys
        .map((fk) => {
          const reference = fk.reference();
          return `${reference.columns[0]!.name} → ${getTableConfig(reference.foreignTable).name}.${reference.foreignColumns[0]!.name} (${fk.onDelete ?? "no action"})`;
        })
        .sort();
      expect(drizzle).toEqual(file);
    });

    it("has the same indexes", () => {
      const file = (db.pragma(`index_list(${name})`) as Idx[])
        .filter((index) => index.origin === "c")
        .map((index) => {
          const cols = (db.pragma(`index_info(${index.name})`) as { name: string }[]).map((column) => column.name);
          return `${index.name}${index.unique ? " unique" : ""} (${cols.join(", ")})`;
        })
        .sort();
      const drizzle = tableConfig.indexes
        .map((index) => {
          const cols = index.config.columns.map((column) => (column as { name: string }).name);
          return `${index.config.name}${index.config.unique ? " unique" : ""} (${cols.join(", ")})`;
        })
        .sort();
      expect(drizzle).toEqual(file);
    });
  });
});

/** Default value as SQLite names it in PRAGMA table_info. */
function getDrizzleDefault(col: ReturnType<typeof getTableConfig>["columns"][number]): string | null {
  if (!col.hasDefault || col.default === undefined) return null;
  const defaultValue = col.default as unknown;
  if (is(defaultValue, SQL))
    return (defaultValue.queryChunks as { value?: string[] }[])
      .map((queryChunk) => queryChunk.value?.join("") ?? "")
      .join("");
  if (typeof defaultValue === "boolean") return defaultValue ? "1" : "0";
  if (typeof defaultValue === "number") return String(defaultValue);
  return `'${String(defaultValue)}'`;
}
