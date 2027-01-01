/**
 * Backups of a project file: create, list, thin out, check and restore as a copy.
 *
 * A backup is a complete, self-contained project file (via `VACUUM INTO`, so including everything still in the WAL). It
 * is stored in a folder next to the project, “<Projekt>-Sicherungen”, and carries time and reason in its name, e.g.
 * `Feldforschung_2026-11-18_16-47-05_automatisch.feldspur`. The time is local time, so the files can be matched in the
 * file manager without converting.
 *
 * Folder and reason are recognized in German (“-Sicherungen”, “automatisch”) and English (“-Backups”, “automatic”), so
 * backups stay listed and thinned out whichever language named them; an existing folder is used in its language. New
 * names are German for now (`NAME_LANGUAGE`); following the project language is issue #301.
 *
 * Restoring never goes over the original, always into a new file (“Als Kopie öffnen”, open as copy).
 *
 * Only the building blocks live here (names, folders, copying, checking). When to back up is decided by the main
 * process: automatically in `apps/desktop/src/main/project/backup.ts`, by hand and when restoring in
 * `apps/desktop/src/main/ipc/backups.ts`, before upgrading an older file in `ProjectStore.open`
 * (`packages/core/src/db/store.ts`). `checkProjectFile` runs before an existing file is opened
 * (`apps/desktop/src/main/project-lifecycle/project-lifecycle.ts`).
 */
import {
  existsSync,
  mkdirSync,
  openSync,
  readdirSync,
  readSync,
  closeSync,
  renameSync,
  rmSync,
  statSync,
  unlinkSync,
} from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import Database from "better-sqlite3";
import { MIGRATIONS } from "./migrations.ts";
import { createBugError } from "../errors.ts";
import { findSaveFailureReason } from "./save-failure.ts";

/** Reason for a backup; part of the file name (`KIND_NAMES`). */
export type BackupKind = "automatic" | "before-update" | "manual";

/** A found backup, as the UI lists it (`apps/desktop/src/renderer/project/backups/Backups.tsx`). */
export interface BackupInfo {
  path: string;
  fileName: string;
  kind: BackupKind;
  /** ISO time, read from the file name (local time). */
  createdAt: string;
  /** Size in bytes. */
  size: number;
}

/**
 * What a failed check found, as values the UI can word: the kind of problem (`PROJECT_FILE_PROBLEMS`) and, for a
 * truncated file, how long it is and how long its header says it should be. The error that reports a failed check
 * carries exactly these as its values.
 */
export type ProjectFileProblemValues =
  | { problem: Exclude<ProjectFileProblem, "truncated"> }
  | { problem: "truncated"; sizeBytes: number; expectedSizeBytes: number };

/**
 * Result of checking a project file before Feldspur opens it. A failed check carries what it found as values
 * (`ProjectFileProblemValues`) and, for whoever gets the error reported, the message behind it (`detail`: SQLite's or
 * the operating system's message, the schema version found; English or empty, never shown as a sentence).
 */
export type ProjectFileCheck =
  | { ok: true; name: string | null; schemaVersion: number }
  | { ok: false; problemValues: ProjectFileProblemValues; detail: string };

/** Languages in which backups are named. */
type BackupLanguage = "de" | "en";

/** Schema version this version writes (stored in the file as `PRAGMA user_version`). */
export const SCHEMA_VERSION = MIGRATIONS.length;
/** Identifier of a Feldspur project file (`project_meta`, key `format`). */
export const FILE_FORMAT = "feldspur-project";

/** This many backups per reason are kept; Feldspur deletes older ones. Never those created by hand. */
export const BACKUP_KEEP: Record<BackupKind, number | null> = {
  automatic: 10,
  "before-update": 5,
  manual: null,
};

/** Reason as it appears in the file name, per language. */
const KIND_NAMES: Record<BackupLanguage, Record<BackupKind, string>> = {
  de: { automatic: "automatisch", "before-update": "vor-Aktualisierung", manual: "manuell" },
  en: { automatic: "automatic", "before-update": "before-update", manual: "manual" },
};

/** Suffix of the backup folder after the project name, per language. */
const FOLDER_NAMES: Record<BackupLanguage, string> = { de: "Sicherungen", en: "Backups" };

/** Name in a file name → reason, for all languages. */
const KIND_OF_NAME = new Map<string, BackupKind>(
  Object.values(KIND_NAMES).flatMap((names) =>
    Object.entries(names).map(([kind, name]) => [name, kind as BackupKind] as const),
  ),
);

