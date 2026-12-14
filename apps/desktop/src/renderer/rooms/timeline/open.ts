/**
 * Where a double click on an item of the time axis leads: to the place where one goes on working with it (#276).
 * A sound or video recording opens in “Transkription” at the point under the playhead (the first click has put it
 * there), a diary entry opens there as well, and every other file (a photo, a GPS track, a note) is shown in
 * “Material”.
 */
import type { SourceRow } from "../../../shared/api.ts";
import type { TimelineItem } from "./tracks.ts";

/** What a double click does with an item, each with the room it leads to. */
const ROOM_BY_OPEN_ACTION = {
  /** An audio or video recording: transcribe it, at the point under the playhead. */
  transcribeRecording: "transcription",
  /** A diary entry: open it in the diary, which lives in “Transkription”. */
  openDiaryEntry: "transcription",
  /** Any other file, with or without a length: show it in “Material”. */
  showInMaterial: "material",
} as const satisfies Record<string, string>;

/** What a double click does with an item: the keys of `ROOM_BY_OPEN_ACTION`. */
export type OpenAction = keyof typeof ROOM_BY_OPEN_ACTION;

/** A room and the spot in it, as the address carries them. */
export interface OpenTarget {
  room: (typeof ROOM_BY_OPEN_ACTION)[OpenAction];
  /** `at`: point in the recording in ms from the start of the file, as the address of “Transkription” takes it. */
  search: { source?: string; at?: number; entry?: string };
}

/** What a double click does with an item; the card at the item says so. */
export function getOpenAction(item: TimelineItem): OpenAction {
  if (item.kind === "diaryEntry") return "openDiaryEntry";
  const isSoundOrVideo = item.source.kind === "audio" || item.source.kind === "video";
  return item.kind === "recording" && isSoundOrVideo ? "transcribeRecording" : "showInMaterial";
}

/**
 * Where an item opens.
 *
 * @param positionPlainDateTimeMs Where the playhead stands; a recording opens at this point if the playhead lies on
 *   it, otherwise at its start. `null`: no playhead yet.
 */
export function getOpenTarget(item: TimelineItem, positionPlainDateTimeMs: number | null): OpenTarget {
  const action = getOpenAction(item);
  const room = ROOM_BY_OPEN_ACTION[action];
  if (item.kind === "diaryEntry") return { room, search: { entry: item.diaryEntry.id } };
  if (action === "showInMaterial") return { room, search: { source: item.id } };
  return getTranscribeTarget(item.source, positionPlainDateTimeMs);
}

/**
 * Where a recording opens for transcribing (“Mitschreiben”): in “Transkription”, at the point under the playhead if
 * the playhead lies on it, otherwise at its start.
 */
export function getTranscribeTarget(
  row: Pick<SourceRow, "id" | "startPlainDateTimeMs" | "endPlainDateTimeMs">,
  positionPlainDateTimeMs: number | null,
): OpenTarget {
  return { room: "transcription", search: { source: row.id, at: getPlayheadAtMediaMs(row, positionPlainDateTimeMs) } };
}

/** The point of a file under the playhead, from the file's start; 0 when the playhead does not lie on the file. */
export function getPlayheadAtMediaMs(
  row: Pick<SourceRow, "startPlainDateTimeMs" | "endPlainDateTimeMs">,
  positionPlainDateTimeMs: number | null,
): number {
  const startPlainDateTimeMs = row.startPlainDateTimeMs ?? 0;
  const endPlainDateTimeMs = row.endPlainDateTimeMs ?? startPlainDateTimeMs;
  const isUnderPlayhead =
    positionPlainDateTimeMs !== null &&
    positionPlainDateTimeMs >= startPlainDateTimeMs &&
    positionPlainDateTimeMs < endPlainDateTimeMs;
  return isUnderPlayhead ? Math.round(positionPlainDateTimeMs - startPlainDateTimeMs) : 0;
}
