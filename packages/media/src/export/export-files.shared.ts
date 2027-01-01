/**
 * The files an export consists of: their kinds, their state while an export runs, and what the next export does with
 * each. Without Node dependencies, so the UI can use the lists (`@feldspur/media/export-files`).
 *
 * Context: the room “Ausgabe” shows one row per kind of file. `export.ts` reports the kinds while writing, `export-plan.ts`
 * plans them, `apps/desktop/src/main/` hands both to the UI (`shared/api/export.ts`).
 */

/** A file of the running (or just ended) export with its state. */
export interface ExportFileProgress {
  exportFileKind: ExportFileKind;
  /** Name in the session's export folder; `Originale/` for all copies of the originals together. */
  name: string;
  state: ExportFileState;
  /** Size of what is in the folder (all copies of the originals together); null while it is not finished. */
  sizeBytes: number | null;
}

/** One row of the list in the room “Ausgabe”: a kind of file and what the next export does with it. */
export interface PlannedExportFile {
  exportFileKind: ExportFileKind;
  /** Whether the defaults include it; session transcript, document variables and companion log always. */
  isChosen: boolean;
  nextAction: ExportFileNextAction;
  /** Size in bytes: of the file in the folder, or an estimate (`isSizeEstimated`); null: not known. */
  sizeBytes: number | null;
  isSizeEstimated: boolean;
}

/** The files an export can contain, in the order of the list in the room “Ausgabe”. */
export const EXPORT_FILE_KINDS = {
  /** Session transcript (.docx); always included, like the next two. */
  sessionTranscript: true,
  /** Document variables for MAXQDA (.xlsx). */
  documentVariables: true,
  /** Companion log (.csv): origin, checksum and time evidence of every file. */
  companionLog: true,
  /** Montage video (.mp4). */
  montageVideo: true,
  /** Viewer (.html); only together with the montage video. */
  viewer: true,
  /** LIESMICH.html (readme). */
  readme: true,
  /** The session's change log (.csv). */
  changeLog: true,
  /** Checksum list (`manifest-sha256.txt`). */
  checksumList: true,
  /** Metadata as RO-Crate (`ro-crate-metadata.json`). */
  roCrate: true,
  /** The copies of the originals (`Originale/`) together with the copy of the project file. */
  originals: true,
  /** Edit list for DaVinci Resolve (.fcpxml). */
  editList: true,
} as const satisfies Record<string, true>;
/** Kind of a file of an export (`EXPORT_FILE_KINDS`). */
export type ExportFileKind = keyof typeof EXPORT_FILE_KINDS;

/** Endings of the file names per kind of file; the first one that matches decides. */
const EXPORT_FILE_KIND_BY_NAME_PATTERN: readonly [RegExp, ExportFileKind][] = [
  [/^Originale\/|\.feldspur$/, "originals"],
  [/^LIESMICH\.html$/, "readme"],
  [/^manifest-sha256\.txt$/, "checksumList"],
  [/^ro-crate-metadata\.json$/, "roCrate"],
  [/_Variablen\.xlsx$/, "documentVariables"],
  [/_Begleitprotokoll\.csv$/, "companionLog"],
  [/_Aenderungsprotokoll\.csv$/, "changeLog"],
  [/_Resolve\.fcpxml$/, "editList"],
  [/\.docx$/, "sessionTranscript"],
  [/\.mp4$/, "montageVideo"],
  [/\.html$/, "viewer"],
];

/** States of a file while an export runs, and at its end. */
export const EXPORT_FILE_STATES = {
  /** Not written yet. */
  pending: true,
  /** Being written right now. */
  active: true,
  /** Completely written and in the folder. */
  done: true,
  /** In the folder unchanged since the last export; not written again. */
  kept: true,
  /** The export ended while writing it, or could not write it. */
  failed: true,
} as const satisfies Record<string, true>;
/** State of a file during the export (`EXPORT_FILE_STATES`). */
export type ExportFileState = keyof typeof EXPORT_FILE_STATES;

/** What the next export does with a file. */
export const EXPORT_FILE_NEXT_ACTIONS = {
  /** Writes it (for the first time or again). */
  write: true,
  /** Leaves the one in the folder: it still matches (= „bleibt liegen“). */
  keep: true,
  /** Takes the one of the last export out of the folder: no longer chosen. */
  remove: true,
  /** Nothing: not chosen, and none in the folder. */
  none: true,
} as const satisfies Record<string, true>;
/** What the next export does with a file (`EXPORT_FILE_NEXT_ACTIONS`). */
export type ExportFileNextAction = keyof typeof EXPORT_FILE_NEXT_ACTIONS;

/** What an export needs disk space for; names the reason in `media/export.notEnoughSpace`. */
export const EXPORT_SPACE_NEEDS = {
  /** The montage video in the export folder. */
  montageVideo: true,
  /** The copies of the originals in the export folder. */
  originals: true,
  /** The audio tracks in the working folder (the system's temp directory). */
  workFolder: true,
} as const satisfies Record<string, true>;
/** What an export needs disk space for (`EXPORT_SPACE_NEEDS`). */
export type ExportSpaceNeed = keyof typeof EXPORT_SPACE_NEEDS;

/** Subfolder of the copies in the session's export folder. */
export const ORIGINALS_FOLDER = "Originale";

/**
 * The kind of a file of an export, by its name in the session's export folder (as in `ExportRecord.files`).
 *
 * @returns null for a name no export writes.
 */
export function getExportFileKind(fileName: string): ExportFileKind | null {
  return EXPORT_FILE_KIND_BY_NAME_PATTERN.find(([pattern]) => pattern.test(fileName))?.[1] ?? null;
}

/** Is a file in this state complete in the folder, whether just written or kept from the last export? */
export function isExportFileInFolder(exportFile: Pick<ExportFileProgress, "state">): boolean {
  return exportFile.state === "done" || exportFile.state === "kept";
}

/**
 * Whether an export is what one with the project's defaults would write now (= „aktuell“, otherwise „veraltet“). The one
 * rule for the room “Ausgabe”, the list “Offen”, the overview and “Alle Einsätze ausgeben”, from what `compareExport`
 * found.
 */
export function isExportCurrent(comparison: {
  staleReasons: readonly unknown[];
  missingFileNames: readonly string[];
}): boolean {
  return comparison.staleReasons.length === 0 && comparison.missingFileNames.length === 0;
}
