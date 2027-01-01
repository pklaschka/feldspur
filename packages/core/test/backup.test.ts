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
  readFileSync,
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
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import {
  getBackupFolder,
  getBackupFileName,
  checkProjectFile,
  copyProjectFile,
  getBackups,
  getNextBackupPath,
  ProjectStore,
  rotateBackups,
  SCHEMA_VERSION,
} from "../src/index.ts";
import { MIGRATIONS } from "../src/db/migrations.ts";

let folder: string;
let project: string;
beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), "feldspur-backup-"));
  project = join(folder, "Feldforschung.feldspur");
});
afterEach(() => rmSync(folder, { recursive: true, force: true }));

describe("file names and folders", () => {
  it("puts backups next to the project, with local time and reason in the name", () => {
    expect(getBackupFolder(project)).toBe(join(folder, "Feldforschung-Sicherungen"));
    const at = new Temporal.PlainDateTime(2026, 11, 18, 16, 47, 5);
    expect(getBackupFileName(project, "automatic", at)).toBe("Feldforschung_2026-11-18_16-47-05_automatisch.feldspur");
  });

  it("assigns a free name within the same second and lists the newest first", () => {
    const seededStore = createSeededStore();
    const at = new Temporal.PlainDateTime(2026, 11, 18, 16, 47, 5);
    // When: two backups are created in the same second, the second gets a different name
    const firstBackupPath = getNextBackupPath(project, "manual", at);
    seededStore.backupTo(firstBackupPath);
    const secondBackupPath = getNextBackupPath(project, "manual", at);
    expect(secondBackupPath).not.toBe(firstBackupPath);
    seededStore.backupTo(secondBackupPath);
    seededStore.close();
    // Then: the list names the newest first, with reason and local time
    const list = getBackups(project);
    expect(list.map((backup) => backup.path)).toEqual([secondBackupPath, firstBackupPath]);
    expect(list[0]!.kind).toBe("manual");
    expect(new Date(list[0]!.createdAt).getHours()).toBe(16);
  });

  it("skips foreign files and backups of other projects in the folder", () => {
    // Given: the backup folder holds a backup, a note and a backup of another project
    const seededStore = createSeededStore();
    seededStore.backupTo(join(getBackupFolder(project), getBackupFileName(project, "automatic")));
    seededStore.close();
    writeFileSync(join(getBackupFolder(project), "notiz.txt"), "x");
    writeFileSync(join(getBackupFolder(project), "Feldforschung_alt_2026-01-01_10-00-00_automatisch.feldspur"), "x");
    // Then: only the own backup counts
    expect(getBackups(project)).toHaveLength(1);
  });

  it("recognizes German and English names, also in an English folder", () => {
    // Given: an English backup folder with English and German names, next to it the German one
    const seededStore = createSeededStore();
    const en = join(folder, "Feldforschung-Backups");
    seededStore.backupTo(join(en, "Feldforschung_2026-11-18_10-00-00_automatic.feldspur"));
    seededStore.backupTo(join(en, "Feldforschung_2026-11-18_10-01-00_before-update.feldspur"));
    seededStore.backupTo(join(en, "Feldforschung_2026-11-18_10-02-00_manuell.feldspur"));
    seededStore.backupTo(join(getBackupFolder(project), "Feldforschung_2026-11-18_10-03-00_manual.feldspur"));
    seededStore.close();
    // Then: all four are listed with their reason, newest first
    expect(getBackups(project).map((backup) => backup.kind)).toEqual([
      "manual",
      "manual",
      "before-update",
      "automatic",
    ]);
  });

  it("keeps using an existing English folder", () => {
    // Given: only the English folder exists
    mkdirSync(join(folder, "Feldforschung-Backups"));
    // Then: new backups go there, and their file names stay German (#301)
    expect(getBackupFolder(project)).toBe(join(folder, "Feldforschung-Backups"));
    const at = new Temporal.PlainDateTime(2026, 11, 18, 16, 47, 5);
    expect(getNextBackupPath(project, "manual", at)).toBe(
      join(folder, "Feldforschung-Backups", "Feldforschung_2026-11-18_16-47-05_manuell.feldspur"),
    );
  });

  it.each`
    name                                                        | reason
    ${"Feldforschung_2026-02-30_10-00-00_manuell.feldspur"}     | ${"30 February"}
    ${"Feldforschung_2026-13-01_10-00-00_manuell.feldspur"}     | ${"month 13"}
    ${"Feldforschung_2026-11-18_24-00-00_automatisch.feldspur"} | ${"hour 24"}
    ${"Feldforschung_2026-11-18_10-61-00_automatisch.feldspur"} | ${"minute 61"}
  `("skips a file with an impossible point in time in its name ($reason) instead of failing", ({ name }) => {
    // Given: a file renamed by hand next to a real backup
    const seededStore = createSeededStore();
    seededStore.backupTo(join(getBackupFolder(project), getBackupFileName(project, "automatic")));
    seededStore.close();
    writeFileSync(join(getBackupFolder(project), name), "x");
    // Then: the list stays readable and counts only the real backup
    expect(getBackups(project)).toHaveLength(1);
  });
});

