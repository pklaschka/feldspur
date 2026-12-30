/** The name of a file without its extension (“C0002” for “C0002.MP4”), where the row says already what kind it is. */
export function getFileNameWithoutExtension(fileName: string) {
  return fileName.replace(/\.[^.]+$/, "");
}

/** The format of a file by its extension, in capitals as people write it (“MP4”); null for a name without one. */
export function getFileFormatName(fileName: string): string | null {
  return /[^.]\.([^.]+)$/.exec(fileName)?.[1]?.toUpperCase() ?? null;
}
