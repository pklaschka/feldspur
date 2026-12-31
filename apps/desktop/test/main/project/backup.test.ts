/**
 * Automatic backup of the project file (`apps/desktop/src/main/project/backup.ts`): when backups are made on opening, while
 * working and on closing, and how many backups are kept, and where the copy of a listed backup goes. The test sets the
 * clock itself.
 */
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  formatFileStamp,
  getBackupFolder,
  getBackups,
  getComputerClockPlainDateTime,
  ProjectStore,
} from "@feldspur/core";
import { afterEach, beforeEach, describe, expect, it } from "vite-plus/test";
import { AUTO_BACKUP_INTERVAL_DURATION_MS, AutoBackup, getBackupCopyPath } from "../../../src/main/project/backup.ts";

let folder: string;
let store: ProjectStore;
let now: number;
let auto: AutoBackup;
beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), "feldspur-auto-"));
  store = ProjectStore.create(join(folder, "t.feldspur"), { projectName: "Test" });
  now = new Date(2026, 10, 18, 9, 0, 0).getTime();
  auto = new AutoBackup(() => now);
});
afterEach(() => {
  store.close();
  rmSync(folder, { recursive: true, force: true });
});

describe("Automatic backup", () => {
  it("does not back up a newly created project right on opening", () => {
    auto.attach(store, { fresh: true });
    expect(getAutomaticBackups()).toEqual([]);
  });

  it("backs up the state before the session on opening", () => {
    // Given: a project with one session
    addSession("Vorher");
    // When: it is opened, then there is one backup
    auto.attach(store, { fresh: false });
    expect(getAutomaticBackups()).toHaveLength(1);
  });

  it("does not back up again on opening if the last backup is less than 30 minutes old", () => {
    // Given: a backup was made on opening
    auto.attach(store, { fresh: false });
    // When: it is opened again ten minutes later, then there is still one backup
    now += 10 * 60_000;
    new AutoBackup(() => now).attach(store, { fresh: false });
    expect(getAutomaticBackups()).toHaveLength(1);
  });

  it("while working, backs up only on changes and at most every 30 minutes", () => {
    auto.attach(store, { fresh: true });
    // When: 30 minutes pass without a change, then no backup
    now += AUTO_BACKUP_INTERVAL_DURATION_MS;
    auto.tick();
    expect(getAutomaticBackups()).toHaveLength(0);
    // When: something is changed, then one right away
    addSession("A");
    auto.tick();
    expect(getAutomaticBackups()).toHaveLength(1);
    // When: something is changed again five minutes later, then no further one yet
    addSession("B");
    now += 5 * 60_000;
    auto.tick();
    expect(getAutomaticBackups()).toHaveLength(1);
    // When: another 30 minutes pass, then the second one
    now += AUTO_BACKUP_INTERVAL_DURATION_MS;
    auto.tick();
    expect(getAutomaticBackups()).toHaveLength(2);
  });

  it("backs up on closing what was added since the last backup", () => {
    // When: it is closed without a change, then no backup
    auto.attach(store, { fresh: true });
    auto.detach();
    expect(getAutomaticBackups()).toHaveLength(0);
    // When: it is closed after a change, then the backup contains the change
    auto.attach(store, { fresh: true });
    addSession("Zum Schluss");
    auto.detach();
    const [last] = getAutomaticBackups();
    const reopenedBackup = ProjectStore.open(last!.path);
    expect(reopenedBackup.listSessions().map((session) => session.title)).toEqual(["Zum Schluss"]);
    reopenedBackup.close();
  });

  it("keeps only the last ten", () => {
    auto.attach(store, { fresh: true });
    // When: backing up twelve times, then ten remain
    for (let index = 0; index < 12; index++) {
      addSession(`S${index}`);
      now += AUTO_BACKUP_INTERVAL_DURATION_MS;
      auto.tick();
    }
    expect(getAutomaticBackups()).toHaveLength(10);
  });

  it("reports a failed backup without disturbing the work", () => {
    // Given: the backup folder cannot be created
    writeFileSync(getBackupFolder(store.path), "not a folder");
    addSession("A");
    auto.attach(store, { fresh: false });
    // Then: the app reports the error, and work continues
    expect(auto.getOverview()?.lastError).toMatchObject({ code: "main/backup.autoBackupFailed", kind: "outside" });
    expect(() => addSession("B")).not.toThrow();
  });
});

describe("the list of backups", () => {
  it("offers each backup with a place for its copy next to the project, numbered when the name is taken", () => {
    // Given: one backup, and a file already where its copy would go
    auto.attach(store, { fresh: false });
    const [backup] = getAutomaticBackups();
    const stamp = formatFileStamp(
      getComputerClockPlainDateTime(Temporal.Instant.from(backup!.createdAt).epochMilliseconds),
    );
    writeFileSync(join(folder, `t (Stand ${stamp}).feldspur`), "");
    // When
    const listed = auto.getOverview()!.backups;
    // Then
    expect(listed.map((entry) => entry.copyPath)).toEqual([join(folder, `t (Stand ${stamp}) 2.feldspur`)]);
    expect(getBackupCopyPath(null, join(folder, "t-Sicherungen", `t_${stamp}_automatisch.feldspur`), 0)).toMatch(
      new RegExp(`^${folder.replaceAll("\\", "\\\\")}[\\\\/]t \\(Stand [^)]+\\)\\.feldspur$`),
    );
  });
});

function addSession(title: string) {
  return store.addSession({ title, date: "2026-09-14", place: "", extra: {} });
}
function getAutomaticBackups() {
  return getBackups(store.path).filter((backup) => backup.kind === "automatic");
}
