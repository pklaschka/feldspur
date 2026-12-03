/**
 * Backups of a project file: create, list, thin out, check and restore as a copy.
 *
 * A backup is a complete, self-contained project file (via `VACUUM INTO`, so including everything still in the WAL). It
 * lies in a folder next to the project, “<Projekt>-Sicherungen”, and carries time and reason in its name, e.g.
 * `Feldforschung_2026-11-18_16-47-05_automatisch.feldspur`. The time is local time, so the files can be matched in the
 * file manager without converting.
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
import { bug } from "../errors.ts";

/** Schema version this version writes (stored in the file as `PRAGMA user_version`). */
export const SCHEMA_VERSION = MIGRATIONS.length;
/** Identifier of a Feldspur project file (`project_meta`, key `format`). */
export const FILE_FORMAT = "feldspur-project";

/** Reason for a backup; part of the file name. */
export type BackupKind = "automatisch" | "vor-Aktualisierung" | "manuell";

/** This many backups per reason are kept; Feldspur deletes older ones. Never those created by hand. */
export const BACKUP_KEEP: Record<BackupKind, number | null> = {
  automatisch: 10,
  "vor-Aktualisierung": 5,
  manuell: null,
};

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

const projectBase = (projectPath: string) => basename(projectPath).replace(/\.feldspur$/i, "");

/** Folder for a project's backups: next to the project file. */
export function backupDir(projectPath: string): string {
  return join(dirname(projectPath), `${projectBase(projectPath)}-Sicherungen`);
}

const pad = (n: number, w = 2) => String(n).padStart(w, "0");

/** Timestamp for file names, local time: 2026-11-18_16-47-05. */
export function fileStamp(d: Temporal.PlainDateTime): string {
  return `${d.toPlainDate().toString()}_${pad(d.hour)}-${pad(d.minute)}-${pad(d.second)}`;
}

/** Point in time (ms since 1970, e.g. a file's `mtimeMs`) as the computer's local time, for `fileStamp`. */
export function systemLocal(epochMs: number): Temporal.PlainDateTime {
  return Temporal.Instant.fromEpochMilliseconds(Math.round(epochMs))
    .toZonedDateTimeISO(Temporal.Now.timeZoneId())
    .toPlainDateTime();
}

/** File name of a backup: `<project>_<time>_<reason>.feldspur`. */
export function backupFileName(
  projectPath: string,
  kind: BackupKind,
  at: Temporal.PlainDateTime = Temporal.Now.plainDateTimeISO(),
): string {
  return `${projectBase(projectPath)}_${fileStamp(at)}_${kind}.feldspur`;
}

// Part of the name after the project name; the optional number after the time distinguishes backups from the same
// second.
const NAME =
  /^_(\d{4})-(\d\d)-(\d\d)_(\d\d)-(\d\d)-(\d\d)(?:-(\d+))?_(automatisch|vor-Aktualisierung|manuell)\.feldspur$/;

/** Backups in the project's folder, newest first. Foreign files in the folder are skipped. */
export function listBackups(projectPath: string): BackupInfo[] {
  const dir = backupDir(projectPath);
  const prefix = `${projectBase(projectPath)}_`;
  let names: string[];
  try {
    names = readdirSync(dir);
  } catch {
    return [];
  }
  const out: (BackupInfo & { seq: number })[] = [];
  for (const fileName of names) {
    if (!fileName.startsWith(prefix)) continue;
    const m = NAME.exec(fileName.slice(prefix.length - 1));
    if (!m) continue;
    const [, y, mo, d, h, mi, s, seq, kind] = m;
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
      at = new Temporal.PlainDateTime(Number(y), Number(mo), Number(d), Number(h), Number(mi), Number(s))
        .toZonedDateTime(Temporal.Now.timeZoneId())
        .toInstant();
    } catch {
      // A name with a date that does not exist (30 February, hour 24): not a backup by Feldspur.
      continue;
    }
    const createdAt = at.toString({ fractionalSecondDigits: 3 });
    out.push({ path, fileName, kind: kind as BackupKind, createdAt, size, seq: Number(seq ?? 1) });
  }
  return out.sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.seq - a.seq).map(({ seq: _seq, ...b }) => b);
}

