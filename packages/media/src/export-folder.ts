/**
 * The folder of a running export: writes its files, keeps the list with their states for the UI, and remembers what
 * lies in the folder at each moment, so that the project file knows it even if the export ends early.
 *
 * Context: created by `exportSession` (`export.ts`), filled by `export-writers.ts`.
 */
import { stat } from "node:fs/promises";
import { existsSync } from "node:fs";
import { basename } from "node:path";
import type { ReusableFileKeys } from "@feldspur/core";
import { createBugError } from "@feldspur/core/errors";
import {
  getExportFileKind,
  isExportFileInFolder,
  type ExportFileKind,
  type ExportFileProgress,
  type ExportFileState,
} from "./export-files.ts";
import {
  getFileStampText,
  getSizeBytesFromStamp,
  isFileChangedSince,
  MISSING_FILE_STAMP,
  type ExportFolderState,
} from "./export-keep.ts";
import { EXPORT_FILE_NAME_BY_KIND } from "./export-names.ts";
import type { ExportNames } from "./export-plan.ts";
import { createForeignFileCheck } from "./export-ownership.ts";
import { getOutPath, writeViaPartFile } from "./export-write.ts";
import { EXPORT_ERRORS } from "./export-errors.ts";
import type { VouchedFileStamps } from "./export-check.ts";
import { log, logSize } from "./log.ts";

/** What `ExportFolder` needs to know and whom it tells. */
export interface ExportFolderOptions {
  dir: string;
  exportNames: ExportNames;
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
  onFiles: ((exportFiles: ExportFileProgress[]) => void) | undefined;
  onFolderStateChange: ((exportFolderState: ExportFolderState) => void) | undefined;
  signal: AbortSignal | undefined;
}

/** Whether a kind of file has a key under which it can be kept in the folder. */
const hasKey = (kind: ExportFileKind | null, keys: ReusableFileKeys): kind is keyof ReusableFileKeys =>
  kind !== null && kind in keys;

/** What lay in the place of a file when `claim` was called for it first. */
interface FileClaim {
  /** The stamp noted for the file until then, which `claim` took back; undefined if none was known. */
  notedStamp: string | undefined;
  /** The stamp it really had (`getFileStampText`); “missing” if the place was free. */
  stampThen: string;
}

export class ExportFolder {
  readonly #options: ExportFolderOptions;
  readonly #stateByKind: Map<ExportFileKind, ExportFileState>;
  /** The names of the finished kinds; those of the originals are only known once they are copied. */
  readonly #finishedNamesByKind = new Map<ExportFileKind, readonly string[]>();
  /** Files in the folder that belong to this or the last export, with their stamps (undefined: none known). */
  readonly #stampByFileName: Map<string, string | undefined>;
  /** The files whose place this export was about to take (`claim`), by name. */
  readonly #claimByFileName = new Map<string, FileClaim>();
  readonly #keysInFolder: ReusableFileKeys;
  readonly #isForeignSinceStart: (fileName: string) => boolean;

