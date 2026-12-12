/**
 * Project file backups (`packages/core/src/db/backup.ts`): file names and folders, creating and thinning out, the
 * backup before upgrading an older file, checking a file before opening and “Als Kopie öffnen” (open as copy). Works
 * with real files in a temporary folder.
 */
import {
  closeSync,
  mkdirSync,
  mkdtempSync,
  openSync,
  readdirSync,
  rmSync,
  statSync,
  truncateSync,
  utimesSync,
  writeFileSync,
  writeSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import Database from "better-sqlite3";
import { afterEach, beforeEach, describe, expect, it } from "vite-plus/test";
import {
  getBackupDir,
  getBackupFileName,
  checkProjectFile,
  copyProjectFile,
  listBackups,
  getNextBackupPath,
  ProjectStore,
  rotateBackups,
  SCHEMA_VERSION,
} from "../src/index.ts";
import { MIGRATIONS } from "../src/db/migrations.ts";

let dir: string;
let project: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "feldspur-backup-"));
  project = join(dir, "Feldforschung.feldspur");
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

function seeded(): ProjectStore {
  const s = ProjectStore.create(project, { name: "Feldforschung" });
  s.addSession({ title: "Testmarkt", date: "2026-09-14", place: "", extra: {} });
  return s;
}

describe("file names and folders", () => {
  it("puts backups next to the project, with local time and reason in the name", () => {
    expect(getBackupDir(project)).toBe(join(dir, "Feldforschung-Sicherungen"));
    const at = new Temporal.PlainDateTime(2026, 11, 18, 16, 47, 5);
    expect(getBackupFileName(project, "automatic", at)).toBe("Feldforschung_2026-11-18_16-47-05_automatisch.feldspur");
  });

  it("assigns a free name within the same second and lists the newest first", () => {
    const s = seeded();
    const at = new Temporal.PlainDateTime(2026, 11, 18, 16, 47, 5);
    // When: two backups are created in the same second, the second gets a different name
    const a = getNextBackupPath(project, "manual", at);
    s.backupTo(a);
    const b = getNextBackupPath(project, "manual", at);
    expect(b).not.toBe(a);
    s.backupTo(b);
    s.close();
    // Then: the list names the newest first, with reason and local time
    const list = listBackups(project);
    expect(list.map((x) => x.path)).toEqual([b, a]);
    expect(list[0]!.kind).toBe("manual");
    expect(new Date(list[0]!.createdAt).getHours()).toBe(16);
  });

  it("skips foreign files and backups of other projects in the folder", () => {
    // Given: the backup folder holds a backup, a note and a backup of another project
    const s = seeded();
    s.backupTo(join(getBackupDir(project), getBackupFileName(project, "automatic")));
    s.close();
    writeFileSync(join(getBackupDir(project), "notiz.txt"), "x");
    writeFileSync(join(getBackupDir(project), "Feldforschung_alt_2026-01-01_10-00-00_automatisch.feldspur"), "x");
    // Then: only the own backup counts
    expect(listBackups(project)).toHaveLength(1);
  });

  it("recognizes German and English names, also in an English folder", () => {
    // Given: an English backup folder with English and German names, next to it the German one
    const s = seeded();
    const en = join(dir, "Feldforschung-Backups");
    s.backupTo(join(en, "Feldforschung_2026-11-18_10-00-00_automatic.feldspur"));
    s.backupTo(join(en, "Feldforschung_2026-11-18_10-01-00_before-update.feldspur"));
    s.backupTo(join(en, "Feldforschung_2026-11-18_10-02-00_manuell.feldspur"));
    s.backupTo(join(getBackupDir(project), "Feldforschung_2026-11-18_10-03-00_manual.feldspur"));
    s.close();
    // Then: all four are listed with their reason, newest first
    expect(listBackups(project).map((b) => b.kind)).toEqual(["manual", "manual", "before-update", "automatic"]);
  });

  it("keeps using an existing English folder", () => {
    // Given: only the English folder exists
    mkdirSync(join(dir, "Feldforschung-Backups"));
    // Then: new backups go there, still with German names for now (#301)
    expect(getBackupDir(project)).toBe(join(dir, "Feldforschung-Backups"));
    const at = new Temporal.PlainDateTime(2026, 11, 18, 16, 47, 5);
    expect(getNextBackupPath(project, "manual", at)).toBe(
      join(dir, "Feldforschung-Backups", "Feldforschung_2026-11-18_16-47-05_manuell.feldspur"),
    );
  });

  it.each`
    name                                                        | reason
    ${"Feldforschung_2026-02-30_10-00-00_manuell.feldspur"}     | ${"30 February"}
    ${"Feldforschung_2026-13-01_10-00-00_manuell.feldspur"}     | ${"month 13"}
    ${"Feldforschung_2026-11-18_24-00-00_automatisch.feldspur"} | ${"hour 24"}
    ${"Feldforschung_2026-11-18_10-61-00_automatisch.feldspur"} | ${"minute 61"}
  `("skips a file with an impossible point in time in its name ($reason) instead of failing", ({ name }) => {
    // Given: next to a real backup lies a file renamed by hand
    const s = seeded();
    s.backupTo(join(getBackupDir(project), getBackupFileName(project, "automatic")));
    s.close();
    writeFileSync(join(getBackupDir(project), name), "x");
    // Then: the list stays readable and counts only the real backup
    expect(listBackups(project)).toHaveLength(1);
  });
});

