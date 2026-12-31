/**
 * Checks before an export writes anything: names, protected files, files of the person, files of the last export that
 * someone changed since, path length, drive, space, locked files,
 * permissions. If one fails, the folder and what lies in it are as before.
 *
 * Context: `exportSession` (`export.ts`) runs them once it knows which files it writes and which ones it keeps.
 */
import { statSync } from "node:fs";
import { mkdir, readFile, rmdir } from "node:fs/promises";
import { basename, dirname, resolve } from "node:path";
import { MANIFEST_NAME } from "../dataset/dataset.ts";
import { EXPORT_ERRORS } from "./export-errors.ts";
import { getFileStampText, isFileChangedSince, MISSING_FILE_STAMP } from "./export-keep.ts";
import { isSameFile, type ProtectionCheck } from "./folder/export-protection.ts";
import { ensureSpace, type SpaceNeed } from "./folder/export-space.ts";
import { createForeignFileCheck } from "./folder/export-ownership.ts";
import { getOutPath, getPartFilePath } from "./export-write.ts";
import { computeFileSha256 } from "../import/hash.ts";
import { parseManifest, type OriginalCopy } from "./originals-copy.ts";
import { ensureFolderWritable, ensureWritable } from "./write-check.ts";

/** What `prepareFolder` checks. */
export interface FolderChecks {
  outFolder: string;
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
  /** Cancels reading the files whose stamp is off (`findChangedFile`). */
  abortSignal: AbortSignal | undefined;
  /** How many of the files whose stamp is off are read, and how many there are. */
  onStampCheckProgress: ((doneCount: number, totalCount: number) => void) | undefined;
}

/**
 * Files whose stamp is off from the last export's, but which lie there as an export wrote them: the stamp each had when
 * it was read (`getFileStampText`), by its name.
 */
export type VouchedFileStamps = ReadonlyMap<string, string>;

/** What `prepareFolder` leaves for the export that follows. */
export interface PreparedFolder {
  /** Takes back a folder created here, as long as nothing lies in it; for an export that ends before writing. */
  removeCreatedFolders: () => Promise<void>;
  vouchedFileStamps: VouchedFileStamps;
}

/** Files the export would replace or take out, and of which the stamps leave open whether someone changed them. */
interface UnprovenFiles {
  /** The stamp is off from the one the last export noted (`isFileChangedSince`). */
  offStamp: readonly string[];
  /** The project file knows no stamp: it is from before the export in the folder (opened from an older backup). */
  withoutStamp: readonly string[];
}

/** Longest path most Windows programs can open, in characters (260 with the closing zero). */
const MAX_WINDOWS_PATH_LENGTH = 259;

/** Runs all checks and creates the folder if it is missing. */
export async function prepareFolder(folderChecks: FolderChecks): Promise<PreparedFolder> {
  const { outFolder, fileNamesToWrite, fileNamesToRemove, isProtected } = folderChecks;
  ensureNothingProtectedOverwritten(folderChecks);
  ensureNothingForeignOverwritten(folderChecks);
  const vouchedFileStamps = await ensureNothingChangedLost(folderChecks);
  const pathsToWrite = fileNamesToWrite.map((fileName) => getOutPath(outFolder, fileName));
  ensurePathLengths(pathsToWrite);
  const parentFolder = dirname(resolve(outFolder));
  requireExportFolder(parentFolder);
  await ensureSpace(folderChecks.spaceNeeds);
  // Report locked or read-only files (e.g. still open in Word) right away, not only after the video.
  const pathsToRemove = fileNamesToRemove.map((fileName) => getOutPath(outFolder, fileName));
  await ensureWritable([...pathsToWrite, ...pathsToRemove].filter((path) => !isProtected(path)));
  const firstCreatedFolder = await mkdir(outFolder, { recursive: true });
  const removeCreatedFolders = async () => {
    if (firstCreatedFolder === undefined) return;
    // `rmdir` only removes empty folders.
    await rmdir(outFolder).catch(() => {});
    if (resolve(firstCreatedFolder) !== resolve(outFolder)) await rmdir(firstCreatedFolder).catch(() => {});
  };
  try {
    await ensureFolderWritable(outFolder);
  } catch (error) {
    await removeCreatedFolders();
    throw error;
  }
  return { removeCreatedFolders, vouchedFileStamps };
}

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
 * @throws `media/export.exportFolderMissing`
 */
export function requireExportFolder(folder: string): void {
  if (!statSync(folder, { throwIfNoEntry: false })?.isDirectory()) throw EXPORT_ERRORS.exportFolderMissing({ folder });
}

/** Throws if the export would overwrite the open project file or an original. */
function ensureNothingProtectedOverwritten({
  outFolder,
  fileNamesToWrite,
  copies,
  projectFile,
  isProtected,
}: FolderChecks): void {
  if (projectFile.copyName && isSameFile(getOutPath(outFolder, projectFile.copyName), projectFile.openPath))
    throw EXPORT_ERRORS.projectFileInFolder();
  const sourceByCopyPath = new Map(copies.map((copy) => [copy.path, copy.source]));
  for (const fileName of fileNamesToWrite) {
    const path = getOutPath(outFolder, fileName);
    if (!isProtected(path)) continue;
    // An original that lies in the place of its own copy is not written.
    const source = sourceByCopyPath.get(fileName);
    if (!source || !isSameFile(source.originalPath, path))
      throw EXPORT_ERRORS.originalInFolder({ fileName: basename(path) });
  }
}

