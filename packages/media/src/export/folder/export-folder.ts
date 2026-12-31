/**
 * The folder of a running export: writes its files, keeps the list with their states for the UI, and tells the project
 * file what lies in the folder at each moment, so that it knows even if the export ends early. Which files are
 * Feldspur's own and whether someone changed them is the business of its inventory (`export-folder-inventory.ts`).
 *
 * Context: created by `exportSession` (`export.ts`), filled by `export-writers.ts`.
 */
import { stat } from "node:fs/promises";
import { existsSync } from "node:fs";
import type { ReusableFileKeys } from "@feldspur/core";
import { createBugError } from "@feldspur/core/errors";
import type { VouchedFileStamps } from "../export-check.ts";
import {
  isExportFileInFolder,
  type ExportFileKind,
  type ExportFileProgress,
  type ExportFileState,
} from "../export-files.ts";
import { ExportFolderInventory } from "./export-folder-inventory.ts";
import type { ExportFolderState } from "../export-keep.ts";
import { FILE_NAME_BY_EXPORT_FILE_KIND } from "../export-names.ts";
import type { ExportNames } from "../export-plan.ts";
import { getOutPath, writeViaPartFile } from "../export-write.ts";
import { log, logSize } from "../../log.ts";

/** What `ExportFolder` needs to know and whom it tells. */
export interface ExportFolderOptions {
  folder: string;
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
  abortSignal: AbortSignal | undefined;
}

export class ExportFolder {
  readonly #options: ExportFolderOptions;
  readonly #stateByExportFileKind: Map<ExportFileKind, ExportFileState>;
  /** The names of the finished kinds of files; those of the originals are only known once they are copied. */
  readonly #finishedNamesByExportFileKind = new Map<ExportFileKind, readonly string[]>();
  readonly #inventory: ExportFolderInventory;

