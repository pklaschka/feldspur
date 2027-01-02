/** File names in the order a device numbers them: “IMG_9” before “IMG_10”. */
const FILE_NAME_ORDER = new Intl.Collator(undefined, { numeric: true });

/**
 * The last part of a path, the name of the file or folder it leads to; for Windows and POSIX paths.
 *
 * @example
 * getNameInPath("/home/kim/Material/C0002.MP4"); // "C0002.MP4"
 * getNameInPath("C:\\Users\\kim\\Material"); // "Material"
 * getNameInPath("/home/kim/Material/"); // "Material"
 * getNameInPath("C0002.MP4"); // "C0002.MP4"
 */
export function getNameInPath(path: string): string {
  return path.split(/[\\/]/).findLast((part) => part !== "") ?? path;
}

/** The name of a file without its extension (“C0002” for “C0002.MP4”), where the row says already what kind it is. */
export function getFileNameWithoutExtension(fileName: string) {
  return fileName.replace(/\.[^.]+$/, "");
}

/** The format of a file by its extension, in capitals as people write it (“MP4”); null for a name without one. */
export function getFileFormatName(fileName: string): string | null {
  return /[^.]\.([^.]+)$/.exec(fileName)?.[1]?.toUpperCase() ?? null;
}

/**
 * Compares two file names for sorting, in the order a device numbers its files.
 *
 * @returns Negative if `fileName` comes first, positive if `otherFileName` does, 0 if they count as the same.
 * @example compareFileNames("REC2.WAV", "REC10.WAV") // negative
 * @example compareFileNames("IMG_0010.jpg", "IMG_0009.jpg") // positive
 * @example compareFileNames("C0001.MP4", "C0001.MP4") // 0
 */
export function compareFileNames(fileName: string, otherFileName: string): number {
  return FILE_NAME_ORDER.compare(fileName, otherFileName);
}
