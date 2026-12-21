/**
 * Where a double click on an item of the time axis leads: to the place where one goes on working with it (#276).
 * A sound or video recording opens in “Transkription” at the point under the playhead (the first click has put it
 * there), a diary entry in the task “Tagebuch” of this room, where its frame and time are set, and every other file (a
 * photo, a GPS track, a note) is shown in “Material”.
 */
import type { SourceView } from "../../../shared/api.ts";
import { isRecording } from "./anchorPoints.ts";
import { TIMELINE_TASKS, type TimelineTaskId } from "./tasks.ts";
import type { TimelineItem } from "./tracks.ts";

/** A place an item opens in: another room, or a task of this one. */
interface OpenPlace {
  /** Id of the room, as it stands in the address. */
  room: string;
  /** The task of this room (“Zeitachse”), for a place in it. */
  task?: TimelineTaskId;
}

/** What a double click does with an item, each with the place it leads to. */
const PLACE_BY_OPEN_ACTION = {
  /** An audio or video recording: transcribe it, at the point under the playhead. */
  transcribeRecording: { room: "transcription" },
  /** A diary entry: open it in the task “Tagebuch” of this room. */
  openDiaryEntry: { room: "timeline", task: "diary" },
  /** Any other file, with or without a length: show it in “Material”. */
  showInMaterial: { room: "material" },
} as const satisfies Record<string, OpenPlace>;

/** What a double click does with an item: the keys of `PLACE_BY_OPEN_ACTION`. */
export type OpenAction = keyof typeof PLACE_BY_OPEN_ACTION;

/** A place and the jump target in it, as the address carries them. */
export type OpenTarget = (typeof PLACE_BY_OPEN_ACTION)[OpenAction] & {
  /** `at`: point in the recording in ms from the start of the file, as the address of “Transkription” takes it. */
  search: { source?: string; at?: number; diaryEntry?: string };
};

/** What a double click does with an item; the card at the item says so. */
export function getOpenAction(item: TimelineItem): OpenAction {
  if (item.kind === "diaryEntry") return "openDiaryEntry";
  return item.kind === "recording" && isRecording(item.source) ? "transcribeRecording" : "showInMaterial";
}

/**
 * Where an item opens.
 *
 * @param positionPlainDateTimeMs Where the playhead stands; a recording opens at this point if the playhead lies on
 *   it, otherwise at its start. `null`: no playhead yet.
 */
export function getOpenTarget(item: TimelineItem, positionPlainDateTimeMs: number | null): OpenTarget {
  const action = getOpenAction(item);
  const place = PLACE_BY_OPEN_ACTION[action];
  if (item.kind === "diaryEntry") return { ...place, search: { diaryEntry: item.diaryEntry.id } };
  if (action === "showInMaterial") return { ...place, search: { source: item.id } };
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
  return { ...PLACE_BY_OPEN_ACTION.transcribeRecording, search: { source: source.id, at: atMediaMs } };
}

/** The address of where an item opens, in the shape the router's `navigate` takes. */
export function getOpenTargetAddress(sessionId: string, openTarget: OpenTarget) {
  const { search } = openTarget;
  if ("task" in openTarget) return { to: TIMELINE_TASKS[openTarget.task].to, params: { sessionId }, search };
  return { to: "/session/$sessionId/$room", params: { sessionId, room: openTarget.room }, search } as const;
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
