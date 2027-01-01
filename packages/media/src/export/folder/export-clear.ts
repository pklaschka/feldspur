/**
 * Clearing a session's export folder before an export writes into it: what no longer belongs to the export goes, and so
 * do the files that describe the folder as a whole. Only files that Feldspur wrote and nobody changed since.
 *
 * Context: `writeFolder` (`export.ts`) asks which files go, checks them once before anything changes, and clears.
 */
import { rm } from "node:fs/promises";
import { join } from "node:path";
import type { ExportFolder } from "./export-folder.ts";
import type { FolderPlan } from "./export-folder-plan.ts";
import type { ProtectionCheck } from "./export-protection.ts";
import { log } from "../../log.ts";
import { ORIGINALS_FOLDER } from "../export-files.shared.ts";
import { getOutPath, pruneOriginalsFolder, removeLeftPartFiles } from "../writing/index.ts";

/**
 * The files `clearFolder` takes out: what does not belong to this export, and checksum list, LIESMICH and metadata also
 * if they are written again, because until then they would describe a folder of two exports. Never a file of the
 * person's, an original or the open project file (see `export-protection.ts`).
 */
export function getFileNamesToClear(
  outFolder: string,
  { exportNames, leftoverFileNames }: FolderPlan,
  folder: ExportFolder,
  isProtected: ProtectionCheck,
): string[] {
  const describingFileNames = (["checksumList", "readme", "roCrate"] as const).flatMap(
    (exportFileKind) => exportNames.fileNamesByExportFileKind.get(exportFileKind) ?? [],
  );
  return [...describingFileNames, ...leftoverFileNames].filter((fileName) => {
    // Not what the person puts there from now on either: only what lay there at the start is taken out.
    if (!folder.isOwnFileInFolder(fileName)) return false;
    if (!isProtected(getOutPath(outFolder, fileName))) return true;
    log("export", `stays because it is an original or the open project file: ${fileName}`);
    return false;
  });
}

/** Takes out of the folder what does not belong to this export, and what an unfinished one left. */
export async function clearFolder(
  outFolder: string,
  fileNamesToClear: readonly string[],
  { leftoverFileNames }: FolderPlan,
  folder: ExportFolder,
): Promise<void> {
  const hadOriginals = leftoverFileNames.some((fileName) => fileName.startsWith(`${ORIGINALS_FOLDER}/`));
  for (const fileName of fileNamesToClear) {
    folder.requireUnchanged(fileName);
    await rm(getOutPath(outFolder, fileName), { force: true, maxRetries: 3, retryDelay: 100 });
    folder.forget(fileName);
  }
  log("export", `cleared away what is not included this time: ${leftoverFileNames.join(", ") || "nothing"}`);
  await removeLeftPartFiles(outFolder);
  await removeLeftPartFiles(join(outFolder, ORIGINALS_FOLDER), { recursive: true });
  if (hadOriginals) await pruneOriginalsFolder(outFolder);
}
