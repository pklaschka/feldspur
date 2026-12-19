/**
 * Door of the room “Zeitachse” (timeline). It knows no other rooms; composition happens in `shell`, which also asks
 * `isEveryDeviceClockSynced` whether the way on to the next room is the header's main button. See `README.md`.
 */
export { TimelineRoom } from "./Room.tsx";
export { TIMELINE_COMMANDS } from "./commands.ts";
export { isEveryDeviceClockSynced } from "./deviceClockProgress.ts";