/** Throws if a file the export would write lies there already and is the person's. */
function ensureNothingForeignOverwritten({
  outFolder,
  fileNamesToWrite,
  ownFileNames,
  isProtected,
}: FolderChecks): void {
  const isForeignFile = createForeignFileCheck(outFolder, ownFileNames);
  // An original in the place of its own copy is not written (`ensureNothingProtectedOverwritten`).
  const foreignFileName = fileNamesToWrite.find(
    (fileName) => isForeignFile(fileName) && !isProtected(getOutPath(outFolder, fileName)),
  );
  if (foreignFileName)
    throw EXPORT_ERRORS.foreignFileInFolder({ folderName: basename(outFolder), fileName: foreignFileName });
}

/**
 * Throws if the export would replace or take out one of Feldspur's files that someone changed since the last export:
 * it holds work of the person's. A file whose stamp is off does not stop the export if the checksum list in the folder
 * vouches for it (`findChangedFile`). A copy of an original with the size of its original only shows when it is read
 * (`ExportFolder.claim`).
 *
 * @returns The files whose stamp is off, but which are unchanged, for `ExportFolder`.
 */
async function ensureNothingChangedLost(folderChecks: FolderChecks): Promise<VouchedFileStamps> {
  const { outFolder, fileNamesToWrite, fileNamesToRemove, fileStampsAtLastExport, isProtected } = folderChecks;
  const fileNamesInFolder = [...fileNamesToWrite, ...fileNamesToRemove].filter((fileName) => {
    const path = getOutPath(outFolder, fileName);
    // An original or the open project file is neither replaced nor taken out.
    return !isProtected(path) && getFileStampText(path) !== MISSING_FILE_STAMP;
  });
  const unprovenFiles: UnprovenFiles = {
    offStamp: fileNamesInFolder.filter((fileName) =>
      isFileChangedSince(getOutPath(outFolder, fileName), fileStampsAtLastExport[fileName]),
    ),
    withoutStamp: fileNamesInFolder.filter((fileName) => fileStampsAtLastExport[fileName] === undefined),
  };
  const { vouchedFileStamps, changedFileName } = await findChangedFile(unprovenFiles, folderChecks);
  if (changedFileName !== null)
    throw EXPORT_ERRORS.changedFileInFolder({ folderName: basename(outFolder), fileName: changedFileName });
  return vouchedFileStamps;
}

/**
 * Sorts files whose stamp is off from the last export's: someone changed them, or they only look like it. The checksum
 * list in the folder tells: a file it names with the checksum the file has now lies there as an export wrote it. It only
 * got another time (the folder was copied without times or restored from a backup, a FAT drive after the clocks
 * changed), or it comes from an export the project file does not remember (opened from an older backup); either way it
 * holds nothing of the person's. The list may be older than the last export: a checksum that fits is proof all the
 * same. The list itself is not in it, and holds only what is derived from the other files: it counts as long as it is
 * nothing but a checksum list.
 *
 * A file without a stamp counts as changed if the list names it with another checksum. If the list says nothing about
 * it, nobody knows, and it is replaced as it always was. A list that is not the export's own (`ownFileNames`) says
 * nothing at all: someone may have made it after changing the files.
 *
 * Reads each of the files completely, also a montage video of several GB. Hence nothing is read if the list is missing
 * or does not name one of them: then that one counts as changed.
 *
 * @returns `vouchedFileStamps`: the stamp each file had when it was read and found unchanged, by its name;
 *   `changedFileName`: the first file nothing vouches for, null if there is none.
 */
async function findChangedFile(
  { offStamp, withoutStamp }: UnprovenFiles,
  { outFolder, ownFileNames, abortSignal, onStampCheckProgress }: FolderChecks,
): Promise<{ vouchedFileStamps: Map<string, string>; changedFileName: string | null }> {
  const vouchedFileStamps = new Map<string, string>();
  if (offStamp.length + withoutStamp.length === 0) return { vouchedFileStamps, changedFileName: null };
  const listStampText = getFileStampText(getOutPath(outFolder, MANIFEST_NAME));
  const listText = ownFileNames.includes(MANIFEST_NAME)
    ? await readFile(getOutPath(outFolder, MANIFEST_NAME), "utf8").catch(() => "")
    : "";
  const checksumByFileName = new Map(parseManifest(listText).map(({ sha, path }) => [path, sha]));
  const isUnlisted = (fileName: string) =>
    fileName === MANIFEST_NAME ? !isChecksumListOnly(listText) : !checksumByFileName.has(fileName);
  const unlistedFileName =
    offStamp.find(isUnlisted) ?? withoutStamp.find((fileName) => fileName === MANIFEST_NAME && isUnlisted(fileName));
  if (unlistedFileName !== undefined) return { vouchedFileStamps, changedFileName: unlistedFileName };
  const fileNames = [...offStamp, ...withoutStamp.filter((fileName) => !isUnlisted(fileName))];
  for (const [index, fileName] of fileNames.entries()) {
    onStampCheckProgress?.(index, fileNames.length);
    if (fileName === MANIFEST_NAME) {
      vouchedFileStamps.set(fileName, listStampText);
      continue;
    }
    const path = getOutPath(outFolder, fileName);
    const stampText = getFileStampText(path);
    const checksum = await computeFileSha256(path, { abortSignal });
    // Saved while it was read: what was read is not what lies there now.
    if (checksum !== checksumByFileName.get(fileName) || getFileStampText(path) !== stampText)
      return { vouchedFileStamps, changedFileName: fileName };
    vouchedFileStamps.set(fileName, stampText);
  }
  onStampCheckProgress?.(fileNames.length, fileNames.length);
  return { vouchedFileStamps, changedFileName: null };
}

/** Whether a text is a checksum list and nothing else: every line of it states a checksum. */
function isChecksumListOnly(text: string): boolean {
  const lineCount = text.split(/\r?\n/).filter((line) => line !== "").length;
  return lineCount > 0 && parseManifest(text).length === lineCount;
}
