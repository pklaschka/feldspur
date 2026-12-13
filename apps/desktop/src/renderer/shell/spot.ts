/**
 * A spot inside a session, as the address carries it: the room in which something is looked at and what is meant there.
 * The search and “Zeigen” after undo both lead to a spot; the rooms read it from the address.
 */
import type { PlainDateTimeMs } from "@feldspur/core/time";
import type { RoomId } from "./rooms.ts";

/** The part of a room's address after the `?`. All optional: a room without a spot simply opens. */
export interface SpotSearch {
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
  entry?: string;
  /** Number of the episode meant. */
  episode?: number;
  /** Id of the set anchor meant; the time axis shows its card. */
  anchor?: string;
}

/**
 * Everything that can be pointed at, each with the room in which it is looked at and worked on. This list is the
 * source of `SpotKind`: a new kind is added here.
 */
const ROOM_OF = {
  /** A line of a transcript. */
  line: "transcription",
  /** A work note on a source, at a point in a recording or on the source as a whole. */
  note: "transcription",
  /** An entry of the field diary. */
  diary: "transcription",
  /** A source: a recording, a photo, a scan. */
  source: "material",
  /** An episode on the timeline. */
  episode: "timeline",
} as const satisfies Record<string, RoomId>;

/** What can be pointed at: the keys of `ROOM_OF` (transcript line, work note, diary entry, source, episode). */
export type SpotKind = keyof typeof ROOM_OF;

/** Id of the room in which something of this kind is looked at. */
export function getRoom(kind: SpotKind): RoomId {
  return ROOM_OF[kind];
}

/** Reads the spot out of the raw values after the `?`; whatever does not fit is dropped. */
export function readSpot(search: Record<string, unknown>): SpotSearch {
  return {
    ...(typeof search.source === "string" ? { source: search.source } : undefined),
    ...(typeof search.at === "number" ? { at: search.at } : undefined),
    ...(typeof search.plainDateTimeMs === "number" ? { plainDateTimeMs: search.plainDateTimeMs } : undefined),
    ...(typeof search.entry === "string" ? { entry: search.entry } : undefined),
    ...(typeof search.episode === "number" ? { episode: search.episode } : undefined),
    ...(typeof search.anchor === "string" ? { anchor: search.anchor } : undefined),
  };
}
