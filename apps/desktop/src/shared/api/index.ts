/**
 * Interface between UI (renderer) and main process. Everything here must be transferable via IPC (JSON-like data only).
 * This file is the door; the content is split by UI area next to it:
 *
 * - `project.ts`: project, backups, citing, overview, researchers
 * - `menu.ts`: the application menu (menu bar) the UI sends to the main process
 * - `session.ts`: `SessionView`, the whole session as the UI shows it, and the history
 * - `material.ts`: sources, time evidence, collecting
 * - `clocks.ts`: devices and their clocks, anchors, sync
 * - `originals.ts`: the originals and their checks
 * - `transcription.ts`: transcript, diary, context, notes
 * - `timeline.ts`: episodes and gaps
 * - `export.ts`: export of a session and of all sessions
 * - `preview.ts`: what the room “Vorschau” shows
 * - `bridge.ts`: `FeldspurApi`, all calls behind `window.feldspur`, made of one partial interface per area in
 *   `bridge-project.ts`, `bridge-material.ts`, `bridge-review.ts` and `bridge-export.ts`
 * - `ipc.ts`: `IPC`, the matching channel names; it notes which file under `apps/desktop/src/main/ipc/` answers
 *   which channel
 * - `media.ts`: addresses for displaying and playing the originals
 *
 * The `…View` types are the parts of the view, the `…Input` and `…Patch` types what the UI sends back. Always import
 * this file, not one of the others.
 */
export * from "./project.ts";
export * from "./menu.ts";
export * from "./session.ts";
export * from "./material.ts";
export * from "./clocks.ts";
export * from "./originals.ts";
export * from "./transcription.ts";
export * from "./timeline.ts";
export * from "./export.ts";
export * from "./preview.ts";
export * from "./bridge.ts";
export * from "./bridge-project.ts";
export * from "./bridge-material.ts";
export * from "./bridge-review.ts";
export * from "./bridge-export.ts";
export * from "./ipc.ts";
export * from "./media.ts";
