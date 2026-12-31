/**
 * Door to the volume routing alone (`./volumeRouting.ts`): for code that must not bring the rest of `platform`
 * along. The page inside the frame of the room “Vorschau” is a document of its own, without React, stores or the
 * bridge to the main process; through `platform/index.ts` it would load and start all of them. Everyone else imports
 * the same from `platform/index.ts`.
 */
export { applyVolume, closeSharedAudioContext, setListeningGain } from "./volumeRouting.ts";
export { createVolumeRouting, getAppliedVolumeOfSource, releaseVolume, type VolumeRouting } from "./volumeRouting.ts";
