import type { PlainDateTimeMs } from "@feldspur/core/time";
import { useState } from "react";
import type { SourceView } from "../../../shared/api.ts";

const getStartBySourceId = (sources: readonly SourceView[]) =>
  new Map(
    sources.flatMap((source) =>
      source.startPlainDateTimeMs === null ? [] : [[source.id, source.startPlainDateTimeMs]],
    ),
  );

/**
 * Where the session's files lay before its last change, by the id of the file: what the axis draws as outlines
 * right after a clock was synced. Every change of the session's files moves it on, so the outlines are gone with
 * the next change.
 */
export function usePreviousPlacements(sources: readonly SourceView[]): ReadonlyMap<string, PlainDateTimeMs> {
  const [history, setHistory] = useState(() => ({ sources, previousStartBySourceId: getStartBySourceId(sources) }));
  if (history.sources !== sources) {
    // During rendering, as React asks for state that follows a prop: the files the last render saw become "before".
    setHistory({ sources, previousStartBySourceId: getStartBySourceId(history.sources) });
  }
  return history.previousStartBySourceId;
}
