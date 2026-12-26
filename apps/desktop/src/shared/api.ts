/**
 * Interface between UI (renderer) and main process. Everything here must be transferable via IPC (JSON-like data only).
 * This file is the door; the content is split by UI area in the `api/` folder next to it:
 *
 * - `api/project.ts`: project, backups, citing, overview, researchers
 * - `api/menu.ts`: the application menu (menu bar) the UI sends to the main process
 * - `api/session.ts`: `SessionView`, the whole session as the UI shows it, and the history
 * - `api/material.ts`: sources, time evidence, collecting
 * - `api/clocks.ts`: devices and their clocks, anchors, sync
 * - `api/originals.ts`: the originals and their checks
 * - `api/transcription.ts`: transcript, diary, context, notes
 * - `api/timeline.ts`: episodes and gaps
 * - `api/export.ts`: export of a session and of all sessions
 * - `api/preview.ts`: what the room “Vorschau” shows
 * - `api/bridge.ts`: `FeldspurApi`, all calls behind `window.feldspur`, made of one partial interface per area in
 *   `api/bridge-project.ts`, `api/bridge-material.ts`, `api/bridge-review.ts` and `api/bridge-export.ts`
 * - `api/ipc.ts`: `IPC`, the matching channel names; it notes which file under `apps/desktop/src/main/ipc/` answers
 *   which channel
 * - `api/media.ts`: addresses for displaying and playing the originals
 *
 * The `…View` types are the parts of the view, the `…Input` and `…Patch` types what the UI sends back. Always import
 * this file, not a single one from `api/`.
 */
export * from "./api/project.ts";
export * from "./api/menu.ts";
export * from "./api/session.ts";
export * from "./api/material.ts";
export * from "./api/clocks.ts";
export * from "./api/originals.ts";
export * from "./api/transcription.ts";
export * from "./api/timeline.ts";
export * from "./api/export.ts";
export * from "./api/preview.ts";
export * from "./api/bridge.ts";
export * from "./api/bridge-project.ts";
export * from "./api/bridge-material.ts";
export * from "./api/bridge-review.ts";
export * from "./api/bridge-export.ts";
export * from "./api/ipc.ts";
export * from "./api/media.ts";
