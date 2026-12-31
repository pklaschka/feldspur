/**
 * The inventory of a session's export folder while an export runs: which files in it are Feldspur's own, the stamp each
 * was written with, and the keys of those that can be kept. It is also the guard of what the person changed: before a
 * file is replaced or taken out, the export asks here (`claim`, `requireUnchanged`), and a file of the person's stops
 * it. The rule as a whole: `packages/media/README.md`, “Schutz dessen, was Menschen geändert haben”.
 *
 * Context: `ExportFolder` (`export-folder.ts`) keeps one and passes every change on to the project file.
 */
import { existsSync } from "node:fs";
import { basename } from "node:path";
import type { ReusableFileKeys } from "@feldspur/core";
import { EXPORT_ERRORS } from "../export-errors.ts";
import { createForeignFileCheck } from "./export-ownership.ts";
import { toPathKey } from "../../same-path.ts";
import { type ExportFileKind, getExportFileKind } from "../export-files.shared.ts";
import type { ExportFolderState } from "../export-folder-state.ts";
import {
  getFileStampText,
  getSizeBytesFromStamp,
  isFileChangedSince,
  MISSING_FILE_STAMP,
  type VouchedFileStamps,
} from "../last-export/index.ts";
import { getOutPath, getPartFilePath } from "../writing/index.ts";

/** What `ExportFolderInventory` starts from, and whom it tells. */
export interface ExportFolderInventoryOptions {
  folder: string;
  /** The names of all files this export writes or keeps. */
  fileNamesOfExport: readonly string[];
  /** Keys of the files as this export writes them. */
  reusableFileKeys: ReusableFileKeys;
  /** The files in the folder that Feldspur wrote (`getOwnFileNames`). */
  ownFileNames: readonly string[];
  /** What the last export left in this folder; undefined if there was none. */
  lastExportState: ExportFolderState | undefined;
  /**
   * Files whose stamp is off from the last export's, but which the checksum list vouched for, with the stamp they had
   * then (`prepareFolder`).
   */
  vouchedFileStamps: VouchedFileStamps;
  /** A place was claimed: the project file has to know before the new file gets its name. */
  onClaim: () => void;
}

/** What lay in the place of a file when `claim` was called for it first. */
interface FileClaim {
  /** The stamp noted for the file until then, which `claim` took back; undefined if none was known. */
  notedStamp: string | undefined;
  /** The stamp it really had (`getFileStampText`); “missing” if the place was free. */
  stampThen: string;
  /**
   * The stamp of the complete new file, read before it got its name (renaming leaves it as it is). Read afterwards, it
   * could be that of a file the person saved in the moment between.
   */
  newFileStamp: string;
}

export class ExportFolderInventory {
  readonly #options: ExportFolderInventoryOptions;
  /** Files in the folder that belong to this or the last export, with their stamps (undefined: none known). */
  readonly #stampByFileName: Map<string, string | undefined>;
  /** The files whose place this export was about to take (`claim`), by name. */
  readonly #claimByFileName = new Map<string, FileClaim>();
  readonly #keysInFolder: ReusableFileKeys;
  readonly #isForeignSinceStart: (fileName: string) => boolean;
  /**
   * The places of this export's files where nothing lay when it began, and those it cleared (`toPathKey`): a file that
   * turns up in one of them before the export puts its own there is the person's, whatever lay there at the last export.
   */
  readonly #freePlacePathKeys: Set<string>;

