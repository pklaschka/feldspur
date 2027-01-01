/**
 * What the minimap (`Minimap`) draws of the files: a bar per recording, a dot per file at one
 * moment. Pure calculation, tested in `apps/desktop/test/renderer/session/session-minimap.test.tsx`.
 */
import type { SourceKind } from "@feldspur/core";
import type { SourceView } from "../../shared/api/index.ts";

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

/** Which way a key on the minimap steps through the session. */
export const MINIMAP_SEEK_DIRECTIONS = {
  /** Towards the start of the session (←, ↓, Page Down). */
  earlier: -1,
  /** Towards its end (→, ↑, Page Up). */
  later: 1,
} as const satisfies Record<string, 1 | -1>;

/**
 * Which way a key on the minimap steps: a key of `MINIMAP_SEEK_DIRECTIONS`. Whoever listens to `onSeek` can go on in
 * that direction where the time asked for is not one it takes (a stretch in which nothing was recorded).
 */
export type MinimapSeekDirection = keyof typeof MINIMAP_SEEK_DIRECTIONS;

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