describe("Creating a backup", () => {
  it("writes a complete, self-contained copy, also with unsaved WAL content", () => {
    const seededStore = createSeededStore();
    // When: a backup is made and afterwards another session is created
    const dest = getNextBackupPath(project, "manual");
    seededStore.backupTo(dest);
    seededStore.addSession({ title: "Nach der Sicherung", date: "2026-09-15", place: "", extra: {} });
    seededStore.close();
    // Then: the backup contains the state from before, readable on its own
    const reopenedBackup = ProjectStore.open(dest);
    expect(reopenedBackup.listSessions().map((session) => session.title)).toEqual(["Testmarkt"]);
    expect(reopenedBackup.getMeta("project_name")).toBe("Feldforschung");
    reopenedBackup.close();
  });

  it("never overwrites the project file itself", () => {
    const seededStore = createSeededStore();
    expect(() => seededStore.backupTo(project)).toThrow("core/db.backupWouldReplaceProject");
    seededStore.close();
  });

  it("thins out automatic backups, never manual ones", () => {
    // Given: four automatic backups and one by hand
    const seededStore = createSeededStore();
    for (let index = 0; index < 4; index++)
      seededStore.backupTo(
        getNextBackupPath(project, "automatic", new Temporal.PlainDateTime(2026, 11, 18, 10, index)),
      );
    seededStore.backupTo(getNextBackupPath(project, "manual", new Temporal.PlainDateTime(2026, 11, 17)));
    seededStore.close();
    // When: thinned out to two automatic ones
    const removed = rotateBackups(project, "automatic", 2);
    // Then: the two newest automatic ones and the one by hand remain; manual ones are never thinned out
    expect(removed).toHaveLength(2);
    const left = getBackups(project);
    expect(
      left.filter((backup) => backup.kind === "automatic").map((backup) => new Date(backup.createdAt).getMinutes()),
    ).toEqual([3, 2]);
    expect(left.filter((backup) => backup.kind === "manual")).toHaveLength(1);
    expect(rotateBackups(project, "manual")).toEqual([]);
  });
});

