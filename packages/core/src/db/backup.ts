/**
 * Backups of a project file: create, list, thin out, check and restore as a copy.
 *
 * A backup is a complete, self-contained project file (via `VACUUM INTO`, so including everything still in the WAL). It
 * lies in a folder next to the project, “<Projekt>-Sicherungen”, and carries time and reason in its name, e.g.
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
 * process: automatically in `apps/desktop/src/main/backup.ts`, by hand and when restoring in
 * `apps/desktop/src/main/ipc/project.ts`, before upgrading an older file in `ProjectStore.open`
 * (`packages/core/src/db/store.ts`). `checkProjectFile` runs before an existing file is opened
 * (`apps/desktop/src/main/state.ts`).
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

/** Schema version this version writes (stored in the file as `PRAGMA user_version`). */
export const SCHEMA_VERSION = MIGRATIONS.length;
/** Identifier of a Feldspur project file (`project_meta`, key `format`). */
export const FILE_FORMAT = "feldspur-project";

/** Reason for a backup; part of the file name (`KIND_NAMES`). */
export type BackupKind = "automatic" | "before-update" | "manual";

/** Languages in which backups are named. */
type BackupLanguage = "de" | "en";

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

/** A found backup, as the UI lists it (`apps/desktop/src/renderer/Backups.tsx`). */
export interface BackupInfo {
  path: string;
  fileName: string;
  kind: BackupKind;
  /** ISO time, read from the file name (local time). */
  createdAt: string;
  /** Size in bytes. */
  size: number;
}

const getProjectBaseName = (projectPath: string) => basename(projectPath).replace(/\.feldspur$/i, "");

/** Possible backup folders of a project, the one in `NAME_LANGUAGE` first. */
function getBackupDirs(projectPath: string): string[] {
  const order: BackupLanguage[] = [NAME_LANGUAGE, NAME_LANGUAGE === "de" ? "en" : "de"];
  return order.map((l) => join(dirname(projectPath), `${getProjectBaseName(projectPath)}-${FOLDER_NAMES[l]}`));
}

/**
 * Folder for a project's backups: next to the project file. An existing folder is kept in its language; otherwise it
 * is named in `NAME_LANGUAGE`.
 */
export function getBackupDir(projectPath: string): string {
  const dirs = getBackupDirs(projectPath);
  return dirs.find((d) => existsSync(d)) ?? dirs[0]!;
}

const pad = (value: number, w = 2) => String(value).padStart(w, "0");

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

// Part of the name after the project name; the optional number after the time distinguishes backups from the same
// second.
const NAME = /^_(\d{4})-(\d\d)-(\d\d)_(\d\d)-(\d\d)-(\d\d)(?:-(\d+))?_([A-Za-z-]+)\.feldspur$/;

/** Files in a folder as `[folder, name]`; none if it does not exist. */
function getFilesIn(dir: string): [string, string][] {
  try {
    return readdirSync(dir).map((name) => [dir, name]);
  } catch {
    return [];
  }
}

