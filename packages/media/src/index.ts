/**
 * Public interface of `@feldspur/media`: everything that works with files (collecting, audio analysis, checking
 * originals, export, montage video). Builds on `@feldspur/core` (data model, time resolution, project file); the core
 * does not know this package.
 *
 * Only the app's main process loads this entry point (`apps/desktop/src/main/`), because almost everything here needs
 * Node (file system, ffmpeg). The UI (renderer) only takes types from here; what it needs at runtime it imports via the
 * subpaths from `packages/media/package.json` (`/layout`, `/field-calendar`, `/methods-table`).
 */
export * from "./import/classify.ts";
export * from "./import/evidence.ts";
export * from "./import/hash.ts";
export * from "./import/import.ts";
export * from "./pdf-pages.ts";
export * from "./import/probe.ts";
export * from "./tools.ts";
export * from "./process.ts";
export * from "./analysis/audio.ts";
export * from "./analysis/sync.ts";
export * from "./analysis/analyze.ts";
export * from "./documents/session-transcript.ts";
export * from "./montage/stills.ts";
export * from "./documents/docx.ts";
export * from "./montage/montage-shots.ts";
export { getMontageRenderWorkMs } from "./montage/montage-render-work.ts";
export * from "./montage/montage-size.ts";
export * from "./montage/montage-encoder.ts";
export * from "./montage/montage-video.ts";
export * from "./export/export.ts";
export type { ExportOptions, ExportResult } from "./export/export-options.ts";
export * from "./export/export-names.ts";
export * from "./export/export-settings.ts";
export * from "./documents/companion-log.ts";
export * from "./documents/document-variables.ts";
export * from "./export/export-files.ts";
export * from "./export/export-plan.ts";
export { getFileStampText, getSizeBytesFromStamp, type ExportFolderState } from "./export/export-keep.ts";
export { getExportSessionIds } from "./export/export-identity.ts";
export { ensureSpace, getMontageVideoSpaceNeeds } from "./export/folder/export-space.ts";
export { requireExportFolder } from "./export/export-check.ts";
export { isSameFile } from "./export/folder/export-protection.ts";
export { writeViaPartFile } from "./export/export-write.ts";
export * from "./export/export-steps.ts";
export { removeOutdatedWorkFolders } from "./export/folder/export-work-folder.ts";
export * from "./export/write-check.ts";
export * from "./import/recording-transcript-import.ts";
export * from "./montage/fcpxml.ts";
export * from "./montage/montage-preview.ts";
export * from "./montage/layout.ts";
export * from "./analysis/waveform.ts";
export * from "./analysis/align.ts";
export * from "./documents/csv.ts";
export { formatShortOriginalPath } from "./import/original-path.ts";
export { isSamePath, toPathKey } from "./same-path.ts";
export { escapeHtml } from "./documents/xml.ts";
export * from "./import/integrity.ts";
export * from "./export/export-state.ts";
export * from "./documents/note-text.ts";
export * from "./context.ts";
export { getViewerData } from "./viewer/viewer-data.ts";
export { formatSessionTranscriptHtml, getViewerParts, VIEWER_CSP, type ViewerParts } from "./viewer/html.ts";
export * from "./import/clip-times.ts";
export * from "./log.ts";
export * from "./documents/methods-summary.ts";
export * from "./documents/methods-table.ts";
export * from "./documents/readme.ts";
export * from "./dataset/project-folder.ts";
export * from "./dataset/dataset.ts";
export * from "./dataset/present-persons.ts";
export * from "./dataset/ro-crate.ts";
export * from "./dataset/ro-crate-project.ts";
export * from "./export/originals-copy.ts";
export * from "./dataset/field-calendar.ts";