describe("backup before upgrading", () => {
  /** Project file in the state of an older version: only the first migrations. */
  function createOldProject(version: number) {
    const db = new Database(project);
    for (let userVersion = 0; userVersion < version; userVersion++) db.exec(MIGRATIONS[userVersion]!);
    db.pragma(`user_version = ${version}`);
    db.prepare("INSERT INTO project_meta (key, value) VALUES ('name', 'Alt')").run();
    db.close();
  }

  it("backs up an older project file before it is migrated", () => {
    // Given: a project file that lacks the last migration
    createOldProject(SCHEMA_VERSION - 1);
    // When: Feldspur opens it
    const seededStore = ProjectStore.open(project, { backupBeforeMigration: true });
    seededStore.close();
    // Then: a backup “vor-Aktualisierung” (before upgrade) in the old state is stored next to it
    const list = getBackups(project);
    expect(list).toHaveLength(1);
    expect(list[0]!.kind).toBe("before-update");
    const db = new Database(list[0]!.path, { readonly: true });
    expect(db.pragma("user_version", { simple: true })).toBe(SCHEMA_VERSION - 1);
    db.close();
  });

  it("does not back up if there is nothing to migrate", () => {
    // Given: an up-to-date project
    createSeededStore().close();
    ProjectStore.open(project, { backupBeforeMigration: true }).close();
    // Then: no backup is created on opening
    expect(getBackups(project)).toEqual([]);
  });

  it("does not migrate if the backup fails", () => {
    // Given: an older project file
    createOldProject(SCHEMA_VERSION - 1);
    // There is a file where the backup folder should go: creating it fails.
    writeFileSync(getBackupFolder(project), "not a folder");
    // Then: the project cannot be opened, and the file stays in its old state
    expect(() => ProjectStore.open(project, { backupBeforeMigration: true })).toThrow("core/db.migrationBackupFailed");
    const db = new Database(project, { readonly: true });
    expect(db.pragma("user_version", { simple: true })).toBe(SCHEMA_VERSION - 1);
    db.close();
  });

  it("keeps its old state and is closed again if it cannot be updated", () => {
    // Given: a project file from before migration 36, in which the table that one changes is missing
    const oldSchemaVersion = 35;
    createOldProject(oldSchemaVersion);
    const damagedDb = new Database(project);
    damagedDb.exec("DROP TABLE export_records");
    damagedDb.close();
    const closeDatabase = vi.spyOn(Database.prototype, "close");
    // When, Then: opening fails, and nobody holds the file any more
    expect(() => ProjectStore.open(project)).toThrow("no such table: export_records");
    expect(closeDatabase).toHaveBeenCalledOnce();
    closeDatabase.mockRestore();
    const db = new Database(project, { readonly: true });
    expect(db.pragma("user_version", { simple: true })).toBe(oldSchemaVersion);
    db.close();
  });
});

