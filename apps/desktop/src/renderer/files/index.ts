/**
 * Door of the `files` module: what more than one room does with a file of the session (the dialog “Uhrzeit eintragen”,
 * the questions it asks of a file, and the mutation that changes what a session holds). See `README.md`.
 */
export {
  acceptsTimeEvidence,
  areEpisodesProvisional,
  getContextChoice,
  getTimedNeighbours,
  isRecording,
} from "./fileTasks.ts";
export { getFileNameWithoutExtension } from "./fileName.ts";
export { TimeEntry } from "./TimeEntry.tsx";
export { useSessionChangeMutation } from "./useSessionChangeMutation.ts";