describe("Creating a backup", () => {
  it("writes a complete, self-contained copy, also with unsaved WAL content", () => {
    const s = seeded();
    // When: a backup is made and afterwards another session is created
    const dest = getNextBackupPath(project, "manual");
    s.backupTo(dest);
    s.addSession({ title: "Nach der Sicherung", date: "2026-09-15", place: "", extra: {} });
    s.close();
    // Then: the backup contains the state from before, readable on its own
    const copy = ProjectStore.open(dest);
    expect(copy.listSessions().map((x) => x.title)).toEqual(["Testmarkt"]);
    expect(copy.getMeta("name")).toBe("Feldforschung");
    copy.close();
  });

  it("never overwrites the project file itself", () => {
    const s = seeded();
    expect(() => s.backupTo(project)).toThrow("core/db.backupWouldReplaceProject");
    s.close();
  });

  it("thins out automatic backups, never manual ones", () => {
    // Given: four automatic backups and one by hand
    const s = seeded();
    for (let i = 0; i < 4; i++)
      s.backupTo(getNextBackupPath(project, "automatic", new Temporal.PlainDateTime(2026, 11, 18, 10, i)));
    s.backupTo(getNextBackupPath(project, "manual", new Temporal.PlainDateTime(2026, 11, 17)));
    s.close();
    // When: thinned out to two automatic ones
    const removed = rotateBackups(project, "automatic", 2);
    // Then: the two newest automatic ones and the one by hand remain; manual ones are never thinned out
    expect(removed).toHaveLength(2);
    const left = listBackups(project);
    expect(left.filter((b) => b.kind === "automatic").map((b) => new Date(b.createdAt).getMinutes())).toEqual([3, 2]);
    expect(left.filter((b) => b.kind === "manual")).toHaveLength(1);
    expect(rotateBackups(project, "manual")).toEqual([]);
  });
});

function nextBackupPathFor(kind: "automatic") {
  return getNextBackupPath(project, kind);
}

describe("backup before upgrading", () => {
  /** Project file in the state of an older version: only the first migrations. */
  function oldProject(version: number) {
    const db = new Database(project);
    for (let v = 0; v < version; v++) db.exec(MIGRATIONS[v]!);
    db.pragma(`user_version = ${version}`);
    db.prepare("INSERT INTO project_meta (key, value) VALUES ('name', 'Alt')").run();
    db.close();
  }

  it("backs up an older project file before it is migrated", () => {
    // Given: a project file that lacks the last migration
    oldProject(SCHEMA_VERSION - 1);
    // When: Feldspur opens it
    const s = ProjectStore.open(project, { backupBeforeMigration: true });
    s.close();
    // Then: a backup “vor-Aktualisierung” (before upgrade) in the old state lies next to it
    const list = listBackups(project);
    expect(list).toHaveLength(1);
    expect(list[0]!.kind).toBe("before-update");
    const db = new Database(list[0]!.path, { readonly: true });
    expect(db.pragma("user_version", { simple: true })).toBe(SCHEMA_VERSION - 1);
    db.close();
  });

  it("does not back up if there is nothing to migrate", () => {
    // Given: an up-to-date project
    seeded().close();
    ProjectStore.open(project, { backupBeforeMigration: true }).close();
    // Then: no backup is created on opening
    expect(listBackups(project)).toEqual([]);
  });

  it("does not migrate if the backup fails", () => {
    // Given: an older project file
    oldProject(SCHEMA_VERSION - 1);
    // A file lies where the backup folder should go: creating it fails.
    writeFileSync(getBackupDir(project), "not a folder");
    // Then: the project cannot be opened, and the file stays in its old state
    expect(() => ProjectStore.open(project, { backupBeforeMigration: true })).toThrow("core/db.migrationBackupFailed");
    const db = new Database(project, { readonly: true });
    expect(db.pragma("user_version", { simple: true })).toBe(SCHEMA_VERSION - 1);
    db.close();
  });
});

