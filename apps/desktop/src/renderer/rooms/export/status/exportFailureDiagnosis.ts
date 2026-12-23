/**
 * What the card of a failed export offers, by the error's code: which remedies, and for errors about space what the
 * space is missing for. Pure, so the table can be tested.
 */
import type { WireError } from "@feldspur/core/errors";
import { RESOLUTIONS } from "@feldspur/media/layout";
import type { ExportSpaceNeed } from "../../../../shared/api.ts";

/** The remedies a failed export can offer, in no order. */
const EXPORT_FAILURE_REMEDIES = {
  /** “Erneut versuchen”, into the same folder. */
  retry: true,
  /** “Platz geschaffen, erneut versuchen”: the same, worded for a full drive. */
  retryAfterFreeingSpace: true,
  /** “In anderen Ordner ausgeben…”. */
  otherDir: true,
  /** “Dieses Mal in 540p ausgeben”: the next smaller resolution, once. */
  smallerVideo: true,
} as const satisfies Record<string, true>;
/** A remedy for a failed export (`EXPORT_FAILURE_REMEDIES`). */
export type ExportFailureRemedy = keyof typeof EXPORT_FAILURE_REMEDIES;

/** The errors about space in the export folder. */
const SPACE_ERROR_CODES: ReadonlySet<string> = new Set(["media/export.notEnoughSpace", "media/write-check.diskFull"]);

/** The remedies per error code, the first being the main button; every other error offers only “Erneut versuchen”. */
const REMEDIES_BY_CODE: Readonly<Record<string, readonly ExportFailureRemedy[]>> = {
  "media/export.notEnoughSpace": ["otherDir", "retryAfterFreeingSpace", "smallerVideo"],
  "media/write-check.diskFull": ["otherDir", "retryAfterFreeingSpace", "smallerVideo"],
  "media/write-check.fileOpenElsewhere": ["retry", "otherDir"],
  "media/write-check.someFileOpenElsewhere": ["retry", "otherDir"],
  "media/write-check.noWriteAccess": ["otherDir", "retry"],
  "media/write-check.isFolder": ["otherDir", "retry"],
  "media/export.pathTooLong": ["otherDir", "retry"],
  "media/export.exportDirMissing": ["otherDir", "retry"],
  "media/export.originalInFolder": ["otherDir", "retry"],
  "media/export.projectFileInFolder": ["otherDir", "retry"],
};

/** What the space is missing for, as far as the error says. */
function getSpaceNeed(error: WireError): ExportSpaceNeed | null {
  const { forWhat } = error.params;
  return forWhat === "montageVideo" || forWhat === "originals" || forWhat === "workDir" ? forWhat : null;
}

/** What the card of a failed export needs to know about its error. */
export interface ExportFailureDiagnosis {
  /** Whether the export folder lacks space; the card then writes the sentence itself, with the amount. */
  isAboutSpace: boolean;
  /** What the space is missing for; `null`: not said, or not about space. */
  spaceNeed: ExportSpaceNeed | null;
  /** The remedies, the first being the main button. */
  remedies: readonly ExportFailureRemedy[];
  /** The frame height “Dieses Mal in …” would export in; `null` where that remedy is not offered. */
  smallerVideoHeight: number | null;
}

/**
 * Reads the error of a failed export.
 *
 * @param videoHeight The frame height of the defaults; the next smaller one is offered once, unless it is the smallest
 *   already or the space is not missing for the montage video.
 */
export function diagnoseExportFailure(
  error: WireError,
  videoHeight: number,
  includesVideo: boolean,
): ExportFailureDiagnosis {
  const isAboutSpace = SPACE_ERROR_CODES.has(error.code);
  const spaceNeed = isAboutSpace ? getSpaceNeed(error) : null;
  const smallerVideoHeight = RESOLUTIONS.findLast((height) => height < videoHeight) ?? null;
  const offersSmallerVideo =
    includesVideo && smallerVideoHeight !== null && (spaceNeed === null || spaceNeed === "montageVideo");
  const remedies = (REMEDIES_BY_CODE[error.code] ?? ["retry"]).filter(
    (remedy) => remedy !== "smallerVideo" || offersSmallerVideo,
  );
  return { isAboutSpace, spaceNeed, remedies, smallerVideoHeight: offersSmallerVideo ? smallerVideoHeight : null };
}
