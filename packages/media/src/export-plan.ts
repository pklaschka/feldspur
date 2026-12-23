/**
 * What the next export of a session does with each kind of file: write it, leave it in the folder, take it out. Read
 * only; the export itself runs in `export.ts`.
 *
 * Context: the list in the room “Ausgabe” (`getSessionOutputOverview`, `apps/desktop/src/main/`).
 */
import type { ExportRecord, ExportSettings, Id, ProjectStore } from "@feldspur/core";
import { EXPORT_FILE_KINDS, type ExportFileKind, type PlannedExportFile } from "./export-files.ts";

/** What `planExportFiles` needs besides the session. */
export interface ExportPlanOptions {
  /** The settings the next export would use. */
  settings: ExportSettings;
  /** The session's last export; null if there is none. */
  lastExport: ExportRecord | null;
  /** The session's folder the next export would write; null while no output folder is chosen. */
  sessionOutputDir: string | null;
}

/** Whether the settings include a kind of file. */
function isKindChosen(kind: ExportFileKind, settings: ExportSettings): boolean {
  switch (kind) {
    case "sessionTranscript":
    case "documentVariables":
    case "companionLog":
      return true;
    case "montageVideo":
      return settings.video;
    case "viewer":
      return settings.video && settings.viewer;
    case "checksumList":
      return settings.manifest;
    case "editList":
      return settings.resolve;
    default:
      return settings[kind];
  }
}

/**
 * One entry per kind of file, in the order of `EXPORT_FILE_KINDS`. Sizes come from the files in the folder; estimates
 * for the montage video and the originals are the caller's to fill in, because they depend on what this computer
 * learned.
 *
 * So far every chosen file counts as written anew: that is what `exportSession` does.
 */
export function planExportFiles(
  _store: ProjectStore,
  _sessionId: Id,
  { settings }: ExportPlanOptions,
): PlannedExportFile[] {
  return (Object.keys(EXPORT_FILE_KINDS) as ExportFileKind[]).map((kind) => {
    const isChosen = isKindChosen(kind, settings);
    return { kind, isChosen, nextAction: isChosen ? "write" : "none", sizeBytes: null, isSizeEstimated: false };
  });
}
