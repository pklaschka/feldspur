/** Tür des Moduls `platform`: die Naht der Oberfläche nach außen. Aufbau und Regeln in `README.md` daneben. */
export { bridge } from "./bridge.ts";
export { PlatformProvider, usePlatform } from "./context.tsx";
export { fakePlatform } from "./fake.ts";
export { onPosition, playback, usePlayback } from "./playback.ts";
export type { Platform } from "./platform.ts";
export { createQueryClient, projectQuery, setProject } from "./queries.ts";
export { createRoomStore, resetRoomStores } from "./roomStore.ts";
