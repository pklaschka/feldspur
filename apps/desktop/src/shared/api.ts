/**
 * Interface between UI (renderer) and main process. Everything here must be transferable via IPC (JSON-like data only).
 * This file is the door; the content is split by UI area in the `api/` folder next to it:
 *
 * - `api/project.ts`: project, backups, citing, overview
 * - `api/session.ts`: `SessionView`, the whole session as the UI shows it, and the history
 * - `api/material.ts`: sources, devices, time evidence, sync, collecting, originals
 * - `api/transcription.ts`: transcript, diary, context, notes
 * - `api/timeline.ts`: episodes and gaps
 * - `api/output.ts`: preview and export
 * - `api/bridge.ts`: `FeldspurApi`, all calls behind `window.feldspur`, one partial interface per area
 * - `api/ipc.ts`: `IPC`, the matching channel names; it notes which file under `apps/desktop/src/main/ipc/` answers
 *   which channel
 * - `api/media.ts`: addresses for displaying and playing the originals
 *
 * The `…View` types are the parts of the view, the `…Input` and `…Patch` types what the UI sends back. Always import this
 * file, not a single one from `api/`.
 */
export * from "./api/project.ts";
export * from "./api/session.ts";
export * from "./api/material.ts";
export * from "./api/transcription.ts";
export * from "./api/timeline.ts";
export * from "./api/output.ts";
export * from "./api/bridge.ts";
export * from "./api/ipc.ts";
export * from "./api/media.ts";
