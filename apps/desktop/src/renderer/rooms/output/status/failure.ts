/**
 * What the card of a failed export offers, by the error's code: which ways out, and for errors about space what the
 * space is missing for. Pure, so the table can be tested.
 */
import type { WireError } from "@feldspur/core/errors";
import { RESOLUTIONS } from "@feldspur/media/layout";
import type { ExportSpaceNeed } from "../../../../shared/api.ts";

/** The ways out a failed export can offer, in no order. */
const FAILURE_WAYS_OUT = {
  /** “Erneut versuchen”, into the same folder. */
  retry: true,
  /** “Platz geschaffen, erneut versuchen”: the same, worded for a full drive. */
  retryAfterFreeingSpace: true,
  /** “In anderen Ordner ausgeben…”. */
  otherDir: true,
  /** “Dieses Mal in 540p ausgeben”: the next smaller resolution, once. */
  smallerVideo: true,
} as const satisfies Record<string, true>;
/** A way out of a failed export (`FAILURE_WAYS_OUT`). */
export type FailureWayOut = keyof typeof FAILURE_WAYS_OUT;

/** The errors about space in the output folder. */
const SPACE_ERROR_CODES: ReadonlySet<string> = new Set(["media/export.notEnoughSpace", "media/write-check.diskFull"]);

/** The ways out per error code, the first being the main button; every other error offers only “Erneut versuchen”. */
const WAYS_OUT_BY_CODE: Readonly<Record<string, readonly FailureWayOut[]>> = {
  "media/export.notEnoughSpace": ["otherDir", "retryAfterFreeingSpace", "smallerVideo"],
  "media/write-check.diskFull": ["otherDir", "retryAfterFreeingSpace", "smallerVideo"],
  "media/write-check.fileOpenElsewhere": ["retry", "otherDir"],
  "media/write-check.someFileOpenElsewhere": ["retry", "otherDir"],
  "media/write-check.noWriteAccess": ["otherDir", "retry"],
  "media/write-check.isFolder": ["otherDir", "retry"],
  "media/export.pathTooLong": ["otherDir", "retry"],
  "media/export.outputDirMissing": ["otherDir", "retry"],
  "media/export.originalInFolder": ["otherDir", "retry"],
  "media/export.projectFileInFolder": ["otherDir", "retry"],
};

/** What the space is missing for, as far as the error says. */
function getSpaceNeed(error: WireError): ExportSpaceNeed | null {
  const { forWhat } = error.params;
  return forWhat === "montageVideo" || forWhat === "originals" || forWhat === "workDir" ? forWhat : null;
}

/** What the card of a failed export needs to know about its error. */
export interface ExportFailure {
  /** Whether the output folder lacks space; the card then writes the sentence itself, with the amount. */
  isAboutSpace: boolean;
  /** What the space is missing for; `null`: not said, or not about space. */
  spaceNeed: ExportSpaceNeed | null;
  /** The ways out, the first being the main button. */
  waysOut: readonly FailureWayOut[];
  /** The frame height “Dieses Mal in …” would export in; `null` where that way out is not offered. */
  smallerVideoHeight: number | null;
}

/**
 * Reads the error of a failed export.
 *
 * @param videoHeight The frame height of the defaults; the next smaller one is offered once, unless it is the smallest
 *   already or the space is not missing for the montage video.
 */
export function getExportFailure(error: WireError, videoHeight: number, includesVideo: boolean): ExportFailure {
  const isAboutSpace = SPACE_ERROR_CODES.has(error.code);
  const spaceNeed = isAboutSpace ? getSpaceNeed(error) : null;
  const smallerVideoHeight = RESOLUTIONS.findLast((height) => height < videoHeight) ?? null;
  const offersSmallerVideo =
    includesVideo && smallerVideoHeight !== null && (spaceNeed === null || spaceNeed === "montageVideo");
  const waysOut = (WAYS_OUT_BY_CODE[error.code] ?? ["retry"]).filter(
    (wayOut) => wayOut !== "smallerVideo" || offersSmallerVideo,
  );
  return { isAboutSpace, spaceNeed, waysOut, smallerVideoHeight: offersSmallerVideo ? smallerVideoHeight : null };
}
