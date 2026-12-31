/**
 * Folders as they are shown, with the home folder as “~”. `formatFolder` is for “Zuletzt geöffnet” (recent) and is
 * computed by the main process (`apps/desktop/src/main/project/recent.ts`), which knows the home folder; `shortenHomeFolder` is
 * for the export folder in the UI, which does not.
 */

/** Where the home folders lie on macOS and Linux; `Shared` belongs to nobody. */
const UNIX_HOME_FOLDER = /^\/(?:Users|home)\/(?!Shared(?:\/|$))[^/]+(?=\/|$)/;

/**
 * Path without the file name (Windows and Unix paths). With `home`, the home folder becomes “~”, so what distinguishes
 * the path remains (“~/Forschung/Otter/Tag 2” instead of “/Users/name/Forschung/Otter/Tag 2”).
 */
export function formatFolder(path: string, home?: string) {
  const cut = Math.max(path.lastIndexOf("/"), path.lastIndexOf("\\"));
  const folder = cut > 0 ? path.slice(0, cut) : cut === 0 ? path.slice(0, 1) : path;
  if (!home) return folder;
  const base = home.replace(/[/\\]+$/, "");
  if (!base) return folder;
  if (folder === base) return "~";
  const rest = folder.slice(base.length);
  return folder.startsWith(base) && (rest[0] === "/" || rest[0] === "\\") ? `~${rest}` : folder;
}

/**
 * A folder for display with the home folder as “~”, for the UI, which does not know the home folder: recognised by
 * where macOS and Linux put it (“~/Forschung/Ausgabe” instead of “/Users/name/Forschung/Ausgabe”). Any other path,
 * also one on Windows, stays as it is. Only to be shown; the main process is always given the whole path.
 */
export function shortenHomeFolder(path: string): string {
  return path.replace(UNIX_HOME_FOLDER, "~");
}
