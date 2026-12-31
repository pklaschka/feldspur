/**
 * Register all IPC calls, ordered by work step. `main.ts` calls this once at startup. The channel names and types live
 * in `apps/desktop/src/shared/api/index.ts`; it also notes which channel is answered in which file of this folder.
 */
import { registerBackupsIpc } from "./backups.ts";
import { registerDeviceClockIpc } from "./device-clock.ts";
import { registerExportIpc } from "./export.ts";
import { registerOriginalsIpc } from "./originals.ts";
import { registerProjectIpc } from "./project.ts";
import { registerResearchersIpc } from "./researchers.ts";
import { registerReviewIpc } from "./review.ts";
import { registerSessionsIpc } from "./sessions.ts";
import { registerSyncIpc } from "./sync.ts";
export type { BackupIpcErrors } from "./backups.ts";
export type { DeviceClockIpcErrors } from "./device-clock.ts";
export type { ProjectIpcErrors } from "./project.ts";
export type { ReviewIpcErrors } from "./review.ts";
export type { SessionsIpcErrors } from "./sessions.ts";
export type { SyncIpcErrors } from "./sync.ts";

export function registerIpc(): void {
  registerProjectIpc();
  registerBackupsIpc();
  registerResearchersIpc();
  registerSessionsIpc();
  registerSyncIpc();
  registerDeviceClockIpc();
  registerReviewIpc();
  registerExportIpc();
  registerOriginalsIpc();
}
