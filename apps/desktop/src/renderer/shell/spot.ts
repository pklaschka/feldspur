/**
 * A spot inside a session, as the address carries it: the room in which something is looked at and what is meant there.
 * The search and “Zeigen” after undo both lead to a spot; the rooms read it from the address.
 */
import type { PlainDateTimeMs } from "@feldspur/core/time";
import type { SessionView } from "../../shared/api.ts";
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
export function parseSpotSearch(search: Record<string, unknown>): SpotSearch {
  return {
    ...(typeof search.source === "string" ? { source: search.source } : undefined),
    ...(typeof search.at === "number" ? { at: search.at } : undefined),
    ...(typeof search.plainDateTimeMs === "number" ? { plainDateTimeMs: search.plainDateTimeMs } : undefined),
    ...(typeof search.entry === "string" ? { entry: search.entry } : undefined),
    ...(typeof search.episode === "number" ? { episode: search.episode } : undefined),
    ...(typeof search.anchor === "string" ? { anchor: search.anchor } : undefined),
  };
}

/**
 * The point on the timeline a spot names, for the playback all rooms share: a point given as such, a point in a
 * recording counted from the file's start on the timeline, or the start of an episode.
 *
 * @param spot The spot from the address.
 * @param sessionView The view of the open session, which says where its files and episodes lie.
 * @returns The point (`PlainDateTimeMs`), or `null` when the spot names none: no point at all, a source without a place
 *   on the timeline, or an episode that is not there.
 */
export function findSpotPlainDateTimeMs(spot: SpotSearch, sessionView: SessionView): PlainDateTimeMs | null {
  if (spot.plainDateTimeMs !== undefined) return spot.plainDateTimeMs;
  if (spot.source !== undefined && spot.at !== undefined) {
    const fileStartPlainDateTimeMs = sessionView.sources.find(
      (source) => source.id === spot.source,
    )?.startPlainDateTimeMs;
    return fileStartPlainDateTimeMs == null ? null : fileStartPlainDateTimeMs + spot.at;
  }
  if (spot.episode !== undefined)
    return sessionView.episodes?.find((episode) => episode.index === spot.episode)?.startPlainDateTimeMs ?? null;
  return null;
}
