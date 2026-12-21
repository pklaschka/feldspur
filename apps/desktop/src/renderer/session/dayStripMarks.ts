/**
 * What the strip with the whole session (`DayStrip`) draws of the files: a bar per recording, a dot per file at one
 * moment. Pure calculation, tested in `apps/desktop/test/session-day-strip.test.tsx`.
 */
import type { SourceView } from "../../shared/api.ts";

/** A thing with a length on the strip. */
export interface DayStripBar {
  /** Unique among the bars, such as the id of the file. */
  id: string;
  /** Decides row and colour. */
  kind: SourceView["kind"];
  startPlainDateTimeMs: number;
  endPlainDateTimeMs: number;
}

/** A thing at one moment on the strip. */
export interface DayStripDot {
  /** Unique among the dots, such as the id of the file. */
  id: string;
  plainDateTimeMs: number;
}

/**
 * The marks of some files on the strip, in the order given: a bar for a file with a length, a dot for one at a single
 * moment. Files without a position and diary scans have none; whoever wants the entries of a diary on the strip adds
 * dots for them.
 */
export function getDayStripMarks(
  sources: readonly Pick<SourceView, "id" | "kind" | "startPlainDateTimeMs" | "endPlainDateTimeMs">[],
): { bars: DayStripBar[]; dots: DayStripDot[] } {
  const bars: DayStripBar[] = [];
  const dots: DayStripDot[] = [];
  for (const { id, kind, startPlainDateTimeMs, endPlainDateTimeMs } of sources) {
    if (startPlainDateTimeMs === null || kind === "diary") continue;
    if (endPlainDateTimeMs !== null && endPlainDateTimeMs > startPlainDateTimeMs) {
      bars.push({ id, kind, startPlainDateTimeMs, endPlainDateTimeMs });
    } else {
      dots.push({ id, plainDateTimeMs: startPlainDateTimeMs });
    }
  }
  return { bars, dots };
}
