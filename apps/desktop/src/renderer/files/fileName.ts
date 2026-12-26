/** The name of a file without its extension (“C0002” for “C0002.MP4”), where the row says already what kind it is. */
export function getFileNameWithoutExtension(fileName: string) {
  return fileName.replace(/\.[^.]+$/, "");
}