/** Backups in the project's folders (both languages), newest first. Foreign files in the folders are skipped. */
export function getBackups(projectPath: string): BackupInfo[] {
  const prefix = `${getProjectBaseName(projectPath)}_`;
  const out: (BackupInfo & { seq: number })[] = [];
  for (const [dir, fileName] of getBackupDirs(projectPath).flatMap(getFilesIn)) {
    if (!fileName.startsWith(prefix)) continue;
    const match = NAME.exec(fileName.slice(prefix.length - 1));
    const kind = match && KIND_OF_NAME.get(match[8]!);
    if (!match || !kind) continue;
    const [, year, month, day, hour, minute, second, sequence] = match;
    const path = join(dir, fileName);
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
    .filter((b) => b.kind === kind)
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
  const dir = getBackupDir(projectPath);
  const name = getBackupFileName(projectPath, kind, at);
  let path = join(dir, name);
  const suffix = KIND_NAMES[NAME_LANGUAGE][kind];
  for (let i = 2; existsSync(path); i++) path = join(dir, name.replace(`_${suffix}.`, `-${i}_${suffix}.`));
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

/** Result of checking a project file before Feldspur opens it. */
export type ProjectFileCheck =
  | { ok: true; name: string | null; schemaVersion: number }
  | { ok: false; problem: string };

const SQLITE_HEADER = "SQLite format 3\0";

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

/**
 * Checks whether a file can be opened as a Feldspur project, without changing it: is it there, is it an SQLite file, is
 * it complete, does it pass SQLite's integrity check, and is it a Feldspur project from this or an older version? The
 * message is written for people (German, shown in the UI).
 */
export function checkProjectFile(path: string, options: { nativeBinding?: string } = {}): ProjectFileCheck {
  let size: number;
  try {
    const stats = statSync(path);
    if (!stats.isFile()) return { ok: false, problem: "Das ist keine Datei." };
    size = stats.size;
  } catch {
    return { ok: false, problem: "Die Datei wurde nicht gefunden." };
  }
  if (size === 0)
    return { ok: false, problem: "Die Datei ist leer (0 Byte). Vermutlich wurde sie nie fertig geschrieben." };
  let header: Buffer;
  try {
    header = readHeader(path);
  } catch (error) {
    return { ok: false, problem: `Die Datei lässt sich nicht lesen (${(error as Error).message}).` };
  }
  if (header.length < 100 || header.subarray(0, 16).toString("latin1") !== SQLITE_HEADER)
    return {
      ok: false,
      problem: "Das ist keine Feldspur-Projektdatei (kein SQLite-Format) oder ihr Anfang ist beschädigt.",
    };
  // Page size and page count from the header: if the file is shorter, it was truncated (e.g. a cancelled copy).
  const rawPage = header.readUInt16BE(16);
  const pageSize = rawPage === 1 ? 65536 : rawPage;
  const pages = header.readUInt32BE(28);
  const sizeValid = pages > 0 && header.readUInt32BE(24) === header.readUInt32BE(92);
  if (sizeValid && size < pages * pageSize)
    return {
      ok: false,
      problem: `Die Datei ist unvollständig: ${size.toLocaleString("de-DE")} statt ${(pages * pageSize).toLocaleString("de-DE")} Byte. Vermutlich wurde eine Kopie oder Übertragung abgebrochen.`,
    };

  let db: Database.Database | null = null;
  try {
    db = new Database(path, {
      fileMustExist: true,
      ...(options.nativeBinding ? { nativeBinding: options.nativeBinding } : {}),
    });
    const rows = db.pragma("quick_check(5)") as { quick_check: string }[];
    const issues = rows.map((r) => r.quick_check).filter((m) => m !== "ok");
    if (issues.length)
      return {
        ok: false,
        problem: `Die Projektdatei ist beschädigt (SQLite meldet: ${issues.slice(0, 3).join("; ")}).`,
      };
    const version = db.pragma("user_version", { simple: true }) as number;
    if (version > SCHEMA_VERSION)
      return {
        ok: false,
        problem: `Die Projektdatei stammt aus einer neueren Feldspur-Version (Schema ${version}, unterstützt bis ${SCHEMA_VERSION}).`,
      };
    const hasMeta = db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='project_meta'").get();
    if (!hasMeta) return { ok: false, problem: "Das ist eine SQLite-Datei, aber kein Feldspur-Projekt." };
    const meta = new Map(
      (db.prepare("SELECT key, value FROM project_meta").all() as { key: string; value: string }[]).map((row) => [
        row.key,
        row.value,
      ]),
    );
    const format = meta.get("format");
    if (format !== undefined && format !== FILE_FORMAT)
      return { ok: false, problem: "Das ist eine SQLite-Datei, aber kein Feldspur-Projekt." };
    return { ok: true, name: meta.get("name") ?? null, schemaVersion: version };
  } catch (error) {
    const code = (error as { code?: string }).code ?? "";
    if (code === "SQLITE_NOTADB" || code === "SQLITE_CORRUPT")
      return { ok: false, problem: "Die Projektdatei ist beschädigt und lässt sich nicht lesen." };
    if (code === "SQLITE_BUSY" || code === "SQLITE_LOCKED")
      return { ok: false, problem: "Die Projektdatei ist gerade von einem anderen Programm gesperrt." };
    return { ok: false, problem: `Die Projektdatei lässt sich nicht öffnen (${(error as Error).message}).` };
  } finally {
    db?.close();
  }
}

/**
 * Copy a project file (e.g. a backup) as a new, self-contained file. Never onto itself; anything already at the target
 * is replaced (the save dialog asked before).
 */
export function copyProjectFile(source: string, dest: string, options: { nativeBinding?: string } = {}): void {
  if (resolve(source) === resolve(dest))
    throw createBugError("core/db", "Source and target of the copy are the same file");
  const db = new Database(source, {
    fileMustExist: true,
    ...(options.nativeBinding ? { nativeBinding: options.nativeBinding } : {}),
  });
  try {
    vacuumInto(db, dest);
  } finally {
    db.close();
  }
}