describe("checking a project file", () => {
  it("accepts a healthy project", () => {
    createSeededStore().close();
    expect(checkProjectFile(project)).toEqual({ ok: true, name: "Feldforschung", schemaVersion: SCHEMA_VERSION });
  });

  it("names the kind of problem for missing, empty and foreign files", () => {
    // When: the file is missing
    expect(checkProjectFile(project)).toMatchObject({ ok: false, problemValues: { problem: "notFound" } });
    // When: the file is empty
    writeFileSync(project, "");
    expect(checkProjectFile(project)).toMatchObject({ ok: false, problemValues: { problem: "empty" } });
    // When: the file contains text
    writeFileSync(project, "This is a text, not a project. ".repeat(10));
    expect(checkProjectFile(project)).toMatchObject({ ok: false, problemValues: { problem: "notSqlite" } });
    // When: the file is a foreign SQLite database
    rmSync(project);
    const other = new Database(project);
    other.exec("CREATE TABLE t (x)");
    other.close();
    expect(checkProjectFile(project)).toMatchObject({ ok: false, problemValues: { problem: "notFeldspur" } });
  });

  it("detects a truncated file", () => {
    // Given: a backup truncated to half its length
    const seededStore = createSeededStore();
    const dest = getNextAutomaticBackupPath("automatic");
    seededStore.backupTo(dest);
    seededStore.close();
    const fullSizeBytes = statSync(dest).size;
    truncateSync(dest, Math.floor(fullSizeBytes / 2));
    // Then: it counts as incomplete, with how long it is and should be
    expect(checkProjectFile(dest)).toMatchObject({
      ok: false,
      problemValues: {
        problem: "truncated",
        sizeBytes: Math.floor(fullSizeBytes / 2),
        expectedSizeBytes: fullSizeBytes,
      },
    });
  });

  it("detects damaged pages", () => {
    // Given: a backup
    const seededStore = createSeededStore();
    const dest = getNextAutomaticBackupPath("automatic");
    seededStore.backupTo(dest);
    seededStore.close();
    // Write nonsense into the middle of the file, header and length stay intact.
    const db = new Database(dest);
    const pageSize = db.pragma("page_size", { simple: true }) as number;
    db.close();
    const fd = openSync(dest, "r+");
    writeSync(fd, Buffer.alloc(pageSize, 0xab), 0, pageSize, pageSize * 2);
    closeSync(fd);
    // Then: it counts as damaged
    expect(checkProjectFile(dest)).toMatchObject({ ok: false, problemValues: { problem: "damaged" } });
  });

  it("does not change the checked file", () => {
    // Given: a project with modification time 1.1.2026
    createSeededStore().close();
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
    const seededStore = createSeededStore();
    const backup = getNextAutomaticBackupPath("automatic");
    seededStore.backupTo(backup);
    seededStore.close();
    // When: it is opened as a copy
    const restoredPath = join(folder, "Wiederhergestellt.feldspur");
    copyProjectFile(backup, restoredPath);
    // Then: the copy is a healthy project, cannot be copied onto itself, and the backup stays
    expect(checkProjectFile(restoredPath).ok).toBe(true);
    expect(() => copyProjectFile(restoredPath, restoredPath)).toThrow(/same file/);
    expect(readdirSync(folder).sort()).toEqual([
      "Feldforschung-Sicherungen",
      "Feldforschung.feldspur",
      "Wiederhergestellt.feldspur",
    ]);
  });

  it("leaves a file already at the target as it is when only a new file may be written", () => {
    // Given: a backup and a file under the name of the copy
    const seededStore = createSeededStore();
    const backup = getNextAutomaticBackupPath("automatic");
    seededStore.backupTo(backup);
    seededStore.close();
    const takenPath = join(folder, "Vergeben.feldspur");
    writeFileSync(takenPath, "andere Datei");
    // When / Then: the copy fails with the system's code, and the file there is unchanged
    expect(() => copyProjectFile(backup, takenPath, { exclusive: true })).toThrow(
      expect.objectContaining({ code: "EEXIST" }),
    );
    expect(readFileSync(takenPath, "utf8")).toBe("andere Datei");
  });

  it("replaces a damaged file including its old journal with a healthy copy", () => {
    // Given: a backup and next to it a damaged project file with a leftover journal
    const seededStore = createSeededStore();
    const backup = getNextAutomaticBackupPath("automatic");
    seededStore.backupTo(backup);
    seededStore.close();
    const broken = join(folder, "Kaputt.feldspur");
    writeFileSync(broken, "kaputt");
    writeFileSync(`${broken}-wal`, "altes Journal");
    writeFileSync(`${broken}-shm`, "alter Index");
    // When: the backup is saved under the name of the damaged file
    copyProjectFile(backup, broken);
    // Then: it is healthy, and neither journal nor half file remain
    expect(checkProjectFile(broken).ok).toBe(true);
    expect(readdirSync(folder).filter((fileName) => fileName.startsWith("Kaputt"))).toEqual(["Kaputt.feldspur"]);
  });
});

function createSeededStore(): ProjectStore {
  const seededStore = ProjectStore.create(project, { projectName: "Feldforschung" });
  seededStore.addSession({ title: "Testmarkt", date: "2026-09-14", place: "", extra: {} });
  return seededStore;
}

function getNextAutomaticBackupPath(kind: "automatic") {
  return getNextBackupPath(project, kind);
}