  constructor(options: ExportFolderInventoryOptions) {
    this.#options = options;
    const { folder, ownFileNames, lastExportState } = options;
    this.#isForeignSinceStart = createForeignFileCheck(folder, ownFileNames);
    this.#freePlacePathKeys = new Set(
      options.fileNamesOfExport
        .map((fileName) => this.#getPath(fileName))
        .filter((path) => !existsSync(path))
        .map(toPathKey),
    );
    this.#stampByFileName = new Map(
      ownFileNames
        .filter((fileName) => existsSync(this.#getPath(fileName)))
        .map((fileName) => [fileName, lastExportState?.fileStamps[fileName]]),
    );
    this.#keysInFolder = lastExportState
      ? { ...lastExportState.reusableFileKeys }
      : { montageVideo: null, documentVariables: null, companionLog: null };
    for (const [fileName, fileStamp] of options.vouchedFileStamps) this.#noteVouchedFile(fileName, fileStamp);
  }

  /**
   * A file the checksum list vouched for lies there as an export wrote it: from now on its stamp is the one it had
   * when it was read, so that it does not look changed again if this export ends before it is replaced (the list is
   * gone by then). Which export wrote it is not known, maybe one the project file does not remember: its key goes, so
   * that no later export keeps it for the file its record describes.
   */
  #noteVouchedFile(fileName: string, fileStamp: string): void {
    if (!this.#stampByFileName.has(fileName)) return;
    this.#stampByFileName.set(fileName, fileStamp);
    const exportFileKind = getExportFileKind(fileName);
    if (hasKey(exportFileKind, this.#keysInFolder)) this.#keysInFolder[exportFileKind] = null;
  }

  #getPath(fileName: string): string {
    return getOutPath(this.#options.folder, fileName);
  }

  /** What lies in the folder now: finished files of this export, and those of the last one not replaced yet. */
  getFolderState(): ExportFolderState {
    return {
      files: [...this.#stampByFileName.keys()],
      reusableFileKeys: { ...this.#keysInFolder },
      fileStamps: Object.fromEntries(
        [...this.#stampByFileName].filter((entry): entry is [string, string] => entry[1] !== undefined),
      ),
    };
  }

  /** The size of a file in bytes as its stamp says; null if no stamp is noted for it. */
  getSizeBytes(fileName: string): number | null {
    return getSizeBytesFromStamp(this.#stampByFileName.get(fileName));
  }

  /** Whether a file is one of Feldspur's own that lies in the folder: from the last export, or finished by this one. */
  isOwnFileInFolder(fileName: string): boolean {
    return this.#stampByFileName.has(fileName);
  }

  /** Whether a file of this name lies in the folder that is the person's, also one put there while the export runs. */
  #isForeign(fileName: string): boolean {
    if (this.#stampByFileName.has(fileName)) return false;
    const path = this.#getPath(fileName);
    return this.#isForeignSinceStart(fileName) || (this.#freePlacePathKeys.has(toPathKey(path)) && existsSync(path));
  }

  /** Whether someone changed a file since it was noted, by this export or the last one (`isFileChangedSince`). */
  isChanged(fileName: string): boolean {
    return isFileChangedSince(this.#getPath(fileName), this.#stampByFileName.get(fileName));
  }

  /**
   * To be called before a file of the last export is replaced or taken out. Such a file holds work of the person's if
   * someone changed it since (`isFileChangedSince`), and stays as it is. A file without a stamp is replaced as it
   * always was: nothing tells whether it was changed. Nothing is read here: a file the checksum list vouched for
   * before the export began counts by the stamp it had then.
   *
   * @throws `media/export.changedFileInFolder`
   */
  requireUnchanged(fileName: string): void {
    if (this.isChanged(fileName))
      throw EXPORT_ERRORS.changedFileInFolder({ folderName: basename(this.#options.folder), fileName });
  }

  /**
   * To be called when a file is complete, right before it gets its name, and again before each further attempt. From
   * then on it counts as Feldspur's own, so that a crash the moment after does not leave one that nobody owns up to.
   *
   * @throws `media/export.foreignFileInFolder` if the person has put a file of that name there meanwhile.
   * @throws `media/export.changedFileInFolder` if they changed the one of the last export that lies there, before or
   *   while this export ran (a copy of an original with the size of its original only shows when it is read).
   */
  claim(fileName: string): void {
    if (!this.#claimByFileName.has(fileName)) this.#noteClaim(fileName);
    const { stampThen } = this.#claimByFileName.get(fileName)!;
    // Once more, also the first time: noting the claim in the project file took a moment, and between two attempts the
    // person may have saved the file another program held.
    const stampNow = getFileStampText(this.#getPath(fileName));
    if (stampNow === stampThen || stampNow === MISSING_FILE_STAMP) return;
    const folderName = basename(this.#options.folder);
    throw stampThen === MISSING_FILE_STAMP
      ? EXPORT_ERRORS.foreignFileInFolder({ folderName, fileName })
      : EXPORT_ERRORS.changedFileInFolder({ folderName, fileName });
  }

  /**
   * The first `claim` for a file: checks what lies in its place, and takes back the stamp noted for it. That stamp no
   * longer holds: after a crash between renaming and `noteFinished` it would make Feldspur's new file look like one
   * someone changed.
   */
  #noteClaim(fileName: string): void {
    const path = this.#getPath(fileName);
    const stampThen = getFileStampText(path);
    if (this.#isForeign(fileName))
      throw EXPORT_ERRORS.foreignFileInFolder({ folderName: basename(this.#options.folder), fileName });
    this.requireUnchanged(fileName);
    const isNoted = this.#stampByFileName.has(fileName);
    const notedStamp = this.#stampByFileName.get(fileName);
    const newFileStamp = getFileStampText(getPartFilePath(path));
    this.#claimByFileName.set(fileName, { notedStamp, stampThen, newFileStamp });
    if (isNoted && notedStamp === undefined) return;
    this.#stampByFileName.set(fileName, undefined);
    this.#options.onClaim();
  }

  /**
   * All files of a kind lie complete in the folder. A kept file has the stamp it was recognized by, a copy the one from
   * when it was complete (`noteCopy`); a new one would vouch for a change the person made since.
   */
  noteFinished(exportFileKind: ExportFileKind, fileNames: readonly string[]): void {
    for (const fileName of fileNames)
      if (this.#stampByFileName.get(fileName) === undefined)
        this.#stampByFileName.set(fileName, this.#getStampAsInFolder(fileName));
    if (hasKey(exportFileKind, this.#keysInFolder))
      this.#keysInFolder[exportFileKind] = this.#options.reusableFileKeys[exportFileKind];
  }

  /** One copy lies complete in the folder, newly made or kept: its stamp is noted anew in either case. */
  noteCopy(fileName: string): void {
    this.#stampByFileName.set(fileName, this.#getStampAsInFolder(fileName));
  }

  /**
   * The stamp of a file that lies complete in the folder: of one this export wrote, the stamp it was written with
   * (`FileClaim.newFileStamp`), so that a change right after it got its name still shows; of one that stays, the stamp
   * it has now.
   */
  #getStampAsInFolder(fileName: string): string {
    const newFileStamp = this.#claimByFileName.get(fileName)?.newFileStamp ?? MISSING_FILE_STAMP;
    return newFileStamp === MISSING_FILE_STAMP ? getFileStampText(this.#getPath(fileName)) : newFileStamp;
  }

  /** A file of the last export is no longer in the folder. */
  forget(fileName: string): void {
    const path = this.#getPath(fileName);
    if (!existsSync(path)) this.#freePlacePathKeys.add(toPathKey(path));
    if (!this.#stampByFileName.delete(fileName)) return;
    const exportFileKind = getExportFileKind(fileName);
    if (hasKey(exportFileKind, this.#keysInFolder)) this.#keysInFolder[exportFileKind] = null;
  }

  /** The export ends before its time: every file whose place was claimed but which was not noted as finished is settled. */
  settleClaims(): void {
    for (const [fileName, fileStamp] of this.#stampByFileName)
      if (fileStamp === undefined) this.#settleClaimedFile(fileName);
  }

  /**
   * A file whose place was claimed, but which was then not noted as finished: mostly the new file never got its name
   * (cancelled, or the old one is held by another program). If nothing lies there, the file is forgotten. The file of
   * the last export has its stamp again, as it is or changed since: without it the next export would replace it
   * although it holds work of the person's. A file whose stamp was never known is forgotten if it changed since the
   * claim: then it is the person's.
   */
  #settleClaimedFile(fileName: string): void {
    const claim = this.#claimByFileName.get(fileName);
    const stampNow = getFileStampText(this.#getPath(fileName));
    if (stampNow === MISSING_FILE_STAMP) this.forget(fileName);
    else if (claim?.notedStamp !== undefined) this.#stampByFileName.set(fileName, claim.notedStamp);
    else if (claim && claim.stampThen !== stampNow) this.forget(fileName);
  }
}

/** Whether a kind of file has a key under which it can be kept in the folder. */
function hasKey(
  exportFileKind: ExportFileKind | null,
  keys: ReusableFileKeys,
): exportFileKind is keyof ReusableFileKeys {
  return exportFileKind !== null && exportFileKind in keys;
}
