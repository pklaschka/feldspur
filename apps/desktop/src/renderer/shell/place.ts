/**
 * What the frame remembers on this machine: the place last open in each project (so reopening a project leads back to
 * where work stopped) and the width of the bar. Pure functions around `readStored`/`writeStored`; without storage the
 * defaults apply.
 */
import type { ProjectInfo } from "../../shared/api.ts";
import { readStored, writeStored } from "../platform/index.ts";
import { isProjectPart, type ProjectPart } from "../project/index.ts";
import { findRoom } from "./rooms.ts";

/** A place inside an open project, in the shape the router's `navigate` and `Link` take. */
export type Place =
  | { to: "/overview" }
  | { to: `/project/${ProjectPart}` }
  | { to: "/session/$sessionId/$room"; params: { sessionId: string; room: string } };

const placeKey = (projectPath: string) => `feldspur.place:${projectPath}`;

/**
 * Reads the place out of an address inside the frame.
 *
 * @param pathname Path of the address, such as `/session/s1/timeline` or `/project/log`.
 * @param project The open project; a session that is not (or no longer) in it gives no place.
 * @returns The place, or `null` if the address names none that exists.
 */
export function placeOf(pathname: string, project: ProjectInfo): Place | null {
  if (pathname === "/overview") return { to: "/overview" };
  const segments = pathname.split("/").slice(1);
  if (segments[0] === "project") {
    // A place remembered before the parts had their own addresses.
    if (segments.length === 1) return { to: "/project/dataset" };
    const [, part, ...rest] = segments;
    return part !== undefined && isProjectPart(part) && rest.length === 0 ? { to: `/project/${part}` } : null;
  }
  const [section, sessionId, room] = segments;
  if (section !== "session" || !sessionId || !room) return null;
  if (!project.sessions.some((s) => s.id === sessionId) || !findRoom(room)) return null;
  return { to: "/session/$sessionId/$room", params: { sessionId, room } };
}

/** Remembers the place for this project; addresses that name no place are skipped. */
export function rememberPlace(project: ProjectInfo, pathname: string): void {
  if (placeOf(pathname, project)) writeStored(placeKey(project.path), pathname);
}

/** Where the project opens: the remembered place if it still exists, otherwise the overview. */
export function startPlace(project: ProjectInfo): Place {
  return placeOf(readStored(placeKey(project.path)) ?? "", project) ?? { to: "/overview" };
}

/** Width of the bar in CSS pixels: narrowest, widest and the one it starts with (as in the design). */
export const RAIL_WIDTH = { min: 176, max: 360, initial: 216 } as const;

const RAIL_KEY = "feldspur.railWidth";

/** The remembered width of the bar, kept inside its limits. */
export function getStoredRailWidth(): number {
  const stored = Number(readStored(RAIL_KEY));
  if (!Number.isFinite(stored) || stored <= 0) return RAIL_WIDTH.initial;
  return Math.max(RAIL_WIDTH.min, Math.min(RAIL_WIDTH.max, Math.round(stored)));
}

/** Remembers the width of the bar on this machine. */
export function storeRailWidth(width: number): void {
  writeStored(RAIL_KEY, String(width));
}
