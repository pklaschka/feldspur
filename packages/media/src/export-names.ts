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
 * (“2026-09-14_…_Episoden_Aenderungsprotokoll.feldspur-teil.csv”).
 */
const MAX_NAME_BYTES = 180;

/** The beginning of a cleaned text that is short enough for a file name. */
const shortenName = (cleanName: string) => getNameStart(cleanName, MAX_NAME_LENGTH, MAX_NAME_BYTES);

/** File name without characters that bother Windows or macOS; the project file's copy keeps its name otherwise. */
export function toSafeName(text: string): string {
  const cleanName = text
    .normalize("NFC")
    // eslint-disable-next-line no-control-regex -- control characters are not allowed in file names
    .replace(/[\\/:*?"<>|\u0000-\u001f]+/g, " ")
    .replace(/\s+/g, "_")
    .replace(/^[._]+/, "");
  return escapeReservedName(shortenName(cleanName).replace(/[._]+$/, "")) || "Einsatz";
}

/**
 * A session's title as part of a file name: letters and digits of every script, everything between them one hyphen
 * (“Wochenmarkt, zweiter Besuch” → “Wochenmarkt-zweiter-Besuch”). Umlauts stay. As “_” never comes from the title, it
 * separates date, title and what a file is without doubt.
 *
 * @returns “Einsatz” for a title without a letter or digit.
 */
export function formatTitleForFileName(title: string): string {
  const hyphenatedTitle = title
    .normalize("NFC")
    // An apostrophe stands inside a word: “Zuris’” is not two words.
    .replace(/['’‘ʼ]/gu, "")
    // Variation selectors count as marks, but belong to the emoji that go too.
    .replace(/[\u{FE00}-\u{FE0F}]/gu, "")
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, "-")
    .replace(/^-/, "");
  return shortenName(hyphenatedTitle).replace(/-$/, "") || "Einsatz";
}

/**
 * Common name prefix of all files of an export: “{date}_{title}”, with “_Episoden” when cut by episodes. Is also the
 * name of the session's folder and the document name in MAXQDA (see `getDocumentVariables`). Up to v0.5 it began with
 * “Feldtag_”; folders from then stay as they are, and the next export goes into a new one.
 */
export function getBaseName({ header, plan }: SessionTranscript): string {
  const base = `${header.date}_${formatTitleForFileName(header.title)}`;
  return plan.montageMode === "episodes" ? `${base}_Episoden` : base;
}

/**
 * Name of the project file copy in the session's export folder: the project name with extension `.feldspur`. It
 * contains paths of one's own computer; when opened, “Originale suchen” (find originals) finds the copies under
 * `Originale/` by their checksum.
 */
export function getProjectFileName(store: ProjectStore): string {
  return `${toSafeName(store.getMeta("name") || "Projekt")}.feldspur`;
}

/**
 * Name of each kind of file in the session's export folder, in the order the export writes them: first the small files
 * that are always included, so that they already lie in the folder if the long montage video fails; at the end the
 * files that describe all others. `Originale/` stands for all copies of the originals and the project file next to
 * them.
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
