/**
 * Automatic backup of the project file (`apps/desktop/src/main/backup.ts`): when backups are made on opening, while
 * working and on closing, and how many backups are kept. The test sets the clock itself.
 */
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { getBackupDir, getBackups, ProjectStore } from "@feldspur/core";
import { afterEach, beforeEach, describe, expect, it } from "vite-plus/test";
import { AUTO_BACKUP_INTERVAL_MS, AutoBackup } from "../src/main/backup.ts";

let dir: string;
let store: ProjectStore;
let now: number;
let auto: AutoBackup;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "feldspur-auto-"));
  store = ProjectStore.create(join(dir, "t.feldspur"), { name: "Test" });
  now = new Date(2026, 10, 18, 9, 0, 0).getTime();
  auto = new AutoBackup(() => now);
});
afterEach(() => {
  store.close();
  rmSync(dir, { recursive: true, force: true });
});

const addSession = (title: string) => store.addSession({ title, date: "2026-09-14", place: "", extra: {} });
const getAutomaticBackups = () => getBackups(store.path).filter((b) => b.kind === "automatic");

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
    now += AUTO_BACKUP_INTERVAL_MS;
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
    now += AUTO_BACKUP_INTERVAL_MS;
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
    expect(reopenedBackup.listSessions().map((s) => s.title)).toEqual(["Zum Schluss"]);
    reopenedBackup.close();
  });

  it("keeps only the last ten", () => {
    auto.attach(store, { fresh: true });
    // When: backing up twelve times, then ten remain
    for (let i = 0; i < 12; i++) {
      addSession(`S${i}`);
      now += AUTO_BACKUP_INTERVAL_MS;
      auto.tick();
    }
    expect(getAutomaticBackups()).toHaveLength(10);
  });

  it("reports a failed backup without disturbing the work", () => {
    // Given: the backup folder cannot be created
    writeFileSync(getBackupDir(store.path), "not a folder");
    addSession("A");
    auto.attach(store, { fresh: false });
    // Then: the app reports the error, and work continues
    expect(auto.overview()?.lastError).toMatchObject({ code: "main/backup.autoBackupFailed", kind: "outside" });
    expect(() => addSession("B")).not.toThrow();
  });
});
