/**
 * Where a double click on an item of the time axis leads: to the place where one goes on working with it (#276).
 * A sound or video recording opens in “Transkription” at the point under the playhead (the first click has put it
 * there), a diary entry opens there as well, and every other file (a photo, a GPS track, a note) is shown in
 * “Material”.
 */
import type { SourceView } from "../../../shared/api.ts";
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
  return getTranscriptionOpenTarget(item.source, positionPlainDateTimeMs);
}

/**
 * Where a recording opens for transcribing (“Mitschreiben”): in “Transkription”, at the point under the playhead if
 * the playhead lies on it, otherwise at its start.
 */
export function getTranscriptionOpenTarget(
  source: Pick<SourceView, "id" | "startPlainDateTimeMs" | "endPlainDateTimeMs">,
  playheadPlainDateTimeMs: number | null,
): OpenTarget {
  const atMediaMs = findMediaMsAtPlayhead(source, playheadPlainDateTimeMs) ?? 0;
  return { room: "transcription", search: { source: source.id, at: atMediaMs } };
}

/**
 * The point of a file under the playhead, in ms from the file's start; `null` when the playhead does not lie on the
 * file (before it, after it, or no playhead yet).
 */
export function findMediaMsAtPlayhead(
  source: Pick<SourceView, "startPlainDateTimeMs" | "endPlainDateTimeMs">,
  playheadPlainDateTimeMs: number | null,
): number | null {
  const startPlainDateTimeMs = source.startPlainDateTimeMs ?? 0;
  const endPlainDateTimeMs = source.endPlainDateTimeMs ?? startPlainDateTimeMs;
  const isUnderPlayhead =
    playheadPlainDateTimeMs !== null &&
    playheadPlainDateTimeMs >= startPlainDateTimeMs &&
    playheadPlainDateTimeMs < endPlainDateTimeMs;
  return isUnderPlayhead ? Math.round(playheadPlainDateTimeMs - startPlainDateTimeMs) : null;
}