/** Delete older backups of one reason so that at most `keep` remain. Returns the deleted paths. */
export function rotateBackups(projectPath: string, kind: BackupKind, keep = BACKUP_KEEP[kind]): string[] {
  if (keep === null) return [];
  const old = listBackups(projectPath)
    .filter((b) => b.kind === kind)
    .slice(keep);
  const removed: string[] = [];
  for (const b of old) {
    try {
      unlinkSync(b.path);
      removed.push(b.path);
    } catch {
      // If an old backup cannot be deleted, it simply stays.
    }
  }
  return removed;
}

/** Free file name in the backup folder (two backups in the same second get -2, -3 …). */
export function nextBackupPath(
  projectPath: string,
  kind: BackupKind,
  at: Temporal.PlainDateTime = Temporal.Now.plainDateTimeISO(),
): string {
  const dir = backupDir(projectPath);
  const name = backupFileName(projectPath, kind, at);
  let path = join(dir, name);
  for (let i = 2; existsSync(path); i++) path = join(dir, name.replace(`_${kind}.`, `-${i}_${kind}.`));
  return path;
}

/** Write the database through an open connection into a new file (consistent, with WAL content). */
export function vacuumInto(sqlite: Database.Database, dest: string): void {
  mkdirSync(dirname(dest), { recursive: true });
  // Write next to it first, then replace: if writing fails (full disk), an existing file stays intact. Companion files
  // of an earlier file with the same name must go, otherwise SQLite would take their old journal for part of the new
  // file.
  const part = `${dest}.teil`;
  rmSync(part, { force: true });
  try {
    sqlite.prepare("VACUUM INTO ?").run(part);
  } catch (e) {
    rmSync(part, { force: true });
    throw e;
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
  const fd = openSync(path, "r");
  try {
    const buf = Buffer.alloc(100);
    const n = readSync(fd, buf, 0, 100, 0);
    return buf.subarray(0, n);
  } finally {
    closeSync(fd);
  }
}

/**
 * Checks whether a file can be opened as a Feldspur project, without changing it: is it there, is it an SQLite file, is
 * it complete, does it pass SQLite's integrity check, and is it a Feldspur project from this or an older version? The
 * message is written for people (German, shown in the UI).
 */
export function checkProjectFile(path: string, opts: { nativeBinding?: string } = {}): ProjectFileCheck {
  let size: number;
  try {
    const st = statSync(path);
    if (!st.isFile()) return { ok: false, problem: "Das ist keine Datei." };
    size = st.size;
  } catch {
    return { ok: false, problem: "Die Datei wurde nicht gefunden." };
  }
  if (size === 0)
    return { ok: false, problem: "Die Datei ist leer (0 Byte). Vermutlich wurde sie nie fertig geschrieben." };
  let header: Buffer;
  try {
    header = readHeader(path);
  } catch (e) {
    return { ok: false, problem: `Die Datei lässt sich nicht lesen (${(e as Error).message}).` };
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
      ...(opts.nativeBinding ? { nativeBinding: opts.nativeBinding } : {}),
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
      (db.prepare("SELECT key, value FROM project_meta").all() as { key: string; value: string }[]).map((r) => [
        r.key,
        r.value,
      ]),
    );
    const format = meta.get("format");
    if (format !== undefined && format !== FILE_FORMAT)
      return { ok: false, problem: "Das ist eine SQLite-Datei, aber kein Feldspur-Projekt." };
    return { ok: true, name: meta.get("name") ?? null, schemaVersion: version };
  } catch (e) {
    const code = (e as { code?: string }).code ?? "";
    if (code === "SQLITE_NOTADB" || code === "SQLITE_CORRUPT")
      return { ok: false, problem: "Die Projektdatei ist beschädigt und lässt sich nicht lesen." };
    if (code === "SQLITE_BUSY" || code === "SQLITE_LOCKED")
      return { ok: false, problem: "Die Projektdatei ist gerade von einem anderen Programm gesperrt." };
    return { ok: false, problem: `Die Projektdatei lässt sich nicht öffnen (${(e as Error).message}).` };
  } finally {
    db?.close();
  }
}

/**
 * Copy a project file (e.g. a backup) as a new, self-contained file. Never onto itself; anything already at the target
 * is replaced (the save dialog asked before).
 */
export function copyProjectFile(src: string, dest: string, opts: { nativeBinding?: string } = {}): void {
  if (resolve(src) === resolve(dest)) throw bug("core/db", "Source and target of the copy are the same file");
  const db = new Database(src, {
    fileMustExist: true,
    ...(opts.nativeBinding ? { nativeBinding: opts.nativeBinding } : {}),
  });
  try {
    vacuumInto(db, dest);
  } finally {
    db.close();
  }
}
