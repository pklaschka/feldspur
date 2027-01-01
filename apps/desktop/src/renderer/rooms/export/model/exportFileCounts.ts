/** Counts over the files of an export: what a check found, what the next export does. */
import type { FolderCheck, SessionExportOverview } from "../../../../shared/api/index.ts";

/** How many files of a checked folder differ from its checksum list: changed or missing. */
export function countDeviatingFiles(folderCheck: FolderCheck) {
  return folderCheck.changedFileNames.length + folderCheck.missingFileNames.length;
}

/** How many files the next export writes, and how many it handles at all (written or left in the folder). */
export function countNextExportFiles(sessionExportOverview: SessionExportOverview) {
  const handledFiles = sessionExportOverview.plannedExportFiles.filter(
    ({ nextAction }) => nextAction === "write" || nextAction === "keep",
  );
  return {
    fileCount: handledFiles.length,
    writtenFileCount: handledFiles.filter(({ nextAction }) => nextAction === "write").length,
  };
}

/** Whether the next export leaves the montage video of the last one in the folder. */
export function isMontageVideoKept(sessionExportOverview: SessionExportOverview): boolean {
  return sessionExportOverview.plannedExportFiles.some(
    ({ exportFileKind, nextAction }) => exportFileKind === "montageVideo" && nextAction === "keep",
  );
}
