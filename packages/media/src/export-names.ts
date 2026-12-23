/**
 * The names of the files of an export and the order in which they are written.
 *
 * Context: the plan (`export-plan.ts`), the export itself (`export.ts`) and the app, which names the session's folder
 * after `getBaseName`.
 */
import { README_NAME, RO_CRATE_NAME, MANIFEST_NAME } from "./dataset.ts";
import type { ExportFileKind } from "./export-files.ts";
import { ORIGINALS_DIR } from "./originals-copy.ts";
import { escapeReservedName, getNameStart } from "./safe-name.ts";
import type { SessionTranscript } from "./session-transcript.ts";
import type { ProjectStore } from "@feldspur/core";

/** Longest name from a title, in characters. */
const MAX_NAME_LENGTH = 80;
/**
 * Longest name from a title in bytes. Linux allows 255 for a file name; the rest is for date and endings
 * (“Feldtag_2026-09-14_…_Episoden_Aenderungsprotokoll.feldspur-teil.csv”).
 */
const MAX_NAME_BYTES = 180;

/** File name without characters that bother Windows or macOS. */
export function toSafeName(text: string): string {
  const clean = text
    .normalize("NFC")
    // eslint-disable-next-line no-control-regex -- control characters are not allowed in file names
    .replace(/[\\/:*?"<>|\u0000-\u001f]+/g, " ")
    .replace(/\s+/g, "_")
    .replace(/^[._]+/, "");
  const short = getNameStart(clean, MAX_NAME_LENGTH, MAX_NAME_BYTES).replace(/[._]+$/, "");
  return escapeReservedName(short) || "Einsatz";
}

/**
 * Common name prefix of all files of an export: “Feldtag_{date}_{title}”, with “_Episoden” when cut by episodes. Is
 * also the document name in MAXQDA (see `getDocumentVariables`).
 */
export function getBaseName(sessionTranscript: SessionTranscript): string {
  const base = `Feldtag_${sessionTranscript.header.date}_${toSafeName(sessionTranscript.header.title)}`;
  return sessionTranscript.plan.montageMode === "episodes" ? `${base}_Episoden` : base;
}

/**
 * Name of the project file copy in the export folder: the project name with extension `.feldspur`. It contains paths of
 * one's own computer; when opened, “Originale suchen” (find originals) finds the copies under `Originale/` by their
 * checksum.
 */
export function getProjectFileName(store: ProjectStore): string {
  return `${toSafeName(store.getMeta("name") || "Projekt")}.feldspur`;
}

/**
 * Name of each kind of file in the export folder, in the order the export writes them: first the small files that are
 * always included, so that they already lie in the folder if the long montage video fails; at the end the files that
 * describe all others. `Originale/` stands for all copies of the originals and the project file next to them.
 */
export const EXPORT_FILE_NAME_BY_KIND = {
  sessionTranscript: (base) => `${base}.docx`,
  documentVariables: (base) => `${base}_Variablen.xlsx`,
  companionLog: (base) => `${base}_Begleitprotokoll.csv`,
  montageVideo: (base) => `${base}.mp4`,
  viewer: (base) => `${base}.html`,
  editList: (base) => `${base}_Resolve.fcpxml`,
  originals: () => `${ORIGINALS_DIR}/`,
  changeLog: (base) => `${base}_Aenderungsprotokoll.csv`,
  readme: () => README_NAME,
  roCrate: () => RO_CRATE_NAME,
  checksumList: () => MANIFEST_NAME,
} as const satisfies Record<ExportFileKind, (base: string) => string>;

/** The kinds of files in the order the export writes them (`EXPORT_FILE_NAME_BY_KIND`). */
export const EXPORT_FILE_KINDS_IN_WRITING_ORDER = Object.keys(EXPORT_FILE_NAME_BY_KIND) as ExportFileKind[];
