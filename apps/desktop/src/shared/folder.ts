/**
 * Folder display for “Zuletzt geöffnet” (recent): the folder containing a project file, with the home folder as “~”.
 *
 * The main process (`apps/desktop/src/main/recent.ts`) computes it because only it knows the home folder; it is
 * displayed in `apps/desktop/src/renderer/Recent.tsx`.
 */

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
