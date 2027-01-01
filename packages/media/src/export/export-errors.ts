/**
 * The errors of an export (`media/export.…`), in one place because its parts throw them: the plan before writing
 * (`export-check.ts`, `export-space.ts`) and `export.ts`.
 */
import { defineErrors, type ErrorsOf, defineOutsideError, defineStateError } from "@feldspur/core/errors";
import type { ExportSpaceNeed } from "./export-files.shared.ts";

/** Creates the errors of an export by name. */
export const EXPORT_ERRORS = defineErrors("media/export", {
  onlyContext: defineStateError(),
  nothingTimed: defineStateError(),
  /** Nobody knows the session's date yet; folder, documents and metadata would carry an invented one. */
  dateMissing: defineStateError(),
  projectFileInFolder: defineStateError(),
  originalInFolder: defineStateError<{ fileName: string }>(),
  /** A file the export would write lies in the session's folder already, and Feldspur did not write it. */
  foreignFileInFolder: defineStateError<{ folderName: string; fileName: string }>(),
  /**
   * A file the export would replace or take out is one of the last export that someone changed since
   * (`isFileChangedSince`).
   */
  changedFileInFolder: defineStateError<{ folderName: string; fileName: string }>(),
  /** The folder the session's folder goes into is not there (a drive is unplugged). */
  exportFolderMissing: defineOutsideError<{ folder: string }>(),
  /** The session's folder disappeared while the export wrote into it: renamed, moved or deleted. */
  sessionExportFolderGone: defineOutsideError<{ folderName: string }>(),
  notEnoughSpace: defineOutsideError<{ missingBytes: number; forWhat: ExportSpaceNeed }>(),
  pathTooLong: defineOutsideError<{ longestPath: string }>(),
});
/** Errors of an export; their texts are in `apps/desktop/src/renderer/errors/texts/`. */
export type MediaExportErrors = ErrorsOf<typeof EXPORT_ERRORS>;
