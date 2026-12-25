/**
 * Checks before an export writes anything: names, protected files, files of the person, files of the last export that
 * someone changed since, path length, drive, space, locked files,
 * permissions. If one fails, the folder and what lies in it are as before.
 *
 * Context: `exportSession` (`export.ts`) runs them once it knows which files it writes and which ones it keeps.
 */
import { statSync } from "node:fs";
import { mkdir, rmdir } from "node:fs/promises";
import { basename, dirname, resolve } from "node:path";
import { EXPORT_ERRORS } from "./export-errors.ts";
import { isFileChangedSince } from "./export-keep.ts";
import { isSameFile, type ProtectionCheck } from "./export-protection.ts";
import { ensureSpace, type SpaceNeed } from "./export-space.ts";
import { createForeignFileCheck } from "./export-ownership.ts";
import { getOutPath, getPartFilePath } from "./export-write.ts";
import type { OriginalCopy } from "./originals-copy.ts";
import { ensureFolderWritable, ensureWritable } from "./write-check.ts";

/** Longest path most Windows programs can open, in characters (260 with the closing zero). */
const MAX_WINDOWS_PATH_LENGTH = 259;

/**
 * Throws `media/export.pathTooLong` if a path is too long for Windows, counting the slightly longer part file too.
 *
 * @param platform For tests; elsewhere than on Windows (`win32`) nothing is checked.
 */
export function ensurePathLengths(paths: readonly string[], platform: NodeJS.Platform = process.platform): void {
  if (platform !== "win32") return;
  const longestPath = paths.toSorted((a, b) => getPartFilePath(b).length - getPartFilePath(a).length)[0];
  if (longestPath && getPartFilePath(longestPath).length > MAX_WINDOWS_PATH_LENGTH)
    throw EXPORT_ERRORS.pathTooLong({ longestPath });
}

/**
 * Makes sure the export folder is there. An export never creates it: a missing one mostly means that a drive is not
 * connected, and a new folder of the same name would fill the wrong disk.
 *
 * @throws `media/export.exportDirMissing`
 */
export function requireExportDir(dir: string): void {
  if (!statSync(dir, { throwIfNoEntry: false })?.isDirectory()) throw EXPORT_ERRORS.exportDirMissing({ dir });
}

/** What `prepareFolder` checks. */
export interface FolderChecks {
  outDir: string;
  /** Names of the files this export writes; without the kept ones. */
  fileNamesToWrite: readonly string[];
  /** Names of the files it takes out. */
  fileNamesToRemove: readonly string[];
  /** The files in the folder that Feldspur wrote (`getOwnFileNames`). */
  ownFileNames: readonly string[];
  /** The stamps the last export noted for its files (`ExportRecord.fileStamps`); empty if there was none. */
  fileStampsAtLastExport: Readonly<Record<string, string>>;
  copies: readonly OriginalCopy[];
  /** Name of the project file's copy and path of the open project file. */
  projectFile: { copyName: string | null; openPath: string };
  spaceNeeds: readonly SpaceNeed[];
  isProtected: ProtectionCheck;
}

/** Throws if the export would overwrite the open project file or an original. */
function ensureNothingProtectedOverwritten({
  outDir,
  fileNamesToWrite,
  copies,
  projectFile,
  isProtected,
}: FolderChecks): void {
  if (projectFile.copyName && isSameFile(getOutPath(outDir, projectFile.copyName), projectFile.openPath))
    throw EXPORT_ERRORS.projectFileInFolder();
  const sourceByCopyPath = new Map(copies.map((copy) => [copy.path, copy.source]));
  for (const fileName of fileNamesToWrite) {
    const path = getOutPath(outDir, fileName);
    if (!isProtected(path)) continue;
    // An original that lies in the place of its own copy is not written.
    const source = sourceByCopyPath.get(fileName);
    if (!source || !isSameFile(source.originalPath, path))
      throw EXPORT_ERRORS.originalInFolder({ fileName: basename(path) });
  }
}

/** Throws if a file the export would write lies there already and is the person's. */
function ensureNothingForeignOverwritten({ outDir, fileNamesToWrite, ownFileNames, isProtected }: FolderChecks): void {
  const isForeignFile = createForeignFileCheck(outDir, ownFileNames);
  // An original in the place of its own copy is not written (`ensureNothingProtectedOverwritten`).
  const foreignFileName = fileNamesToWrite.find(
    (fileName) => isForeignFile(fileName) && !isProtected(getOutPath(outDir, fileName)),
  );
  if (foreignFileName)
    throw EXPORT_ERRORS.foreignFileInFolder({ folderName: basename(outDir), fileName: foreignFileName });
}

/**
 * Throws if the export would replace or take out one of Feldspur's files that someone changed since the last export:
 * it holds work of the person's. A copy of an original with the size of its original only shows when it is read
 * (`ExportFolder.claim`).
 */
function ensureNothingChangedLost({
  outDir,
  fileNamesToWrite,
  fileNamesToRemove,
  fileStampsAtLastExport,
  isProtected,
}: FolderChecks): void {
  const changedFileName = [...fileNamesToWrite, ...fileNamesToRemove].find((fileName) => {
    const path = getOutPath(outDir, fileName);
    // An original or the open project file is neither replaced nor taken out.
    return !isProtected(path) && isFileChangedSince(path, fileStampsAtLastExport[fileName]);
  });
  if (changedFileName)
    throw EXPORT_ERRORS.changedFileInFolder({ folderName: basename(outDir), fileName: changedFileName });
}

/**
 * Runs all checks and creates the folder if it is missing.
 *
 * @returns Takes back a folder created here, as long as nothing lies in it; for an export that ends before writing.
 */
export async function prepareFolder(folderChecks: FolderChecks): Promise<() => Promise<void>> {
  const { outDir, fileNamesToWrite, fileNamesToRemove, isProtected } = folderChecks;
  ensureNothingProtectedOverwritten(folderChecks);
  ensureNothingForeignOverwritten(folderChecks);
  ensureNothingChangedLost(folderChecks);
  const pathsToWrite = fileNamesToWrite.map((fileName) => getOutPath(outDir, fileName));
  ensurePathLengths(pathsToWrite);
  const parentDir = dirname(resolve(outDir));
  requireExportDir(parentDir);
  await ensureSpace(folderChecks.spaceNeeds);
  // Report locked or read-only files (e.g. still open in Word) right away, not only after the video.
  const pathsToRemove = fileNamesToRemove.map((fileName) => getOutPath(outDir, fileName));
  await ensureWritable([...pathsToWrite, ...pathsToRemove].filter((path) => !isProtected(path)));
  const firstCreatedDir = await mkdir(outDir, { recursive: true });
  const removeCreatedDirs = async () => {
    if (firstCreatedDir === undefined) return;
    // `rmdir` only removes empty folders.
    await rmdir(outDir).catch(() => {});
    if (resolve(firstCreatedDir) !== resolve(outDir)) await rmdir(firstCreatedDir).catch(() => {});
  };
  try {
    await ensureFolderWritable(outDir);
  } catch (error) {
    await removeCreatedDirs();
    throw error;
  }
  return removeCreatedDirs;
}
