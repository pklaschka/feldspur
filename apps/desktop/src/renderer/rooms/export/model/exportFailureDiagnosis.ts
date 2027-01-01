/**
 * What the card of a failed export offers, by the error's code: which remedies, and for errors about space what the
 * space is missing for. Pure, so the table can be tested.
 */
import type { WireError } from "@feldspur/core/errors";
import { RESOLUTIONS } from "@feldspur/media/layout";
import type { ExportSpaceNeed } from "../../../../shared/api/index.ts";

/** What the card of a failed export needs to know about its error. */
export interface ExportFailureDiagnosis {
  /** Whether space is missing; the card then shows the sentence without a note around it. */
  isAboutSpace: boolean;
  /** What the space is missing for; `null`: not said, or not about space. */
  spaceNeed: ExportSpaceNeed | null;
  /** The remedies, the first being the main button. */
  remedies: readonly ExportFailureRemedy[];
  /** The frame height “Dieses Mal in …” would export in; `null` where that remedy is not offered. */
  smallerVideoHeight: number | null;
}

/** The remedies a failed export can offer, in no order. */
const EXPORT_FAILURE_REMEDIES = {
  /** “Erneut versuchen”, into the same folder. */
  retry: true,
  /** “Platz geschaffen, erneut versuchen”: the same, worded for a full drive. */
  retryAfterFreeingSpace: true,
  /** “Im Ordner zeigen”: the file or folder in the way, in the file manager; only where the main process knows it. */
  showPathToFix: true,
  /** “Einmalig in anderen Ordner ausgeben…”: chooses the folder, starts nothing. */
  otherFolder: true,
  /** “Dieses Mal in 540p ausgeben”: the next smaller resolution, once. */
  smallerVideo: true,
} as const satisfies Record<string, true>;
/** A remedy for a failed export (`EXPORT_FAILURE_REMEDIES`). */
export type ExportFailureRemedy = keyof typeof EXPORT_FAILURE_REMEDIES;

/** The check before the export found too little space, and says for what. */
export const NOT_ENOUGH_SPACE_CODE = "media/export.notEnoughSpace";
/** A drive filled up while a file was written. */
export const DISK_FULL_CODE = "media/write-check.diskFull";
/** The errors about space. */
const SPACE_ERROR_CODES: ReadonlySet<string> = new Set([NOT_ENOUGH_SPACE_CODE, DISK_FULL_CODE]);

/** The remedies per error code, the first being the main button; every other error offers only “Erneut versuchen”. */
const REMEDIES_BY_CODE: Readonly<Record<string, readonly ExportFailureRemedy[]>> = {
  [NOT_ENOUGH_SPACE_CODE]: ["otherFolder", "retryAfterFreeingSpace", "smallerVideo"],
  [DISK_FULL_CODE]: ["otherFolder", "retryAfterFreeingSpace", "smallerVideo"],
  "media/write-check.fileOpenElsewhere": ["retry", "showPathToFix", "otherFolder"],
  "media/write-check.someFileOpenElsewhere": ["retry", "showPathToFix", "otherFolder"],
  "media/write-check.noWriteAccess": ["otherFolder", "showPathToFix", "retry"],
  "media/write-check.fileWriteProtected": ["showPathToFix", "retry", "otherFolder"],
  "media/write-check.isFolder": ["showPathToFix", "retry", "otherFolder"],
  "media/export.pathTooLong": ["otherFolder", "retry"],
  "media/export.exportFolderMissing": ["otherFolder", "retry"],
  "media/export.sessionExportFolderGone": ["retry", "otherFolder"],
  "media/export.foreignFileInFolder": ["showPathToFix", "retry", "otherFolder"],
  "media/export.changedFileInFolder": ["showPathToFix", "retry", "otherFolder"],
  "media/export.originalInFolder": ["otherFolder", "retry"],
  "media/export.projectFileInFolder": ["otherFolder", "retry"],
};

/**
 * Reads the error of a failed export.
 *
 * @param videoHeight The frame height the export was asked for; the next smaller one is offered once, unless it is the smallest
 *   already or the space is missing for something else. Another folder does not help where the system drive is full.
 * @param hasPathToFix Whether the main process can show what is in the way.
 */
export function diagnoseExportFailure(
  error: WireError,
  videoHeight: number,
  includesVideo: boolean,
  hasPathToFix = false,
): ExportFailureDiagnosis {
  const isAboutSpace = SPACE_ERROR_CODES.has(error.code);
  const spaceNeed = isAboutSpace ? getSpaceNeed(error) : null;
  const smallerVideoHeight = RESOLUTIONS.findLast((height) => height < videoHeight) ?? null;
  const offersSmallerVideo = includesVideo && smallerVideoHeight !== null && spaceNeed !== "originals";
  const remedies = (REMEDIES_BY_CODE[error.code] ?? ["retry"]).filter(
    (remedy) =>
      (remedy !== "smallerVideo" || offersSmallerVideo) &&
      (remedy !== "otherFolder" || spaceNeed !== "workFolder") &&
      (remedy !== "showPathToFix" || hasPathToFix),
  );
  return { isAboutSpace, spaceNeed, remedies, smallerVideoHeight: offersSmallerVideo ? smallerVideoHeight : null };
}

/** What the space is missing for, as far as the error says. */
function getSpaceNeed(error: WireError): ExportSpaceNeed | null {
  const { forWhat } = error.params;
  return forWhat === "montageVideo" || forWhat === "originals" || forWhat === "workFolder" ? forWhat : null;
}
