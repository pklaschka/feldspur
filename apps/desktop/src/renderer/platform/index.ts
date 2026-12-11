/** Door of the `platform` module: the UI's seam to the outside. Structure and rules in `README.md` next to it. */
export { bridge } from "./bridge.ts";
export {
  cancelCollecting,
  collectedQuery,
  collectingQuery,
  collectMutation,
  dismissCollected,
  keepOtherDay,
  type Collected,
  type Collecting,
  type Taken,
} from "./collecting.ts";
export {
  originalsOutcomeQuery,
  originalsRunQuery,
  setOriginalsOutcome,
  setOriginalsRun,
  type OriginalsOutcome,
  type OriginalsRun,
} from "./originals.ts";
export { PlatformProvider, usePlatform } from "./context.tsx";
export { fakePlatform } from "./fake.ts";
export { KIND_ICON } from "./kinds.ts";
export { MediaAddressProvider, useMediaAddress } from "./media.tsx";
export { onPosition, playback, usePlayback } from "./playback.ts";
export type { Platform } from "./platform.ts";
export {
  backupsQuery,
  changeLogQuery,
  citationQuery,
  createQueryClient,
  historyQuery,
  projectOverviewQuery,
  projectQuery,
  recentProjectsQuery,
  researchersQuery,
  sessionViewQuery,
  setProject,
  setResearchers,
  setSessionView,
  staleOtherSessions,
} from "./queries.ts";
export { createRoomStore, resetRoomStores } from "./roomStore.ts";
export { readStored, writeStored } from "./stored.ts";
