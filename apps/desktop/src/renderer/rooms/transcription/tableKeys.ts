/**
 * The keys of a fixed table (`as const`), in the order they are written there and typed as its keys; `Object.keys` only
 * knows them as strings. Not for an object that may hold more keys than its type names.
 */
export function getTableKeys<Table extends object>(table: Table): (keyof Table & string)[] {
  return Object.keys(table) as (keyof Table & string)[];
}
