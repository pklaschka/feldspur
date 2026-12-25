/**
 * Public interface of `@feldspur/media`: everything that works with files (collecting, audio analysis, checking
 * originals, export, montage video). Builds on `@feldspur/core` (data model, time resolution, project file); the core
 * does not know this package.
 *
 * Only the app's main process loads this entry point (`apps/desktop/src/main/`), because almost everything here needs
 * Node (file system, ffmpeg). The UI (renderer) only takes types from here; what it needs at runtime it imports via the
 * subpaths from `packages/media/package.json` (`/layout`, `/field-calendar`, `/methods-table`).
 */
export * from "./classify.ts";
export * from "./evidence.ts";
export * from "./hash.ts";
export * from "./import.ts";
export * from "./pdf-pages.ts";
export * from "./probe.ts";
export * from "./tools.ts";
export * from "./process.ts";
export * from "./audio.ts";
export * from "./sync.ts";
export * from "./analyze.ts";
export * from "./session-transcript.ts";
export * from "./stills.ts";
export * from "./docx.ts";
export * from "./montage-shots.ts";
export { getMontageRenderWorkMs } from "./montage-render-work.ts";
export * from "./montage-size.ts";
export * from "./montage-encoder.ts";
export * from "./montage-video.ts";
export * from "./export.ts";
export type { ExportOptions, ExportResult } from "./export-options.ts";
export * from "./export-names.ts";
export * from "./export-settings.ts";
export * from "./companion-log.ts";
export * from "./document-variables.ts";
export * from "./export-files.ts";
export * from "./export-plan.ts";
export { getFileStampText, getSizeBytesFromStamp, type ExportFolderState } from "./export-keep.ts";
export { getExportSessionIds } from "./export-identity.ts";
export { ensureSpace, getMontageVideoSpaceNeeds } from "./export-space.ts";
export { requireExportFolder } from "./export-check.ts";
export { isSameFile } from "./export-protection.ts";
export { writeViaPartFile } from "./export-write.ts";
export * from "./export-steps.ts";
export { removeOutdatedWorkFolders } from "./export-work-folder.ts";
export * from "./write-check.ts";
export * from "./recording-transcript-import.ts";
export * from "./fcpxml.ts";
export * from "./montage-preview.ts";
export * from "./layout.ts";
export * from "./waveform.ts";
export * from "./align.ts";
export * from "./csv.ts";
export { formatShortOriginalPath } from "./original-path.ts";
export { isSamePath, toPathKey } from "./same-path.ts";
export { escapeHtml } from "./xml.ts";
export * from "./integrity.ts";
export * from "./export-state.ts";
export * from "./note-text.ts";
export * from "./context.ts";
export { getViewerData } from "./viewer/viewer-data.ts";
export { formatSessionTranscriptHtml, getViewerParts, VIEWER_CSP, type ViewerParts } from "./viewer/html.ts";
export * from "./clip-times.ts";
export * from "./log.ts";
export * from "./methods-summary.ts";
export * from "./methods-table.ts";
export * from "./readme.ts";
export * from "./project-folder.ts";
export * from "./dataset.ts";
export * from "./present-persons.ts";
export * from "./ro-crate.ts";
export * from "./ro-crate-project.ts";
export * from "./originals-copy.ts";
export * from "./field-calendar.ts";
