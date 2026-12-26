/**
 * Places inside a project, and what the frame remembers on this machine: the place last open in each project (so
 * reopening a project leads back to where work stopped; kept by the main process in its recent list, `main/recent.ts`)
 * and the width of the bar (`readStored`/`writeStored`; without storage the default applies).
 */
import type { LastPlace, PlaceInProject, ProjectInfo, RecentProject } from "../../shared/api.ts";
import { readStored, writeStored } from "../platform/index.ts";
import { isProjectPart, type ProjectPart } from "../project/index.ts";
import { TIMELINE_TASKS, type TimelineTaskId } from "../rooms/timeline/index.ts";
import { findRoom } from "./rooms.ts";

/**
 * A place inside an open project, in the shape the router's `navigate` and `Link` take. A room that works on one file
 * at a time (`RoomEntry.labelWithFile`) keeps that file as part of the place (`search.source`), or
 * the diary entry typed up there (`search.diaryEntry`); the room “Zeitachse”
 * keeps the task open in it, which is part of its address.
 */
export type Place =
  | { to: "/overview" }
  | { to: `/project/${ProjectPart}` }
  | {
      to: "/session/$sessionId/$room";
      // generic: a place is handed to the router as it is, and TanStack Router calls the values of a path `params`.
      params: { sessionId: string; room: string };
      search: { source?: string; diaryEntry?: string };
    }
  | {
      to: (typeof TIMELINE_TASKS)[TimelineTaskId]["to"];
      // generic: as above, the name TanStack Router gives it.
      params: { sessionId: string };
      search: Record<string, never>;
    };

/** An address inside the frame as the router has it: the path and the values after the `?`. */
interface AddressInFrame {
  /** Path of the address, such as `/session/s1/timeline/clocks` or `/project/log`. */
  pathname: string;
  /** The values after the `?`, as the router read them. */
  search: Record<string, unknown>;
}

/**
 * Finds the place an address inside the frame names.
 *
 * @param project The open project; a session that is not (or no longer) in it gives no place.
 * @returns The place, or `null` if the address names none that exists.
 */
export function findPlace(address: AddressInFrame, project: ProjectInfo): Place | null {
  const { pathname, search } = address;
  if (pathname === "/overview") return { to: "/overview" };
  const segments = pathname.split("/").slice(1);
  if (segments[0] === "project") {
    // A place remembered before the parts had their own addresses.
    if (segments.length === 1) return { to: "/project/dataset" };
    const [, part, ...restSegments] = segments;
    return part !== undefined && isProjectPart(part) && restSegments.length === 0 ? { to: `/project/${part}` } : null;
  }
  const [firstSegment, sessionId, room, task, ...restSegments] = segments;
  if (firstSegment !== "session" || !sessionId || !room || restSegments.length > 0) return null;
  const roomEntry = findRoom(room);
  if (!project.sessions.some((session) => session.id === sessionId) || !roomEntry) return null;
  // A room of the time axis without a task (a place kept by an older version) is the first task, as the router has it.
  if (room === "timeline") {
    const taskId = task ?? "clocks";
    return isTimelineTaskId(taskId) ? { to: TIMELINE_TASKS[taskId].to, params: { sessionId }, search: {} } : null;
  }
  if (task !== undefined) return null;
  // Only a room that works on one file (or on an entry of the diary) keeps it; elsewhere `?source=` marks something
  // inside the place.
  const keptSearch = roomEntry.labelWithFile
    ? {
        ...(typeof search.source === "string" && { source: search.source }),
        ...(typeof search.diaryEntry === "string" && { diaryEntry: search.diaryEntry }),
      }
    : {};
  return {
    to: "/session/$sessionId/$room",
    params: { sessionId, room },
    search: keptSearch,
  };
}

/** The place as the main process keeps it (`rememberPlace`). */
export function toPlaceInProject(place: Place): PlaceInProject {
  if (place.to === "/overview") return { kind: "overview" };
  if (place.to === "/session/$sessionId/$room") {
    const { source, diaryEntry } = place.search;
    // An address with both shows the entry (`getTranscriptionSubject`), so that is the place.
    if (diaryEntry !== undefined) return { kind: "session", ...place.params, diaryEntryId: diaryEntry };
    return { kind: "session", ...place.params, ...(source !== undefined && { sourceId: source }) };
  }
  if ("params" in place) {
    const task = findTimelineTaskOfPath(place.to);
    return { kind: "session", sessionId: place.params.sessionId, room: "timeline", ...(task && { task }) };
  }
  return { kind: "project", part: place.to.slice("/project/".length) };
}

/** Whether a word in an address names a task of the room “Zeitachse”. */
function isTimelineTaskId(taskId: string): taskId is TimelineTaskId {
  return Object.hasOwn(TIMELINE_TASKS, taskId);
}

/** The task of the room “Zeitachse” whose address a place has, or `undefined` for a place elsewhere. */
function findTimelineTaskOfPath(path: string): TimelineTaskId | undefined {
  return (Object.keys(TIMELINE_TASKS) as TimelineTaskId[]).find((taskId) => TIMELINE_TASKS[taskId].to === path);
}

/** The address of a place the main process kept, such as `/session/s1/transcription?source=v2`. */
function getLastPlaceAddress(lastPlace: LastPlace): AddressInFrame {
  if (lastPlace.kind === "overview") return { pathname: "/overview", search: {} };
  if (lastPlace.kind === "project") return { pathname: `/project/${lastPlace.part}`, search: {} };
  const taskPath = lastPlace.task === undefined ? "" : `/${lastPlace.task}`;
  return {
    pathname: `/session/${lastPlace.sessionId}/${lastPlace.room}${taskPath}`,
    search: {
      ...(lastPlace.sourceId !== undefined && { source: lastPlace.sourceId }),
      ...(lastPlace.diaryEntryId !== undefined && { diaryEntry: lastPlace.diaryEntryId }),
    },
  };
}

/**
 * Where the project opens: where work stopped in it, if that place still exists, otherwise the overview.
 *
 * @param recentProjects The recent list, whose entry for the project holds the place (`RecentProject.lastPlace`).
 */
export function getStartPlace(project: ProjectInfo, recentProjects: readonly RecentProject[]): Place {
  const lastPlace = recentProjects.find((recentProject) => recentProject.path === project.path)?.lastPlace;
  return (lastPlace && findPlace(getLastPlaceAddress(lastPlace), project)) ?? { to: "/overview" };
}

/** Width of the bar in CSS pixels: narrowest, widest and the one it starts with (as in the design). */
export const RAIL_WIDTH = { min: 176, max: 360, initial: 216 } as const;

/** Where the width of the bar is remembered on this machine (`localStorage`). */
const RAIL_WIDTH_STORAGE_KEY = "feldspur.railWidth";

/** The remembered width of the bar, kept inside its limits. */
export function getStoredRailWidth(): number {
  const storedRailWidth = Number(readStored(RAIL_WIDTH_STORAGE_KEY));
  if (!Number.isFinite(storedRailWidth) || storedRailWidth <= 0) return RAIL_WIDTH.initial;
  return Math.max(RAIL_WIDTH.min, Math.min(RAIL_WIDTH.max, Math.round(storedRailWidth)));
}

/** Remembers the width of the bar on this machine. */
export function storeRailWidth(railWidth: number): void {
  writeStored(RAIL_WIDTH_STORAGE_KEY, String(railWidth));
}
