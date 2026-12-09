/**
 * A spot inside a session, as the address carries it: the room in which something is looked at and what is meant there.
 * The search and “Zeigen” after undo both lead to a spot; the rooms read it from the address.
 */
import type { RoomId } from "./rooms.ts";

/** What can be pointed at: a transcript line, a work note, a diary entry, a source, an episode. */
export type SpotKind = "line" | "note" | "diary" | "source" | "episode";

/** The part of a room's address after the `?`. All optional: a room without a spot simply opens. */
export interface SpotSearch {
  /** Id of the source meant (recording, photo, scan). */
  source?: string;
  /** Point in the recording in ms, from the start of the file. */
  at?: number;
  /** Clock time meant, in ms as the timeline counts it (local); the field calendar leads to one. */
  clock?: number;
  /** Id of the diary entry meant. */
  entry?: string;
  /** Number of the episode meant. */
  episode?: number;
}

/** The room in which each kind is looked at and worked on. */
const ROOM_OF: Record<SpotKind, RoomId> = {
  line: "transcription",
  note: "transcription",
  diary: "transcription",
  source: "material",
  episode: "timeline",
};

/** Id of the room in which something of this kind is looked at. */
export function roomOf(kind: SpotKind): RoomId {
  return ROOM_OF[kind];
}

/** Reads the spot out of the raw values after the `?`; whatever does not fit is dropped. */
export function readSpot(search: Record<string, unknown>): SpotSearch {
  return {
    ...(typeof search.source === "string" ? { source: search.source } : undefined),
    ...(typeof search.at === "number" ? { at: search.at } : undefined),
    ...(typeof search.clock === "number" ? { clock: search.clock } : undefined),
    ...(typeof search.entry === "string" ? { entry: search.entry } : undefined),
    ...(typeof search.episode === "number" ? { episode: search.episode } : undefined),
  };
}
