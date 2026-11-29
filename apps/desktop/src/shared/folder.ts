/**
 * Ordnerangabe für „Zuletzt geöffnet“: der Ordner, in dem eine Projektdatei liegt, mit dem Benutzerordner als „~“.
 *
 * Der Hauptprozess (`apps/desktop/src/main/recent.ts`) rechnet sie aus, weil nur er den Benutzerordner kennt;
 * angezeigt wird sie in `apps/desktop/src/renderer/Recent.tsx`.
 */

/**
 * Pfad ohne Dateinamen (Windows- und Unix-Pfade). Mit `home` wird der Benutzerordner zu „~“, damit vom Pfad das
 * Unterscheidende übrig bleibt („~/Forschung/Otter/Tag 2“ statt „/Users/name/Forschung/Otter/Tag 2“).
 */
export function folderOf(path: string, home?: string) {
  const cut = Math.max(path.lastIndexOf("/"), path.lastIndexOf("\\"));
  const folder = cut > 0 ? path.slice(0, cut) : cut === 0 ? path.slice(0, 1) : path;
  if (!home) return folder;
  const base = home.replace(/[/\\]+$/, "");
  if (!base) return folder;
  if (folder === base) return "~";
  const rest = folder.slice(base.length);
  return folder.startsWith(base) && (rest[0] === "/" || rest[0] === "\\") ? `~${rest}` : folder;
}
