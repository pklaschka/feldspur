import type { PlainDateTimeMs } from "@feldspur/core/time";
import { useState } from "react";
import type { SourceRow } from "../../../shared/api.ts";

const getStartBySourceId = (rows: readonly SourceRow[]) =>
  new Map(rows.flatMap((row) => (row.startPlainDateTimeMs === null ? [] : [[row.id, row.startPlainDateTimeMs]])));

/**
 * Where the session's files lay before its last change, by the id of the file: what the axis draws as outlines
 * right after a clock was synced. Every change of the session's files moves it on, so the outlines are gone with
 * the next change.
 */
export function usePreviousPlacements(rows: readonly SourceRow[]): ReadonlyMap<string, PlainDateTimeMs> {
  const [history, setHistory] = useState(() => ({ rows, previousStartBySourceId: getStartBySourceId(rows) }));
  if (history.rows !== rows) {
    // During rendering, as React asks for state that follows a prop: the files the last render saw become "before".
    setHistory({ rows, previousStartBySourceId: getStartBySourceId(history.rows) });
  }
  return history.previousStartBySourceId;
}
