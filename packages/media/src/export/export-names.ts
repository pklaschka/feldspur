/**
 * The names of the files of an export and the order in which they are written.
 *
 * Context: the plan (`export-plan.ts`), the export itself (`export.ts`) and the app, which names the session's folder
 * after `getBaseName`.
 */
import { basename } from "node:path";
import { escapeReservedName, getNameStart } from "../safe-name.ts";
import type { FieldSession, Id, ProjectStore, Source } from "@feldspur/core";
import { MANIFEST_NAME, README_NAME, RO_CRATE_NAME } from "../dataset/index.shared.ts";
import { type ExportFileKind, ORIGINALS_FOLDER } from "./export-files.shared.ts";
import type { SessionTranscript } from "../session-transcript/index.shared.ts";
import type { ExportFolderState } from "./export-folder-state.ts";
import { statSync } from "node:fs";
import { getOutPath, type OriginalCopy, planOriginals } from "./writing/index.ts";

/** The files of one export by name. */
export interface ExportNames {
  /** Common name prefix (`getBaseName`), also the document name in MAXQDA. */
  base: string;
  /** Names per kind of file, only of the kinds that are part of the export, in the order of writing. */
  fileNamesByExportFileKind: ReadonlyMap<ExportFileKind, readonly string[]>;
  /** The copies of the originals; empty without them. */
  copies: OriginalCopy[];
  /** Name of the project file's copy; null without it. */
  projectFileName: string | null;
}

/** Longest name from a title, in characters. */
const MAX_NAME_LENGTH = 80;
/**
 * Longest name from a title in bytes. Linux allows 255 for a file name; the rest is for date and endings
 * (“2026-09-14_…_Episoden_Aenderungsprotokoll.feldspur-teil.csv”).
 */
const MAX_NAME_BYTES = 180;

/** What may follow the plain stem in the name of a session's folder: number of the session, cut, free folder. */
const FOLDER_NAME_REST = /^(?<sessionSuffix>-\d+)?(?:_episoden)?(?: \(\d+\))?$/;

/**
 * Name of each kind of file in the session's export folder, in the order the export writes them: first the small files
 * that are always included, so that they are already in the folder if the long montage video fails; at the end the
 * files that describe all others. `Originale/` stands for all copies of the originals and the project file next to
 * them.
 */
export const FILE_NAME_BY_EXPORT_FILE_KIND = {
  sessionTranscript: (base) => `${base}.docx`,
  documentVariables: (base) => `${base}_Variablen.xlsx`,
  companionLog: (base) => `${base}_Begleitprotokoll.csv`,
  montageVideo: (base) => `${base}.mp4`,
  viewer: (base) => `${base}.html`,
  editList: (base) => `${base}_Resolve.fcpxml`,
  originals: () => `${ORIGINALS_FOLDER}/`,
  changeLog: (base) => `${base}_Aenderungsprotokoll.csv`,
  readme: () => README_NAME,
  roCrate: () => RO_CRATE_NAME,
  checksumList: () => MANIFEST_NAME,
} as const satisfies Record<ExportFileKind, (base: string) => string>;

/** The kinds of files in the order the export writes them (`FILE_NAME_BY_EXPORT_FILE_KIND`). */
export const EXPORT_FILE_KINDS_IN_WRITING_ORDER = Object.keys(FILE_NAME_BY_EXPORT_FILE_KIND) as ExportFileKind[];

/** Names of all files an export with these kinds writes. */
export function getExportNames(
  store: ProjectStore,
  sessionTranscript: SessionTranscript,
  chosenExportFileKinds: ReadonlySet<ExportFileKind>,
  options: { hasProjectFile: boolean },
): ExportNames {
  const base = getBaseName(store, sessionTranscript);
  const hasOriginals = chosenExportFileKinds.has("originals");
  // Copies of the originals (issue #208): all sources of the session, as in the companion log.
  const copies = hasOriginals
    ? planOriginals(sessionTranscript.timelineInput.sources, sessionTranscript.timelineInput.devices)
    : [];
  // With the originals also the project file (Zuri 27.11.2026): raw material and working state are then in one place.
  const projectFileName = hasOriginals && options.hasProjectFile ? getProjectFileName(store) : null;
  const originalsNames = [...copies.map((copy) => copy.path), ...(projectFileName ? [projectFileName] : [])];
  return {
    base,
    copies,
    projectFileName,
    fileNamesByExportFileKind: new Map(
      EXPORT_FILE_KINDS_IN_WRITING_ORDER.filter((exportFileKind) => chosenExportFileKinds.has(exportFileKind)).map(
        (exportFileKind) => [
          exportFileKind,
          exportFileKind === "originals" ? originalsNames : [FILE_NAME_BY_EXPORT_FILE_KIND[exportFileKind](base)],
        ],
      ),
    ),
  };
}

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
    // An apostrophe is part of a word: “Zuris’” is not two words.
    .replace(/['’‘ʼ]/gu, "")
    // Variation selectors count as marks, but belong to the emoji that go too.
    .replace(/[\u{FE00}-\u{FE0F}]/gu, "")
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, "-")
    .replace(/^-/, "");
  return shortenName(hyphenatedTitle).replace(/-$/, "") || "Einsatz";
}

