/**
 * What a collecting run in the gallery of the room “Material” comes to (`material.tsx`): taken over with remarks (files
 * skipped because they could not be read, a file without a time, one in a format the window cannot show) and with files
 * of another day.
 */
import type { WireError } from "@feldspur/core/errors";
import type { ImportResult } from "../../../shared/api/index.ts";
import { SESSION_VIEW } from "../fixtures/index.ts";

/** Six files taken over, one skipped, and two about which the note says something. */
export const WITH_REMARKS: ImportResult = {
  added: 6,
  duplicates: 1,
  relinked: 0,
  found: {
    fileCountBySourceKind: { video: 1, photo: 5 },
    devices: 1,
    startPlainDateTimeMs: 37_142_000,
    endPlainDateTimeMs: 37_900_000,
    durationMs: 448_000,
  },
  warnings: [
    { sourceId: "f14", fileName: "IMG_0234.jpg", warningKind: "noTime" },
    { sourceId: "f9", fileName: "IMG_0418.HEIC", warningKind: "notShownInApp" },
  ],
  skipped: {
    code: "main/ipc/sessions.filesSkipped",
    origin: "main/ipc/sessions",
    kind: "outside",
    params: { count: 1, total: 7 },
    message: 'main/ipc/sessions.filesSkipped {"count":1,"total":7} [1 Einzelfehler]',
    channel: "session:import",
    errors: [
      {
        ...createUnreadableError("DSC_0090.MOV", "EIO", "i/o error, read"),
        code: "media/import.fileDamaged",
        message: 'media/import.fileDamaged {"fileName":"DSC_0090.MOV"}',
      },
    ],
  },
  linkedGoProChapterCount: 0,
  skippedPaths: ["/Volumes/Feld/DSC_0090.MOV"],
  otherDates: [],
  sessionView: SESSION_VIEW,
};

/** Three photos taken over that the camera dates to the day after the session. */
export const WITH_OTHER_DATE: ImportResult = {
  ...WITH_REMARKS,
  added: 3,
  duplicates: 0,
  warnings: [],
  skipped: null,
  skippedPaths: [],
  otherDates: [{ plainDateString: "2026-09-15", sourceIds: ["f9", "f14", "f10"] }],
};

function createUnreadableError(fileName: string, code: string, message: string): WireError {
  return {
    code: "media/import.fileUnreadable",
    origin: "media/import",
    kind: "outside",
    params: { fileName },
    message: `media/import.fileUnreadable ${JSON.stringify({ fileName })}`,
    cause: { name: "Error", message: `${code}: ${message}`, code },
  };
}