  constructor(options: ExportFolderOptions) {
    this.#options = options;
    const { exportNames } = options;
    this.#stateByExportFileKind = new Map(
      [...exportNames.fileNamesByExportFileKind.keys()].map((exportFileKind) => [exportFileKind, "pending"]),
    );
    this.#inventory = new ExportFolderInventory({
      folder: options.folder,
      fileNamesOfExport: [...exportNames.fileNamesByExportFileKind.values()].flat(),
      reusableFileKeys: options.reusableFileKeys,
      ownFileNames: options.ownFileNames,
      lastExportState: options.lastExportState,
      vouchedFileStamps: options.vouchedFileStamps,
      onClaim: () => this.reportFolderState(),
    });
  }

  getPath(fileName: string): string {
    return getOutPath(this.#options.folder, fileName);
  }

  /** The finished files of this export, in the order of writing. */
  getFinishedFileNames(): string[] {
    return [...this.#stateByExportFileKind.keys()].flatMap(
      (exportFileKind) => this.#finishedNamesByExportFileKind.get(exportFileKind) ?? [],
    );
  }

  /** What lies in the folder now: finished files of this export, and those of the last one not replaced yet. */
  getFolderState(): ExportFolderState {
    return this.#inventory.getFolderState();
  }

  reportFolderState(): void {
    this.#options.onFolderStateChange?.(this.getFolderState());
  }

  reportFiles(): void {
    this.#options.onFiles?.(
      [...this.#stateByExportFileKind].map(([exportFileKind, state]) => ({
        exportFileKind,
        name: FILE_NAME_BY_EXPORT_FILE_KIND[exportFileKind](this.#options.exportNames.base),
        state,
        sizeBytes: isExportFileInFolder({ state }) ? this.#getSizeBytes(exportFileKind) : null,
      })),
    );
  }

  /** Size of the finished files of a kind, from the stamps they were noted with. */
  #getSizeBytes(exportFileKind: ExportFileKind): number | null {
    const sizes = (this.#finishedNamesByExportFileKind.get(exportFileKind) ?? []).map((fileName) =>
      this.#inventory.getSizeBytes(fileName),
    );
    const knownSizes = sizes.filter((sizeBytes) => sizeBytes !== null);
    if (sizes.length === 0 || knownSizes.length < sizes.length) return null;
    return knownSizes.reduce((byteSum, sizeBytes) => byteSum + sizeBytes, 0);
  }

  /** Whether a file is one of Feldspur's own that lies in the folder: from the last export, or finished by this one. */
  isOwnFileInFolder(fileName: string): boolean {
    return this.#inventory.isOwnFileInFolder(fileName);
  }

  /** Whether someone changed a file since it was noted, by this export or the last one (`isFileChangedSince`). */
  isChanged(fileName: string): boolean {
    return this.#inventory.isChanged(fileName);
  }

  /**
   * To be called before a file of the last export is replaced or taken out (`ExportFolderInventory.requireUnchanged`).
   *
   * @throws `media/export.changedFileInFolder` if someone changed it since; it stays as it is.
   */
  requireUnchanged(fileName: string): void {
    this.#inventory.requireUnchanged(fileName);
  }

  /**
   * To be called when a file is complete, right before it gets its name, and again before each further attempt
   * (`ExportFolderInventory.claim`).
   *
   * @throws `media/export.foreignFileInFolder` if the person has put a file of that name there meanwhile.
   * @throws `media/export.changedFileInFolder` if they changed the one of the last export that lies there.
   */
  claim(fileName: string): void {
    this.#inventory.claim(fileName);
  }

  /** The export begins to create a kind of file. */
  start(exportFileKind: ExportFileKind): void {
    this.#setState(exportFileKind, "active");
  }

  /**
   * All files of a kind lie complete in the folder.
   *
   * @param fileNames Which ones; by default the planned ones.
   */
  finish(
    exportFileKind: ExportFileKind,
    state: "done" | "kept",
    fileNames: readonly string[] = this.#options.exportNames.fileNamesByExportFileKind.get(exportFileKind) ?? [],
  ): void {
    this.#finishedNamesByExportFileKind.set(exportFileKind, fileNames);
    this.#inventory.noteFinished(exportFileKind, fileNames);
    // First the project file, then the UI: what counts as being in the folder is remembered.
    this.reportFolderState();
    this.#setState(exportFileKind, state);
  }

  /**
   * One file of the kind “originals” lies complete in the folder, while others are still missing: a copy of an original,
   * or the copy of the project file. Its stamp is noted now, also if the kind then counts as kept.
   */
  addCopy(fileName: string): void {
    this.#inventory.noteCopy(fileName);
    this.reportFolderState();
  }

  /** A file of the last export is no longer in the folder. */
  forget(fileName: string): void {
    this.#inventory.forget(fileName);
  }

  /**
   * The export ends before its time: what it was writing is not there (cancelled) or could not be written (failed), and
   * finished files are only there if the folder still is.
   */
  endEarly(isCancelled: boolean): void {
    this.#inventory.settleClaims();
    if (existsSync(this.#options.folder)) this.reportFolderState();
    for (const [exportFileKind, state] of this.#stateByExportFileKind)
      if (state === "active") this.#setState(exportFileKind, isCancelled ? "pending" : "failed");
      else if (state !== "pending" && !this.#isInFolder(exportFileKind)) this.#setState(exportFileKind, "pending");
  }

  /** Whether all finished files of a kind lie in the folder. */
  #isInFolder(exportFileKind: ExportFileKind): boolean {
    return (this.#finishedNamesByExportFileKind.get(exportFileKind) ?? []).every((fileName) =>
      existsSync(this.getPath(fileName)),
    );
  }

  /** Writes the file of a kind via its part file; `what` names it in the log. */
  async writeFile(
    exportFileKind: ExportFileKind,
    what: string,
    writePartFile: (partPath: string) => Promise<void>,
  ): Promise<void> {
    const [fileName] = this.#options.exportNames.fileNamesByExportFileKind.get(exportFileKind) ?? [];
    if (!fileName) throw createBugError("media/export", `File that is not part of the export: ${exportFileKind}`);
    this.start(exportFileKind);
    const path = this.getPath(fileName);
    await writeViaPartFile(path, writePartFile, {
      abortSignal: this.#options.abortSignal,
      beforeReplacing: () => this.claim(fileName),
    });
    log("export", `writes ${what} ${path} (${logSize((await stat(path)).size)})`);
    this.finish(exportFileKind, "done");
  }

  #setState(exportFileKind: ExportFileKind, state: ExportFileState): void {
    this.#stateByExportFileKind.set(exportFileKind, state);
    this.reportFiles();
  }
}