/** Language of new backup folders and file names; following the project language is issue #301. */
const NAME_LANGUAGE: BackupLanguage = "de";

// Part of the name after the project name; the optional number after the time distinguishes backups from the same
// second.
const BACKUP_NAME_SUFFIX_PATTERN = /^_(\d{4})-(\d\d)-(\d\d)_(\d\d)-(\d\d)-(\d\d)(?:-(\d+))?_([A-Za-z-]+)\.feldspur$/;

/**
 * Why a file cannot be opened as a project, one entry per kind. The UI words each one (`PROJECT_FILE_PROBLEM_TEXT` in
 * `apps/desktop/src/renderer/errors/texts/main.ts`); the values say what the check found.
 */
export const PROJECT_FILE_PROBLEMS = {
  /** A folder or something else that is not a file. */
  notAFile: "not a file",
  /** Nothing at the path. */
  notFound: "not found",
  /** 0 bytes: probably never written to the end. */
  empty: "empty",
  /** The operating system refuses to read it (rights, drive). */
  unreadable: "unreadable",
  /** No SQLite header: another kind of file, or its beginning is damaged. */
  notSqlite: "not SQLite",
  /** Shorter than its header says: a copy or transfer that stopped. */
  truncated: "truncated",
  /** SQLite finds damaged pages, or cannot read the file as a database. */
  damaged: "damaged",
  /** Written by a newer Feldspur, with a schema this version does not know. */
  newerVersion: "newer version",
  /** An SQLite file, but no Feldspur project. */
  notFeldspur: "not Feldspur",
  /** Locked by another program. */
  locked: "locked",
  /** The file or its folder may only be read, but opening writes (a file from an older version is updated). */
  readOnly: "read-only",
  /** SQLite refuses for another reason. */
  cannotOpen: "cannot open",
} as const satisfies Record<string, string>;

/** Why a file cannot be opened as a project: a key of `PROJECT_FILE_PROBLEMS`. */
export type ProjectFileProblem = keyof typeof PROJECT_FILE_PROBLEMS;

const SQLITE_HEADER = "SQLite format 3\0";

/**
 * Folder for a project's backups: next to the project file. An existing folder is kept in its language; otherwise it
 * is named in `NAME_LANGUAGE`.
 */
export function getBackupFolder(projectPath: string): string {
  const folders = getBackupFolders(projectPath);
  return folders.find((folder) => existsSync(folder)) ?? folders[0]!;
}

/** Timestamp for file names, from what the computer's clock shows: 2026-11-18_16-47-05. */
export function formatFileStamp(dateTime: Temporal.PlainDateTime): string {
  return `${dateTime.toPlainDate().toString()}_${pad(dateTime.hour)}-${pad(dateTime.minute)}-${pad(dateTime.second)}`;
}

/**
 * What the computer's clock showed at a moment (date and time in the computer's time zone), for file names
 * (`formatFileStamp`).
 *
 * @param epochMs The moment in ms since 1970-01-01 00:00 UTC, such as a file's `mtimeMs` or `Date.now()`.
 */
export function getComputerClockPlainDateTime(epochMs: number): Temporal.PlainDateTime {
  return Temporal.Instant.fromEpochMilliseconds(Math.round(epochMs))
    .toZonedDateTimeISO(Temporal.Now.timeZoneId())
    .toPlainDateTime();
}

/** File name of a backup: `<project>_<time>_<reason>.feldspur`. */
export function getBackupFileName(
  projectPath: string,
  kind: BackupKind,
  at: Temporal.PlainDateTime = Temporal.Now.plainDateTimeISO(),
): string {
  return `${getProjectBaseName(projectPath)}_${formatFileStamp(at)}_${KIND_NAMES[NAME_LANGUAGE][kind]}.feldspur`;
}

