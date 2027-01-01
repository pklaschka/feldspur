/**
 * Where the pencil at a line of the session transcript leads: to the place where the line comes into being. The room
 * “Vorschau” only builds the address, it knows no other room (as `rooms/transcription` builds its way to the time
 * axis). Pure functions; the shapes are those the router's `navigate` and `Link` take.
 */
import type { SessionTranscriptEntryOrigin } from "../../../../shared/api/index.ts";

/**
 * The address the pencil at a line leads to, by the line's origin
 * (`SessionPreview.sessionTranscriptEntryOrigins`): a transcript line and a diary entry open in the room
 * “Transkription”, as does a photo (image description and stack live there); the start of a recording, a sync signal
 * and the head of an episode are shown on the time axis, in its task “Uhren”.
 */
export function getEditAddress(sessionId: string, origin: SessionTranscriptEntryOrigin) {
  if (origin.kind === "diary") return getTranscriptionAddress(sessionId, { diaryEntry: origin.id });
  if (origin.kind === "episode") return getDeviceClocksTaskAddress(sessionId, { episode: origin.episodeNumber });
  if (origin.kind === "source")
    return origin.isPhoto
      ? getTranscriptionAddress(sessionId, { source: origin.id })
      : getDeviceClocksTaskAddress(sessionId, { source: origin.id });
  const placeInRecording = { source: origin.id, at: origin.atMediaMs };
  return origin.kind === "line"
    ? getTranscriptionAddress(sessionId, placeInRecording)
    : getDeviceClocksTaskAddress(sessionId, placeInRecording);
}

/**
 * The address “Uhr abgleichen” leads to: the task “Uhren” of the time axis with a file whose place waits for its
 * device's clock.
 */
export function getDeviceClockSyncAddress(sessionId: string, sourceId: string) {
  return getDeviceClocksTaskAddress(sessionId, { source: sourceId });
}

/**
 * The address “Auf der Zeitachse prüfen” leads to: the task “Zu entscheiden” of the time axis, where places that are
 * uncertain for another reason than a device's clock are confirmed.
 */
export function getDecisionsTaskAddress(sessionId: string) {
  return { to: "/session/$sessionId/timeline/decisions", params: { sessionId } } as const;
}

/** The address of the room “Material” of the session (“Zum Material”, “Im Material zeigen”). */
export function getMaterialRoomAddress(sessionId: string) {
  return { to: "/session/$sessionId/$room", params: { sessionId, room: "material" } } as const;
}

/** The address of the room “Zeitachse” of the session, at the task open there last (“Zur Zeitachse”). */
export function getTimelineRoomAddress(sessionId: string) {
  return { to: "/session/$sessionId/timeline", params: { sessionId } } as const;
}

/** Address of the room “Transkription” of a session with what is to be open there. */
function getTranscriptionAddress(sessionId: string, search: { source?: string; at?: number; diaryEntry?: string }) {
  return { to: "/session/$sessionId/$room", params: { sessionId, room: "transcription" }, search } as const;
}

/** Address of the task “Uhren” of the time axis of a session with what is to be shown there. */
function getDeviceClocksTaskAddress(sessionId: string, search: { source?: string; at?: number; episode?: number }) {
  return { to: "/session/$sessionId/timeline/clocks", params: { sessionId }, search } as const;
}
