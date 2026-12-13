/**
 * What a collecting run in the gallery of the room “Material” comes to (`material.tsx`): taken over with remarks (files
 * skipped for their format or because they could not be read, a file without a time) and with files of another day.
 */
import type { WireError } from "@feldspur/core/errors";
import type { ImportResult } from "../../shared/api.ts";
import { VIEW } from "./fixtures.ts";

const createUnreadableError = (fileName: string, code: string, message: string): WireError => ({
  code: "media/import.fileUnreadable",
  origin: "media/import",
  kind: "outside",
  params: { fileName },
  message: `media/import.fileUnreadable ${JSON.stringify({ fileName })}`,
  cause: { name: "Error", message: `${code}: ${message}`, code },
});

/** Five files taken over, two skipped, and one about which something stayed unknown. */
export const WITH_REMARKS: ImportResult = {
  added: 5,
  duplicates: 1,
  relinked: 0,
  found: {
    kinds: { video: 1, photo: 4 },
    devices: 1,
    fromPlainDateTimeMs: 37_142_000,
    toPlainDateTimeMs: 37_900_000,
    durationMs: 448_000,
  },
  warnings: [{ fileName: "IMG_0234.jpg", kind: "noTime" }],
  skipped: {
    code: "main/ipc/sessions.filesSkipped",
    origin: "main/ipc/sessions",
    kind: "outside",
    params: { count: 2, total: 7 },
    message: 'main/ipc/sessions.filesSkipped {"count":2,"total":7} [2 Einzelfehler]',
    channel: "session:import",
    errors: [
      {
        code: "media/import.formatNotShown",
        origin: "media/import",
        kind: "input",
        params: { fileName: "IMG_0418.HEIC", kind: "photo" },
        message: 'media/import.formatNotShown {"fileName":"IMG_0418.HEIC","kind":"photo"}',
      },
      {
        ...createUnreadableError("DSC_0090.MOV", "EIO", "i/o error, read"),
        code: "media/import.fileDamaged",
        message: 'media/import.fileDamaged {"fileName":"DSC_0090.MOV"}',
      },
    ],
  },
  skippedPaths: ["/Volumes/Feld/IMG_0418.HEIC", "/Volumes/Feld/DSC_0090.MOV"],
  otherDays: [],
  view: VIEW,
};

/** Three photos taken over that the camera dates to the day after the session. */
export const WITH_OTHER_DAY: ImportResult = {
  ...WITH_REMARKS,
  added: 3,
  duplicates: 0,
  warnings: [],
  skipped: null,
  skippedPaths: [],
  otherDays: [{ date: "2026-09-15", sourceIds: ["f9", "f14", "f10"] }],
};
