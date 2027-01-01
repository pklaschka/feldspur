/**
 * From a point of a recording to the moment on the time axis and back: `mediaMs` counts from the start of the file,
 * `PlainDateTimeMs` is date and time at the session's place.
 */
import type { SourceView } from "../../shared/api/index.ts";

/**
 * The point of a file under the playhead, in ms from the file's start; `null` when the playhead does not lie on the
 * file (before it, after it, or no playhead yet).
 */
export function findMediaMsAtPlayhead(
  source: Pick<SourceView, "startPlainDateTimeMs" | "endPlainDateTimeMs">,
  playheadPlainDateTimeMs: number | null,
): number | null {
  const startPlainDateTimeMs = source.startPlainDateTimeMs ?? 0;
  const endPlainDateTimeMs = source.endPlainDateTimeMs ?? startPlainDateTimeMs;
  const isUnderPlayhead =
    playheadPlainDateTimeMs !== null &&
    playheadPlainDateTimeMs >= startPlainDateTimeMs &&
    playheadPlainDateTimeMs < endPlainDateTimeMs;
  return isUnderPlayhead ? Math.round(playheadPlainDateTimeMs - startPlainDateTimeMs) : null;
}

/**
 * The moment on the time axis at a point of a file; the reverse of `findMediaMsAtPlayhead`.
 *
 * @param mediaMs Point in the file, in ms from its start.
 * @returns `null` while the file has no position on the axis.
 */
export function getPlainDateTimeMsAtMediaMs(
  source: Pick<SourceView, "startPlainDateTimeMs">,
  mediaMs: number,
): number | null {
  return source.startPlainDateTimeMs === null ? null : source.startPlainDateTimeMs + mediaMs;
}
