/**
 * Door of the room “Transkription” (transcription). It knows no other rooms; composition happens in `shell`, which
 * also lists the room's commands. See `README.md`.
 */
export { TranscriptionRoom } from "./Room.tsx";
export { TRANSCRIPTION_COMMANDS } from "./commands.ts";
export type { TranscriptionSearchMark } from "./store.ts";
export { TRANSCRIPTION_KEY_SHEET } from "./keySheet.ts";
export { isTranscriptionWorkDone } from "./diary/progress/diaryTranscriptionOrder.ts";