/**
 * Common name prefix of all files of an export: “{date}_{title}”, with “_Episoden” when cut by episodes, and with a
 * number after the title if several sessions share both (`getStem`). Is also the name of the session's folder and the
 * document name in MAXQDA (see `getDocumentVariables`). Up to v0.5 it began with “Feldtag_”; folders from then stay as
 * they are, and the next export goes into a new one.
 */
export function getBaseName(
  store: ProjectStore,
  {
    timelineInput,
    plan,
  }: {
    timelineInput: Pick<SessionTranscript["timelineInput"], "session">;
    plan: Pick<SessionTranscript["plan"], "montageMode">;
  },
): string {
  const base = getStem(store, timelineInput.session.id, timelineInput.session.date);
  return plan.montageMode === "episodes" ? `${base}_Episoden` : base;
}

/**
 * Name of the project file copy in the session's export folder: the project name with extension `.feldspur`. It
 * contains paths of one's own computer; when opened, “Originale suchen” (find originals) finds the copies under
 * `Originale/` by their checksum.
 */
export function getProjectFileName(store: ProjectStore): string {
  return `${toSafeName(store.getMeta("project_name") || "Projekt")}.feldspur`;
}

/**
 * The files the last export left in the folder that this one does not write.
 *
 * @param ownFileNames The files in the folder that Feldspur wrote (`getOwnFileNames`).
 */
export function getLeftoverFileNames(exportNames: ExportNames, ownFileNames: readonly string[]): string[] {
  const plannedFileNames = new Set([...exportNames.fileNamesByExportFileKind.values()].flat());
  return ownFileNames.filter((fileName) => !plannedFileNames.has(fileName));
}

/** Whether a copy of the last export still counts, as far as can be told without reading it (see `copyOriginals`). */
export function isCopyInFolder(
  { source, path }: { source: Pick<Source, "sizeBytes">; path: string },
  outFolder: string,
  lastExportState: ExportFolderState | undefined,
): boolean {
  return (
    lastExportState !== undefined &&
    lastExportState.files.includes(path) &&
    getFileSizeBytes(getOutPath(outFolder, path)) === source.sizeBytes
  );
}

/** Size of a file in bytes; null if it is not there. */
export function getFileSizeBytes(path: string): number | null {
  try {
    const stats = statSync(path);
    return stats.isFile() ? stats.size : null;
  } catch {
    return null;
  }
}

/** The beginning of a cleaned text that is short enough for a file name. */
function shortenName(cleanName: string) {
  return getNameStart(cleanName, MAX_NAME_LENGTH, MAX_NAME_BYTES);
}

/**
 * The stem of a session's file names: “{date}_{title}”, and with “-2”, “-3” … if an earlier session of the project has
 * the same date and title. MAXQDA assigns the document variables by the document name, which is the file name; two
 * documents of the same name would get each other's.
 *
 * A session keeps the stem it was exported with (the record of its last export remembers it). Otherwise the plain stem
 * goes to the session created first, and no session gets one that is another's plain stem (“Wochenmarkt 2”).
 */
function getStem(store: ProjectStore, sessionId: Id, date: string): string {
  const sessions = store.listSessions().filter((session) => session.date === date);
  const stemBySessionId = new Map<Id, string>();
  const takenStemKeys = new Set<string>();
  const takeStem = (session: FieldSession, stem: string | null) => {
    if (stem === null || stemBySessionId.has(session.id) || takenStemKeys.has(toNameKey(stem))) return;
    stemBySessionId.set(session.id, stem);
    takenStemKeys.add(toNameKey(stem));
  };
  for (const session of sessions) takeStem(session, findRememberedStem(store, session));
  for (const session of sessions) takeStem(session, getPlainStem(session));
  for (const session of sessions)
    for (let number = 2; !stemBySessionId.has(session.id); number++)
      takeStem(session, `${getPlainStem(session)}-${number}`);
  return stemBySessionId.get(sessionId)!;
}

/** “{date}_{title}”: what the names of a session's export begin with, as long as no other session shares both. */
function getPlainStem({ date, title }: Pick<FieldSession, "date" | "title">) {
  return `${date}_${formatTitleForFileName(title)}`;
}

/** Folders and files whose names differ only in case are the same to macOS and Windows. */
function toNameKey(name: string) {
  return name.normalize("NFC").toLowerCase();
}

/** The stem a session's last export used, as its folder says; null without one, or if date or title changed since. */
function findRememberedStem(store: ProjectStore, session: FieldSession): string | null {
  const lastExportFolder = store.getExportRecord(session.id)?.folder;
  if (!lastExportFolder) return null;
  const plainStem = getPlainStem(session);
  const folderNameKey = toNameKey(basename(lastExportFolder));
  if (!folderNameKey.startsWith(toNameKey(plainStem))) return null;
  const rest = FOLDER_NAME_REST.exec(folderNameKey.slice(toNameKey(plainStem).length));
  return rest ? `${plainStem}${rest.groups?.sessionSuffix ?? ""}` : null;
}
