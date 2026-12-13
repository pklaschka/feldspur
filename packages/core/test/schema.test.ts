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

const db = new Database(":memory:");
for (const migrationSql of MIGRATIONS) db.exec(migrationSql);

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

const tables = (Object.values(schema) as unknown[]).filter((t): t is SQLiteTable => is(t, SQLiteTable));

/** Default value as SQLite names it in PRAGMA table_info. */
function getDrizzleDefault(col: ReturnType<typeof getTableConfig>["columns"][number]): string | null {
  if (!col.hasDefault || col.default === undefined) return null;
  const defaultValue = col.default as unknown;
  if (is(defaultValue, SQL))
    return (defaultValue.queryChunks as { value?: string[] }[]).map((c) => c.value?.join("") ?? "").join("");
  if (typeof defaultValue === "boolean") return defaultValue ? "1" : "0";
  if (typeof defaultValue === "number") return String(defaultValue);
  return `'${String(defaultValue)}'`;
}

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

describe("schema of the project file", () => {
  it("knows the same tables as the migrations", () => {
    const inFile = (
      db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'").all() as {
        name: string;
      }[]
    )
      .map((r) => r.name)
      .sort();
    expect(tables.map((t) => getTableConfig(t).name).sort()).toEqual(inFile);
  });

  describe.each(tables.map((t) => [getTableConfig(t).name, t] as const))("%s", (name, table) => {
    const tableConfig = getTableConfig(table);
    const info = db.pragma(`table_info(${name})`) as Info[];

    it("has the same columns with type, NOT NULL, default and primary key", () => {
      const file = info
        .map((c) => ({
          name: c.name,
          type: c.type.toLowerCase(),
          notNull: c.notnull === 1 || c.pk > 0,
          dflt: c.dflt_value,
          pk: c.pk > 0,
        }))
        .sort((a, b) => a.name.localeCompare(b.name));
      const pkCols = new Set(tableConfig.primaryKeys.flatMap((p) => p.columns.map((c) => c.name)));
      const drizzle = tableConfig.columns
        .map((c) => ({
          name: c.name,
          type: c.getSQLType().toLowerCase(),
          notNull: c.notNull || c.primary || pkCols.has(c.name),
          dflt: DEFAULT_EXCEPTIONS[`${name}.${c.name}`]?.file ?? getDrizzleDefault(c),
          pk: c.primary || pkCols.has(c.name),
        }))
        .sort((a, b) => a.name.localeCompare(b.name));
      expect(drizzle).toEqual(file);
    });

    it.each(
      Object.entries(DEFAULT_EXCEPTIONS)
        .filter(([key]) => key.startsWith(`${name}.`))
        .map(([key, e]) => [key.slice(name.length + 1), e] as const),
    )("deliberately differs for %s", (column, exception) => {
      // The exception only holds as long as both sides look exactly like this; if one changes, it must be justified
      // again.
      expect(getDrizzleDefault(tableConfig.columns.find((c) => c.name === column)!)).toBe(exception.drizzle);
      expect(info.find((c) => c.name === column)!.dflt_value).toBe(exception.file);
      expect(exception.why).not.toBe("");
    });

    it("has the same foreign keys", () => {
      const file = (db.pragma(`foreign_key_list(${name})`) as Fk[])
        .map((f) => `${f.from} → ${f.table}.${f.to} (${f.on_delete.toLowerCase()})`)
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
        .filter((i) => i.origin === "c")
        .map((i) => {
          const cols = (db.pragma(`index_info(${i.name})`) as { name: string }[]).map((c) => c.name);
          return `${i.name}${i.unique ? " unique" : ""} (${cols.join(", ")})`;
        })
        .sort();
      const drizzle = tableConfig.indexes
        .map((i) => {
          const cols = i.config.columns.map((c) => (c as { name: string }).name);
          return `${i.config.name}${i.config.unique ? " unique" : ""} (${cols.join(", ")})`;
        })
        .sort();
      expect(drizzle).toEqual(file);
    });
  });
});