  constructor(options: ExportFolderOptions) {
    this.#options = options;
    const { dir, exportNames, ownFileNames, lastExportState } = options;
    this.#isForeignSinceStart = createForeignFileCheck(dir, ownFileNames);
    this.#stateByKind = new Map([...exportNames.fileNamesByKind.keys()].map((kind) => [kind, "pending"]));
    this.#stampByFileName = new Map(
      ownFileNames
        .filter((fileName) => existsSync(this.getPath(fileName)))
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
    const kind = getExportFileKind(fileName);
    if (hasKey(kind, this.#keysInFolder)) this.#keysInFolder[kind] = null;
  }

  getPath(fileName: string): string {
    return getOutPath(this.#options.dir, fileName);
  }

  /** The finished files of this export, in the order of writing. */
  getFinishedFileNames(): string[] {
    return [...this.#stateByKind.keys()].flatMap((kind) => this.#finishedNamesByKind.get(kind) ?? []);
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

  reportFolderState(): void {
    this.#options.onFolderStateChange?.(this.getFolderState());
  }

  reportFiles(): void {
    this.#options.onFiles?.(
      [...this.#stateByKind].map(([kind, state]) => ({
        kind,
        name: EXPORT_FILE_NAME_BY_KIND[kind](this.#options.exportNames.base),
        state,
        sizeBytes: isExportFileInFolder({ state }) ? this.#getSizeBytes(kind) : null,
      })),
    );
  }

  /** Size of the finished files of a kind, from the stamps they were noted with. */
  #getSizeBytes(kind: ExportFileKind): number | null {
    const sizes = (this.#finishedNamesByKind.get(kind) ?? []).map((fileName) =>
      getSizeBytesFromStamp(this.#stampByFileName.get(fileName)),
    );
    const knownSizes = sizes.filter((sizeBytes) => sizeBytes !== null);
    if (sizes.length === 0 || knownSizes.length < sizes.length) return null;
    return knownSizes.reduce((byteSum, sizeBytes) => byteSum + sizeBytes, 0);
  }

  /** Whether a file of this name lies in the folder that is the person's, also one put there while the export runs. */
  isForeign(fileName: string): boolean {
    return !this.#stampByFileName.has(fileName) && this.#isForeignSinceStart(fileName);
  }

  /** Whether someone changed a file since it was noted, by this export or the last one (`isFileChangedSince`). */
  isChanged(fileName: string): boolean {
    return isFileChangedSince(this.getPath(fileName), this.#stampByFileName.get(fileName));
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
      throw EXPORT_ERRORS.changedFileInFolder({ folderName: basename(this.#options.dir), fileName });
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
    const folderName = basename(this.#options.dir);
    const stampNow = getFileStampText(this.getPath(fileName));
    const earlierClaim = this.#claimByFileName.get(fileName);
    if (earlierClaim) {
      // Another program held the file, and the person saved it there before letting go.
      if (stampNow === earlierClaim.stampThen || stampNow === MISSING_FILE_STAMP) return;
      throw earlierClaim.stampThen === MISSING_FILE_STAMP
        ? EXPORT_ERRORS.foreignFileInFolder({ folderName, fileName })
        : EXPORT_ERRORS.changedFileInFolder({ folderName, fileName });
    }
    if (this.isForeign(fileName)) throw EXPORT_ERRORS.foreignFileInFolder({ folderName, fileName });
    this.requireUnchanged(fileName);
    const isNoted = this.#stampByFileName.has(fileName);
    const notedStamp = this.#stampByFileName.get(fileName);
    this.#claimByFileName.set(fileName, { notedStamp, stampThen: stampNow });
    if (isNoted && notedStamp === undefined) return;
    // The stamp of the file that lay there no longer holds: after a crash between renaming and `finish` it would make
    // Feldspur's new file look like one someone changed.
    this.#stampByFileName.set(fileName, undefined);
    this.reportFolderState();
  }

  /** The export begins to create a kind of file. */
  start(kind: ExportFileKind): void {
    this.#setState(kind, "active");
  }

  /**
   * All files of a kind lie complete in the folder.
   *
   * @param fileNames Which ones; by default the planned ones.
   */
  finish(
    kind: ExportFileKind,
    state: "done" | "kept",
    fileNames: readonly string[] = this.#options.exportNames.fileNamesByKind.get(kind) ?? [],
  ): void {
    this.#finishedNamesByKind.set(kind, fileNames);
    // A kept file has the stamp it was recognized by, a copy the one from when it was complete (`addCopy`); a new one
    // would vouch for a change the person made since.
    for (const fileName of fileNames)
      if (this.#stampByFileName.get(fileName) === undefined)
        this.#stampByFileName.set(fileName, getFileStampText(this.getPath(fileName)));
    if (hasKey(kind, this.#keysInFolder)) this.#keysInFolder[kind] = this.#options.reusableFileKeys[kind];
    // First the project file, then the UI: what counts as being in the folder is remembered.
    this.reportFolderState();
    this.#setState(kind, state);
  }

  /**
   * One file of the kind “originals” lies complete in the folder, while others are still missing: a copy of an original,
   * or the copy of the project file. Its stamp is the one it has now, also if the kind then counts as kept.
   */
  addCopy(fileName: string): void {
    this.#stampByFileName.set(fileName, getFileStampText(this.getPath(fileName)));
    this.reportFolderState();
  }

  /** A file of the last export is no longer in the folder. */
  forget(fileName: string): void {
    if (!this.#stampByFileName.delete(fileName)) return;
    const kind = getExportFileKind(fileName);
    if (hasKey(kind, this.#keysInFolder)) this.#keysInFolder[kind] = null;
  }

  /**
   * The export ends before its time: what it was writing is not there (cancelled) or could not be written (failed), and
   * finished files are only there if the folder still is.
   */
  endEarly(isCancelled: boolean): void {
    for (const [fileName, fileStamp] of this.#stampByFileName)
      if (fileStamp === undefined) this.#settleClaimedFile(fileName);
    if (existsSync(this.#options.dir)) this.reportFolderState();
    for (const [kind, state] of this.#stateByKind)
      if (state === "active") this.#setState(kind, isCancelled ? "pending" : "failed");
      else if (state !== "pending" && !this.#isInFolder(kind)) this.#setState(kind, "pending");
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
    const stampNow = getFileStampText(this.getPath(fileName));
    if (stampNow === MISSING_FILE_STAMP) this.forget(fileName);
    else if (claim?.notedStamp !== undefined) this.#stampByFileName.set(fileName, claim.notedStamp);
    else if (claim && claim.stampThen !== stampNow) this.forget(fileName);
  }

  /** Whether all finished files of a kind lie in the folder. */
  #isInFolder(kind: ExportFileKind): boolean {
    return (this.#finishedNamesByKind.get(kind) ?? []).every((fileName) => existsSync(this.getPath(fileName)));
  }

  /** Writes the file of a kind via its part file; `what` names it in the log. */
  async writeFile(
    kind: ExportFileKind,
    what: string,
    writePartFile: (partPath: string) => Promise<void>,
  ): Promise<void> {
    const [fileName] = this.#options.exportNames.fileNamesByKind.get(kind) ?? [];
    if (!fileName) throw createBugError("media/export", `File that is not part of the export: ${kind}`);
    this.start(kind);
    const path = this.getPath(fileName);
    await writeViaPartFile(path, writePartFile, {
      signal: this.#options.signal,
      beforeReplacing: () => this.claim(fileName),
    });
    log("export", `writes ${what} ${path} (${logSize((await stat(path)).size)})`);
    this.finish(kind, "done");
  }

  #setState(kind: ExportFileKind, state: ExportFileState): void {
    this.#stateByKind.set(kind, state);
    this.reportFiles();
  }
}
