/**
 * A jump target inside a session, as the address carries it: the place in which something is looked at (a room, in the
 * time axis with its task) and what is meant there.
 * The search and “Zeigen” after undo both lead to a jump target; the rooms read it from the address.
 */
import type { PlainDateTimeMs } from "@feldspur/core/time";
import type { SessionView } from "../../../shared/api/index.ts";
import { TIMELINE_TASK_PATHS, type TimelineTaskId } from "../../rooms/timeline/index.ts";
import type { RoomId } from "../rooms.ts";

/** The part of a room's address after the `?`. All optional: a room without a jump target simply opens. */
export interface JumpTargetSearch {
  /** Id of the source meant (recording, photo, scan). */
  source?: string;
  /** Point in the recording in ms, from the start of the file. */
  at?: number;
  /**
   * Point meant, as date and time of day at the session's place without a time zone (`PlainDateTimeMs`), as the
   * timeline counts it; the field calendar leads to one.
   */
  plainDateTimeMs?: PlainDateTimeMs;
  /** Id of the diary entry meant. */
  diaryEntry?: string;
  /** Number of the episode meant. */
  episode?: number;
  /** Id of the set anchor meant; the time axis shows its card. */
  anchor?: string;
}

/**
 * A room of a session as a place: the room, and in the room “Zeitachse” also the task open in it, which is part of the
 * address there (`/session/<session>/timeline/<task>`).
 */
export type RoomPlace =
  // union: a place is a room, or the room with tasks and one of its tasks; both lists live elsewhere
  { room: Exclude<RoomId, "timeline"> } | { room: "timeline"; task: TimelineTaskId };

/**
 * Everything that can be pointed at, each with the place in which it is looked at and worked on. This list is the
 * source of `JumpTargetKind`: a new kind is added here.
 */
const ROOM_PLACE_BY_JUMP_TARGET_KIND = {
  /** A line of a transcript. */
  transcriptLine: { room: "transcription" },
  /** A work note on a source, at a point in a recording or on the source as a whole. */
  note: { room: "transcription" },
  /** An entry of the field diary: where its text stands, not in the task “Tagebuch” of the time axis. */
  diaryEntry: { room: "transcription" },
  /** A source: a recording, a photo, a scan. */
  source: { room: "material" },
  /** What a photo or another image shows, in words (“Bildbeschreibung”). */
  imageDescription: { room: "transcription" },
  /** An episode on the timeline. */
  episode: { room: "timeline", task: "clocks" },
} as const satisfies Record<string, RoomPlace>;

/**
 * What can be pointed at: the keys of `ROOM_PLACE_BY_JUMP_TARGET_KIND` (transcript line, work note, diary entry,
 * source, description of an image, episode).
 */
export type JumpTargetKind = keyof typeof ROOM_PLACE_BY_JUMP_TARGET_KIND;

/** The place in which something of this kind is looked at: a room, with the task in the room “Zeitachse”. */
export function getRoomPlace(kind: JumpTargetKind): RoomPlace {
  return ROOM_PLACE_BY_JUMP_TARGET_KIND[kind];
}

/**
 * The address of a place in a session with a jump target in it, in the shape the router's `navigate` and `Link` take.
 *
 * @param search The jump target in the place; the empty object for none.
 */
export function getRoomPlaceAddress(sessionId: string, roomPlace: RoomPlace, search: JumpTargetSearch) {
  if (roomPlace.room === "timeline") return { to: TIMELINE_TASK_PATHS[roomPlace.task], params: { sessionId }, search };
  return { to: "/session/$sessionId/$room", params: { sessionId, room: roomPlace.room }, search } as const;
}

/** Reads the jump target out of the raw values after the `?`; whatever does not fit is dropped. */
export function parseJumpTargetSearch(search: Record<string, unknown>): JumpTargetSearch {
  return {
    ...(typeof search.source === "string" ? { source: search.source } : undefined),
    ...(typeof search.at === "number" ? { at: search.at } : undefined),
    ...(typeof search.plainDateTimeMs === "number" ? { plainDateTimeMs: search.plainDateTimeMs } : undefined),
    ...(typeof search.diaryEntry === "string" ? { diaryEntry: search.diaryEntry } : undefined),
    ...(typeof search.episode === "number" ? { episode: search.episode } : undefined),
    ...(typeof search.anchor === "string" ? { anchor: search.anchor } : undefined),
  };
}

/**
 * The point on the timeline a jump target names, for the playback all rooms share: a point given as such, a point in a
 * recording counted from the file's start on the timeline, or the start of an episode.
 *
 * @param jumpTarget The jump target from the address.
 * @param sessionView The view of the open session, which says where its files and episodes lie.
 * @returns The point (`PlainDateTimeMs`), or `null` when the jump target names none: no point at all, a source without
 *   a place on the timeline, or an episode that is not there.
 */
export function findJumpTargetPlainDateTimeMs(
  jumpTarget: JumpTargetSearch,
  sessionView: SessionView,
): PlainDateTimeMs | null {
  if (jumpTarget.plainDateTimeMs !== undefined) return jumpTarget.plainDateTimeMs;
  if (jumpTarget.source !== undefined && jumpTarget.at !== undefined) {
    const fileStartPlainDateTimeMs = sessionView.sources.find(
      (source) => source.id === jumpTarget.source,
    )?.startPlainDateTimeMs;
    return fileStartPlainDateTimeMs == null ? null : fileStartPlainDateTimeMs + jumpTarget.at;
  }
  if (jumpTarget.episode !== undefined)
    return sessionView.episodes?.find((episode) => episode.index === jumpTarget.episode)?.startPlainDateTimeMs ?? null;
  return null;
}
