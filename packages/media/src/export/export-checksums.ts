/**
 * The checksums of an export: which ones it knows without reading a file again, and what its checksum list
 * (`manifest-sha256.txt`) says. The list names every file as Feldspur wrote it, never as it lies there after the
 * person saved it: otherwise the next export would take their work for Feldspur's and replace it
 * (`findChangedFile` in `export-check.ts` believes the list).
 *
 * Context: the writers (`export-writers.ts`) note checksums on the way and write the list last.
 */
import { createHash } from "node:crypto";
import type { ExportJob } from "./export-job.ts";
import { type ExportNames, FILE_NAME_BY_EXPORT_FILE_KIND } from "./export-names.ts";
import { computeFileSha256 } from "../import/index.ts";
import { log } from "../log.ts";
import { MANIFEST_NAME } from "../dataset/index.shared.ts";
import type { ExportFileKind } from "./export-files.shared.ts";
import type { ExportFolderState } from "./export-folder-state.ts";
import { isSameFile } from "../same-path.ts";
import { isFileUntouched } from "./last-export/index.ts";
import { readChecksumsInFolder } from "./writing/index.ts";

/**
 * Checksums of copies in the folder that need not be read again: as the last export's list states them, if neither the
 * list nor the copy was touched since. Must be read before the export removes the list.
 */
export async function getKnownChecksums(
  outFolder: string,
  { copies }: ExportNames,
  reusableState: ExportFolderState | undefined,
): Promise<Map<string, string>> {
  if (!reusableState || !copies.length || !isFileUntouched(outFolder, MANIFEST_NAME, reusableState)) return new Map();
  const checksums = await readChecksumsInFolder(outFolder);
  return new Map([...checksums].filter(([path]) => isFileUntouched(outFolder, path, reusableState)));
}

/** Notes the checksum of a file this export has just written from `data`, without reading the file. */
export function noteWrittenChecksum(
  { exportNames, checksumByFileName }: ExportJob,
  exportFileKind: ExportFileKind,
  data: string | Uint8Array,
): void {
  checksumByFileName.set(
    FILE_NAME_BY_EXPORT_FILE_KIND[exportFileKind](exportNames.base),
    createHash("sha256").update(data).digest("hex"),
  );
}

/** Notes the checksum of a file kept in the folder while it is still as it was recognized; not of the montage video. */
export async function noteKeptChecksum(exportJob: ExportJob, exportFileKind: ExportFileKind): Promise<void> {
  if (exportFileKind === "montageVideo" || !exportJob.exportNames.fileNamesByExportFileKind.has("checksumList")) return;
  const fileName = FILE_NAME_BY_EXPORT_FILE_KIND[exportFileKind](exportJob.exportNames.base);
  const { folder, exportOptions, checksumByFileName } = exportJob;
  const checksum = await computeFileSha256(folder.getPath(fileName), { abortSignal: exportOptions.abortSignal });
  if (!folder.isChanged(fileName)) checksumByFileName.set(fileName, checksum);
}

/**
 * The text of the checksum list: checksums of all finished files, in sha256sum format (checkable with `sha256sum -c`).
 * Reads only the files whose checksum is not known yet (montage video, copy of the project file).
 */
export async function getChecksumListText(exportJob: ExportJob): Promise<string> {
  const { exportOptions, folder, exportNames, checksumByFileName } = exportJob;
  // Copies of the originals were just checked against their checksum: do not read them a second time. Except an
  // original that is its own copy: nobody compared it.
  const checkedChecksums = new Map(
    exportNames.copies
      .filter((copy) => !isSameFile(copy.source.originalPath, folder.getPath(copy.path)))
      .map((copy) => [copy.path, copy.source.sha256]),
  );
  const fileNames = folder.getFinishedFileNames();
  const lines: string[] = [];
  for (const [index, fileName] of fileNames.entries()) {
    exportOptions.onProgress?.("checksumList", index, fileNames.length);
    const knownChecksum = checkedChecksums.get(fileName) ?? checksumByFileName.get(fileName);
    const checksum =
      knownChecksum ?? (await computeFileSha256(folder.getPath(fileName), { abortSignal: exportOptions.abortSignal }));
    // The montage video or the copy of the project file, saved by someone while this export went on: what Feldspur
    // wrote is gone, and the list must not vouch for what lies there now (`checksumByFileName`).
    if (knownChecksum === undefined && folder.isChanged(fileName))
      log("export", `not in the checksum list, changed since it was written: ${fileName}`);
    else lines.push(`${checksum}  ${fileName}`);
  }
  return `${lines.join("\n")}\n`;
}
