/** What is still to tell after collecting: remarks that stay open, other dates, how far reading has come. */
import type { Collecting, ImportedFileWarning, OtherDate, SourceView } from "../../../../shared/api/index.ts";
import { FILTERS } from "./filter.ts";
import type { ImportWarningKind } from "@feldspur/media";

/**
 * Whether what reading could not find out about a file of the session is still open: a length read since settles it, or
 * a time entered since or the file kept as context. That the app cannot show a format, nothing about the file settles.
 * For a file that was taken out of the session, no remark is open (`getOpenWarnings`).
 */
const OPEN_WARNING_CHECKS = {
  durationUnreadable: (source) => source.durationMs === null,
  noTime: FILTERS.untimed,
  notShownInApp: () => true,
} as const satisfies Record<ImportWarningKind, (source: SourceView) => boolean>;

/** The other days with only the files that are still in the session; days without any drop out. */
export function getOtherDatesWithPresentFiles(
  otherDates: readonly OtherDate[],
  presentSourceIds: ReadonlySet<string>,
): OtherDate[] {
  return otherDates
    .map((otherDate) => ({
      ...otherDate,
      sourceIds: otherDate.sourceIds.filter((sourceId) => presentSourceIds.has(sourceId)),
    }))
    .filter((otherDate) => otherDate.sourceIds.length > 0);
}

/**
 * How much of the reading is done, from 0 to 1, by bytes read: the checksums of large videos decide how long
 * collecting takes, not the number of files.
 *
 * @returns `undefined` while files are still being searched for (nobody knows yet how many there are).
 */
export function getReadingFraction(progress: Collecting["progress"]): number | undefined {
  if (progress?.phase !== "reading") return undefined;
  return progress.bytesTotal > 0 ? progress.bytesDone / progress.bytesTotal : progress.done / (progress.total || 1);
}

/**
 * Which of a collecting run's remarks still stand for the session as it is now; collecting itself only knows how the
 * files were when it read them.
 */
export function getOpenWarnings(
  warnings: readonly ImportedFileWarning[],
  sources: readonly SourceView[],
): ImportedFileWarning[] {
  return warnings.filter((warning) => {
    const source = sources.find((candidate) => candidate.id === warning.sourceId);
    return source !== undefined && OPEN_WARNING_CHECKS[warning.warningKind](source);
  });
}
