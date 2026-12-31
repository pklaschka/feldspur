/**
 * What the minimap (`Minimap`) draws of the files: a bar per recording, a dot per file at one
 * moment. Pure calculation, tested in `apps/desktop/test/renderer/session/session-minimap.test.tsx`.
 */
import type { SourceKind } from "@feldspur/core";
import type { SourceView } from "../../../shared/api/index.ts";

/** A thing with a length on the minimap. */
export interface MinimapBar {
  /** Unique among the bars, such as the id of the file. */
  id: string;
  /** Decides row and color. */
  sourceKind: SourceKind;
  startPlainDateTimeMs: number;
  endPlainDateTimeMs: number;
}

/** A thing at one moment on the minimap. */
export interface MinimapDot {
  /** Unique among the dots, such as the id of the file. */
  id: string;
  plainDateTimeMs: number;
}

/**
 * The marks of some files on the minimap, in the order given: a bar for a file with a length, a dot for one at a single
 * moment. Files without a position and diary scans have none; whoever wants the entries of a diary on the minimap adds
 * dots for them.
 */
export function getMinimapMarks(
  sources: readonly Pick<SourceView, "id" | "sourceKind" | "startPlainDateTimeMs" | "endPlainDateTimeMs">[],
): { bars: MinimapBar[]; dots: MinimapDot[] } {
  const bars: MinimapBar[] = [];
  const dots: MinimapDot[] = [];
  for (const { id, sourceKind, startPlainDateTimeMs, endPlainDateTimeMs } of sources) {
    if (startPlainDateTimeMs === null || sourceKind === "diary") continue;
    if (endPlainDateTimeMs !== null && endPlainDateTimeMs > startPlainDateTimeMs) {
      bars.push({ id, sourceKind, startPlainDateTimeMs, endPlainDateTimeMs });
    } else {
      dots.push({ id, plainDateTimeMs: startPlainDateTimeMs });
    }
  }
  return { bars, dots };
}