/** Backups in the project's folders (both languages), newest first. Foreign files in the folders are skipped. */
export function getBackups(projectPath: string): BackupInfo[] {
  const prefix = `${getProjectBaseName(projectPath)}_`;
  const out: (BackupInfo & { seq: number })[] = [];
  for (const [folder, fileName] of getBackupFolders(projectPath).flatMap(getFilesIn)) {
    if (!fileName.startsWith(prefix)) continue;
    const match = BACKUP_NAME_SUFFIX_PATTERN.exec(fileName.slice(prefix.length - 1));
    const kind = match && KIND_OF_NAME.get(match[8]!);
    if (!match || !kind) continue;
    const [, year, month, day, hour, minute, second, sequence] = match;
    const path = join(folder, fileName);
    let size = 0;
    try {
      size = statSync(path).size;
    } catch {
      continue;
    }
    // The name carries the computer's local time; `createdAt` is the same moment in UTC.
    let at: Temporal.Instant;
    try {
      at = new Temporal.PlainDateTime(
        Number(year),
        Number(month),
        Number(day),
        Number(hour),
        Number(minute),
        Number(second),
      )
        .toZonedDateTime(Temporal.Now.timeZoneId())
        .toInstant();
    } catch {
      // A name with a date that does not exist (30 February, hour 24): not a backup by Feldspur.
      continue;
    }
    const createdAt = at.toString({ fractionalSecondDigits: 3 });
    out.push({ path, fileName, kind, createdAt, size, seq: Number(sequence ?? 1) });
  }
  return out
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.seq - a.seq)
    .map(({ seq: _seq, ...backup }) => backup);
}

/** Delete older backups of one reason so that at most `keep` remain. Returns the deleted paths. */
export function rotateBackups(projectPath: string, kind: BackupKind, keep = BACKUP_KEEP[kind]): string[] {
  if (keep === null) return [];
  const old = getBackups(projectPath)
    .filter((backup) => backup.kind === kind)
    .slice(keep);
  const removed: string[] = [];
  for (const backup of old) {
    try {
      unlinkSync(backup.path);
      removed.push(backup.path);
    } catch {
      // If an old backup cannot be deleted, it simply stays.
    }
  }
  return removed;
}

/** Free file name in the backup folder (two backups in the same second get -2, -3 …). */
export function getNextBackupPath(
  projectPath: string,
  kind: BackupKind,
  at: Temporal.PlainDateTime = Temporal.Now.plainDateTimeISO(),
): string {
  const folder = getBackupFolder(projectPath);
  const name = getBackupFileName(projectPath, kind, at);
  let path = join(folder, name);
  const suffix = KIND_NAMES[NAME_LANGUAGE][kind];
  for (let copyNumber = 2; existsSync(path); copyNumber++)
    path = join(folder, name.replace(`_${suffix}.`, `-${copyNumber}_${suffix}.`));
  return path;
}

/** Write the database through an open connection into a new file (consistent, with WAL content). */
export function vacuumInto(sqlite: Database.Database, dest: string): void {
  mkdirSync(dirname(dest), { recursive: true });
  // Write next to it first, then replace: if writing fails (full disk), an existing file stays intact. Companion files
  // of an earlier file with the same name must go, otherwise SQLite would take their old journal for part of the new
  // file.
  const part = `${dest}.part`;
  rmSync(part, { force: true });
  try {
    sqlite.prepare("VACUUM INTO ?").run(part);
  } catch (error) {
    rmSync(part, { force: true });
    throw error;
  }
  for (const suffix of ["-wal", "-shm", "-journal"]) rmSync(dest + suffix, { force: true });
  renameSync(part, dest);
}

/**
 * Checks whether a file can be opened as a Feldspur project, without changing it: is it there, is it an SQLite file, is
 * it complete, does it pass SQLite's integrity check, and is it a Feldspur project from this or an older version? A
 * failed check says why as a value; the UI words it.
 */
