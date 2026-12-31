/**
 * Which files in a session's export folder Feldspur wrote. An export only ever replaces or removes those: whatever else
 * lies there belongs to the person, also if it has the name of a file of the export (their own `LIESMICH.html` next to
 * an export without one).
 *
 * Context: the record of the last export into the folder says it (`ExportRecord.files`, kept file by file, also by an
 * export that ends early). Where the project remembers no export (it was opened from an older backup), the folder has
 * to tell: by its checksum list, or by what Feldspur writes into its files. `export-plan.ts` asks for the files to take
 * out, `export-check.ts` for those an export must not replace. One of its own files that someone changed since is not
 * replaced or taken out either (`isFileChangedSince` in `export-keep.ts`): the export stops at it, unless the checksum
 * list in the folder vouches for the file (`findChangedFile` in `export-check.ts`).
 */
import { closeSync, existsSync, openSync, readFileSync, readSync } from "node:fs";
import { COMPANION_LOG_START } from "../../documents/companion-log.ts";
import { MANIFEST_NAME } from "../../dataset/dataset.ts";
import type { ExportFileKind } from "../export-files.ts";
import { hasSessionProperty } from "../export-identity.ts";
import type { ExportFolderState } from "../export-keep.ts";
import { EXPORT_FILE_KINDS_IN_WRITING_ORDER, FILE_NAME_BY_EXPORT_FILE_KIND } from "../export-names.ts";
import type { ExportNames } from "../export-plan.ts";
import { getOutPath } from "../export-write.ts";
import { parseManifest } from "../originals-copy.ts";
import { toPathKey } from "../../same-path.ts";

/** This much of a file is read to recognize it; the marks stand in its first lines. */
const FILE_START_BYTES = 4096;

/**
 * Whether a file itself says that Feldspur wrote it. Kinds that are missing here do not say so in their first lines;
 * without record and checksum list they count as the person's.
 */
const IS_RECOGNIZED_BY_EXPORT_FILE_KIND: Partial<Record<ExportFileKind, (path: string) => boolean>> = {
  sessionTranscript: hasSessionProperty,
  // By this name alone the app already takes a folder for an export (`isForeignFolder` in
  // `apps/desktop/src/main/export/export-folder.ts`): up to v0.5.0 the file does not say whose it is.
  documentVariables: existsSync,
  companionLog: (path) => readFileStart(path).includes(COMPANION_LOG_START),
  viewer: hasGeneratorMark,
  readme: hasGeneratorMark,
};

/**
 * The files in a folder that Feldspur wrote.
 *
 * @param exportNames The names of the export that goes into the folder next.
 * @param lastExport What the project remembers of the last export into the same folder; undefined: nothing.
 * @returns As the record names them, whether they are still there or not. Without a record only files with a name of
 *   this export, or of one with other settings.
 */
export function getOwnFileNames(
  exportNames: ExportNames,
  outFolder: string,
  lastExport: ExportFolderState | undefined,
): string[] {
  // A finished export without files is one from before the project remembered them.
  if (lastExport && (lastExport.files.length > 0 || lastExport.isIncomplete)) return lastExport.files;
  const singleFileKinds = EXPORT_FILE_KINDS_IN_WRITING_ORDER.filter((exportFileKind) => exportFileKind !== "originals");
  const listedFileNames = readListedFileNames(outFolder, exportNames);
  if (listedFileNames === null)
    return singleFileKinds
      .filter((exportFileKind) =>
        IS_RECOGNIZED_BY_EXPORT_FILE_KIND[exportFileKind]?.(
          getOutPath(outFolder, FILE_NAME_BY_EXPORT_FILE_KIND[exportFileKind](exportNames.base)),
        ),
      )
      .map((exportFileKind) => FILE_NAME_BY_EXPORT_FILE_KIND[exportFileKind](exportNames.base));
  const exportFileNames = new Set([
    ...singleFileKinds.map((exportFileKind) => FILE_NAME_BY_EXPORT_FILE_KIND[exportFileKind](exportNames.base)),
    ...(exportNames.fileNamesByExportFileKind.get("originals") ?? []),
  ]);
  return listedFileNames.filter((fileName) => exportFileNames.has(fileName));
}

/**
 * Tells of a file name whether a file of that name lies in the folder that Feldspur did not write.
 *
 * @param ownFileNames `getOwnFileNames`; compared as the system does, which may not distinguish upper and lower case.
 */
export function createForeignFileCheck(outFolder: string, ownFileNames: readonly string[]) {
  const ownPathKeys = new Set(ownFileNames.map((fileName) => toPathKey(getOutPath(outFolder, fileName))));
  return (fileName: string): boolean => {
    const path = getOutPath(outFolder, fileName);
    return !ownPathKeys.has(toPathKey(path)) && existsSync(path);
  };
}

function hasGeneratorMark(path: string) {
  return readFileStart(path).includes('<meta name="generator" content="Feldspur">');
}

/** The beginning of a file as text; empty if it is not there or cannot be read. */
function readFileStart(path: string): string {
  let fileDescriptor: number | null = null;
  try {
    fileDescriptor = openSync(path, "r");
    const chunk = Buffer.alloc(FILE_START_BYTES);
    return chunk.toString("utf8", 0, readSync(fileDescriptor, chunk, 0, FILE_START_BYTES, 0));
  } catch {
    return "";
  } finally {
    if (fileDescriptor !== null) closeSync(fileDescriptor);
  }
}

/** The files the checksum list in a folder names, with the list itself; null without the list of an export. */
function readListedFileNames(outFolder: string, exportNames: ExportNames): string[] | null {
  try {
    const listedFileNames = parseManifest(readFileSync(getOutPath(outFolder, MANIFEST_NAME), "utf8")).map(
      ({ path }) => path,
    );
    // Every export contains them, so a list without them is not Feldspur's.
    const isOfExport = listedFileNames.includes(FILE_NAME_BY_EXPORT_FILE_KIND.documentVariables(exportNames.base));
    return isOfExport ? [...listedFileNames, MANIFEST_NAME] : null;
  } catch {
    return null;
  }
}
