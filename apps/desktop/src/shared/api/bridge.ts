/**
 * `FeldspurApi`: all calls available to the UI as `window.feldspur` (`apps/desktop/src/preload/preload.ts`), split by
 * UI area. A UI module can thus state which part it needs (`MaterialApi`) instead of requiring the whole interface.
 *
 * Part of the interface between UI and main process; overview in `apps/desktop/src/shared/api/index.ts`. Everything here must
 * be transferable via IPC (JSON-like data only).
 */
import type { MaterialApi } from "./bridge-material.ts";
import type { ExportApi } from "./bridge-export.ts";
import type { ProjectApi, SessionApi } from "./bridge-project.ts";
import type { TimelineApi, TranscriptionApi } from "./bridge-review.ts";

/**
 * Everything the UI can ask of the main process; available in the window as `window.feldspur`. Composed of the partial
 * interfaces in `bridge-*.ts`, one per UI area. Where a call is answered is noted at `IPC` (`apps/desktop/src/shared/api/ipc.ts`).
 *
 * Calls that change data are one undo step each and mostly reply with the new `SessionView`. The `on…` methods register
 * a listener and return the function for unsubscribing.
 */
export interface FeldspurApi extends ProjectApi, SessionApi, MaterialApi, TranscriptionApi, TimelineApi, ExportApi {}