export function checkProjectFile(path: string, options: { nativeBinding?: string } = {}): ProjectFileCheck {
  let sizeBytes: number;
  try {
    const stats = statSync(path);
    if (!stats.isFile()) return fail("notAFile");
    sizeBytes = stats.size;
  } catch {
    return fail("notFound");
  }
  if (sizeBytes === 0) return fail("empty");
  let header: Buffer;
  try {
    header = readHeader(path);
  } catch (error) {
    return fail("unreadable", (error as Error).message);
  }
  if (header.length < 100 || header.subarray(0, 16).toString("latin1") !== SQLITE_HEADER) return fail("notSqlite");
  // Page size and page count from the header: if the file is shorter, it was truncated (e.g. a cancelled copy).
  const rawPage = header.readUInt16BE(16);
  const pageSize = rawPage === 1 ? 65536 : rawPage;
  const pages = header.readUInt32BE(28);
  const sizeValid = pages > 0 && header.readUInt32BE(24) === header.readUInt32BE(92);
  const expectedSizeBytes = pages * pageSize;
  if (sizeValid && sizeBytes < expectedSizeBytes)
    return { ok: false, problemValues: { problem: "truncated", sizeBytes, expectedSizeBytes }, detail: "" };

  let db: Database.Database | null = null;
  try {
    db = new Database(path, {
      fileMustExist: true,
      ...(options.nativeBinding ? { nativeBinding: options.nativeBinding } : {}),
    });
    const rows = db.pragma("quick_check(5)") as { quick_check: string }[];
    const issues = rows.map((row) => row.quick_check).filter((issue) => issue !== "ok");
    if (issues.length) return fail("damaged", issues.slice(0, 3).join("; "));
    const version = db.pragma("user_version", { simple: true }) as number;
    if (version > SCHEMA_VERSION) return fail("newerVersion", `schema ${version}, supported up to ${SCHEMA_VERSION}`);
    const hasMeta = db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='project_meta'").get();
    if (!hasMeta) return fail("notFeldspur");
    const meta = new Map(
      (db.prepare("SELECT key, value FROM project_meta").all() as { key: string; value: string }[]).map((row) => [
        row.key,
        row.value,
      ]),
    );
    const format = meta.get("format");
    if (format !== undefined && format !== FILE_FORMAT) return fail("notFeldspur", `format ${format}`);
    // Files from before migration 36 have the project's name under the key `name`; checking does not migrate them.
    return { ok: true, name: meta.get("project_name") ?? meta.get("name") ?? null, schemaVersion: version };
  } catch (error) {
    const code = (error as { code?: string }).code ?? "";
    if (code === "SQLITE_NOTADB" || code === "SQLITE_CORRUPT") return fail("damaged", code);
    if (code === "SQLITE_BUSY" || code === "SQLITE_LOCKED") return fail("locked", code);
    if (findSaveFailureReason(error) === "readOnly") return fail("readOnly", code);
    return fail("cannotOpen", (error as Error).message);
  } finally {
    db?.close();
  }
}

/**
 * Copy a project file (e.g. a backup) as a new, self-contained file. Never onto itself.
 *
 * @param options.exclusive Only into a new file: the name is claimed before writing (`wx`), so a file that is already
 *   there, or appears there meanwhile, stays as it is, and Node's error `EEXIST` comes through. Without it, anything
 *   already at the target is replaced (as after the save dialog asked).
 */
export function copyProjectFile(
  source: string,
  dest: string,
  options: { nativeBinding?: string; exclusive?: boolean } = {},
): void {
  if (resolve(source) === resolve(dest))
    throw createBugError("core/db", "Source and target of the copy are the same file");
  const db = new Database(source, {
    fileMustExist: true,
    ...(options.nativeBinding ? { nativeBinding: options.nativeBinding } : {}),
  });
  try {
    if (options.exclusive) {
      mkdirSync(dirname(dest), { recursive: true });
      closeSync(openSync(dest, "wx"));
    }
    try {
      vacuumInto(db, dest);
    } catch (error) {
      // The empty file that claimed the name goes again; an existing file is only ever replaced as a whole.
      if (options.exclusive) rmSync(dest, { force: true });
      throw error;
    }
  } finally {
    db.close();
  }
}

/** Possible backup folders of a project, the one in `NAME_LANGUAGE` first. */
function getBackupFolders(projectPath: string): string[] {
  const order: BackupLanguage[] = [NAME_LANGUAGE, NAME_LANGUAGE === "de" ? "en" : "de"];
  return order.map((language) =>
    join(dirname(projectPath), `${getProjectBaseName(projectPath)}-${FOLDER_NAMES[language]}`),
  );
}

function getProjectBaseName(projectPath: string) {
  return basename(projectPath).replace(/\.feldspur$/i, "");
}

function pad(value: number, width = 2) {
  return String(value).padStart(width, "0");
}

/** Files in a folder as `[folder, name]`; none if it does not exist. */
function getFilesIn(folder: string): [string, string][] {
  try {
    return readdirSync(folder).map((name) => [folder, name]);
  } catch {
    return [];
  }
}

/** A failed check without values beyond its kind. */
function fail(problem: Exclude<ProjectFileProblem, "truncated">, detail = ""): ProjectFileCheck {
  return {
    ok: false,
    problemValues: { problem },
    detail,
  };
}

function readHeader(path: string): Buffer {
  const fileDescriptor = openSync(path, "r");
  try {
    const buffer = Buffer.alloc(100);
    const bytesRead = readSync(fileDescriptor, buffer, 0, 100, 0);
    return buffer.subarray(0, bytesRead);
  } finally {
    closeSync(fileDescriptor);
  }
}