describe("checking a project file", () => {
  it("accepts a healthy project", () => {
    seeded().close();
    expect(checkProjectFile(project)).toEqual({ ok: true, name: "Feldforschung", schemaVersion: SCHEMA_VERSION });
  });

  it("reports missing, empty and foreign files understandably", () => {
    // When: the file is missing
    expect(checkProjectFile(project)).toMatchObject({ ok: false, problem: expect.stringMatching(/nicht gefunden/) });
    // When: the file is empty
    writeFileSync(project, "");
    expect(checkProjectFile(project)).toMatchObject({ ok: false, problem: expect.stringMatching(/leer/) });
    // When: the file contains text
    writeFileSync(project, "This is a text, not a project. ".repeat(10));
    expect(checkProjectFile(project)).toMatchObject({ ok: false, problem: expect.stringMatching(/kein SQLite/) });
    // When: the file is a foreign SQLite database
    rmSync(project);
    const other = new Database(project);
    other.exec("CREATE TABLE t (x)");
    other.close();
    expect(checkProjectFile(project)).toMatchObject({
      ok: false,
      problem: expect.stringMatching(/kein Feldspur-Projekt/),
    });
  });

  it("detects a truncated file", () => {
    // Given: a backup truncated to half its length
    const s = seeded();
    const dest = nextBackupPathFor("automatic");
    s.backupTo(dest);
    s.close();
    truncateSync(dest, Math.floor(statSync(dest).size / 2));
    // Then: it counts as incomplete
    expect(checkProjectFile(dest)).toMatchObject({ ok: false, problem: expect.stringMatching(/unvollständig/) });
  });

  it("detects damaged pages", () => {
    // Given: a backup
    const s = seeded();
    const dest = nextBackupPathFor("automatic");
    s.backupTo(dest);
    s.close();
    // Write nonsense into the middle of the file, header and length stay intact.
    const db = new Database(dest);
    const pageSize = db.pragma("page_size", { simple: true }) as number;
    db.close();
    const fd = openSync(dest, "r+");
    writeSync(fd, Buffer.alloc(pageSize, 0xab), 0, pageSize, pageSize * 2);
    closeSync(fd);
    // Then: it counts as damaged
    expect(checkProjectFile(dest)).toMatchObject({ ok: false, problem: expect.stringMatching(/beschädigt/) });
  });

  it("does not change the checked file", () => {
    // Given: a project with modification time 1.1.2026
    seeded().close();
    const past = new Date(2026, 0, 1);
    utimesSync(project, past, past);
    // When: it is checked
    checkProjectFile(project);
    // Then: the modification time stays
    expect(statSync(project).mtime.getTime()).toBe(past.getTime());
  });
});

describe("open as copy", () => {
  it("copies a backup into a new file, the original stays", () => {
    // Given: an automatic backup
    const s = seeded();
    const backup = nextBackupPathFor("automatic");
    s.backupTo(backup);
    s.close();
    // When: it is opened as a copy
    const copy = join(dir, "Wiederhergestellt.feldspur");
    copyProjectFile(backup, copy);
    // Then: the copy is a healthy project, cannot be copied onto itself, and the backup stays
    expect(checkProjectFile(copy).ok).toBe(true);
    expect(() => copyProjectFile(copy, copy)).toThrow(/same file/);
    expect(readdirSync(dir).sort()).toEqual([
      "Feldforschung-Sicherungen",
      "Feldforschung.feldspur",
      "Wiederhergestellt.feldspur",
    ]);
  });

  it("replaces a damaged file including its old journal with a healthy copy", () => {
    // Given: a backup and next to it a damaged project file with a leftover journal
    const s = seeded();
    const backup = nextBackupPathFor("automatic");
    s.backupTo(backup);
    s.close();
    const broken = join(dir, "Kaputt.feldspur");
    writeFileSync(broken, "kaputt");
    writeFileSync(`${broken}-wal`, "altes Journal");
    writeFileSync(`${broken}-shm`, "alter Index");
    // When: the backup is saved under the name of the damaged file
    copyProjectFile(backup, broken);
    // Then: it is healthy, and neither journal nor half file remain
    expect(checkProjectFile(broken).ok).toBe(true);
    expect(readdirSync(dir).filter((f) => f.startsWith("Kaputt"))).toEqual(["Kaputt.feldspur"]);
  });
});
