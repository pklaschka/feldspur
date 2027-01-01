/** What an export left in its folder: the later export compares with it and may keep files. */
import type { ExportRecord } from "@feldspur/core";

/**
 * What lies in the session's export folder from an export, as the project file remembers it: which files, and what
 * tells the next export whether it may leave them there.
 */
export type ExportFolderState = Pick<ExportRecord, "files" | "reusableFileKeys" | "fileStamps"> &
  // Left out while an export runs: only its record says whether it finished.
  Partial<Pick<ExportRecord, "isIncomplete">>;
