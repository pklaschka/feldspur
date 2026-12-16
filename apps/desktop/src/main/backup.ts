/**
 * Automatic backups of the open project.
 *
 * - On opening, if the last automatic backup is more than half an hour old (so the state before this session can always
 *   be restored).
 * - While working, at most every 30 minutes, and only if something has changed since the last backup.
 * - On closing or switching the project, if something has changed since.
 *
 * The last ten are kept (`BACKUP_KEEP`). If a backup fails (e.g. a read-only folder), the app keeps working; the
 * message shows in the part “Sicherungen” (backups) of “Projekt und Datensatz”, whose list comes from here as well
 * (`AutoBackup.overview`, with the changes each backup holds and where its copy would go).
 *
 * `state.ts` holds the one `AutoBackup` and reports opening and closing (`attach`, `detach`), `main.ts` calls `tick`
 * every `AUTO_BACKUP_CHECK_MS`. How and where backups are written lives in `packages/core` (`backupTo`,
 * `rotateBackups`); manual backups and opening one as a copy go through `ipc/backups.ts`.
 */
import { existsSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import {
  BACKUP_KEEP,
  formatFileStamp,
  getBackupDir,
  getBackups,
  getNextBackupPath,
  rotateBackups,
  getComputerClockPlainDateTime,
  type ProjectStore,
} from "@feldspur/core";
import type { BackupOverview, ListedBackup } from "../shared/api.ts";
import { getBackupLatestChanges } from "./changelog.ts";
import { log } from "@feldspur/media";
import { defineErrors, type ErrorsOf, outside, toWire, type WireError } from "@feldspur/core/errors";
import { toMilliseconds } from "@feldspur/core/time";

const E = defineErrors("main/backup", {
  autoBackupFailed: outside(),
});
/** Errors from this module; their texts live in `apps/desktop/src/renderer/errors/texts/`. */
export type BackupErrors = ErrorsOf<typeof E>;

/**
 * Where a copy of a backup goes unless another place is chosen: next to the project (or, without one, next to the
 * backup folder), named after the project and the backup's time, “Zoo (Stand 2026-11-29_18-40-00).feldspur”. A name
 * that is taken gets a number, “… 2.feldspur”.
 *
 * @param projectPath The project the backup belongs to; null if it is not known (a file chosen while no project is open).
 * @param createdEpochMs When the backup was written, in ms since 1970-01-01 00:00 UTC.
 */
export function getBackupCopyPath(projectPath: string | null, backupPath: string, createdEpochMs: number): string {
  const stamp = formatFileStamp(getComputerClockPlainDateTime(createdEpochMs));
  const base = basename(projectPath ?? backupPath)
    .replace(/\.feldspur$/i, "")
    .replace(/_\d{4}-\d\d-\d\d_.*$/, "");
  const dir = projectPath ? dirname(projectPath) : dirname(dirname(backupPath));
  const getNumberedPath = (copyNumber: number) =>
    join(dir, `${base} (Stand ${stamp})${copyNumber > 1 ? ` ${copyNumber}` : ""}.feldspur`);
  let copyNumber = 1;
  while (existsSync(getNumberedPath(copyNumber))) copyNumber += 1;
  return getNumberedPath(copyNumber);
}

/** The backups of the open project as “Sicherungen” lists them: newest first, each with its changes and copy path. */
function getListedBackups(store: ProjectStore): ListedBackup[] {
  const backups = getBackups(store.path);
  const latestChanges = getBackupLatestChanges(store.history, backups);
  return backups.map((backup, index) => ({
    ...backup,
    latestChanges: latestChanges[index]!,
    copyPath: getBackupCopyPath(store.path, backup.path, Temporal.Instant.from(backup.createdAt).epochMilliseconds),
  }));
}

/** Minimum interval between two automatic backups. */
export const AUTO_BACKUP_INTERVAL_MS = toMilliseconds({ minutes: 30 });
/** How often the app checks whether a backup is due. */
export const AUTO_BACKUP_CHECK_MS = toMilliseconds({ minutes: 5 });

/**
 * Decides when to back up. “Changed” means: the project's change counter (`changeCount`) differs from the last backup.
 * `now` can be replaced in tests.
 */
export class AutoBackup {
  private store: ProjectStore | null = null;
  private lastCount = 0;
  private lastAt = 0;
  private lastError: WireError | null = null;

  constructor(private readonly now: () => number = Date.now) {}

  /** Take over a new project. `fresh`: just created or copied from a backup, so nothing to back up. */
  attach(store: ProjectStore, options: { fresh: boolean }): void {
    this.store = store;
    this.lastError = null;
    this.lastCount = store.changeCount();
    const newest = getBackups(store.path).find((backup) => backup.kind === "automatic");
    this.lastAt = newest ? Temporal.Instant.from(newest.createdAt).epochMilliseconds : 0;
    if (!options.fresh && this.now() - this.lastAt >= AUTO_BACKUP_INTERVAL_MS) this.run();
  }

  /** Call regularly: backs up if there are changes and the last backup is long enough ago. */
  tick(): void {
    if (this.changed() && this.now() - this.lastAt >= AUTO_BACKUP_INTERVAL_MS) this.run();
  }

  /** Before closing the project: back up any changes since the last backup. */
  detach(): void {
    if (this.changed()) this.run();
    this.store = null;
  }

  /** State for the “Sicherungen” (backups) dialog; null without an open project. */
  overview(): BackupOverview | null {
    const store = this.store;
    if (!store) return null;
    return {
      dir: getBackupDir(store.path),
      backups: getListedBackups(store),
      keepAutomatic: BACKUP_KEEP.automatic ?? 0,
      lastAutomaticAt: this.lastAt
        ? Temporal.Instant.fromEpochMilliseconds(this.lastAt).toString({ fractionalSecondDigits: 3 })
        : null,
      lastError: this.lastError,
    };
  }

  private changed(): boolean {
    return !!this.store && this.store.changeCount() !== this.lastCount;
  }

  private run(): void {
    const store = this.store;
    if (!store) return;
    try {
      const target = getNextBackupPath(store.path, "automatic", getComputerClockPlainDateTime(this.now()));
      store.backupTo(target);
      log("backup", `automatic backup ${target}`);
      rotateBackups(store.path, "automatic");
      this.lastAt = this.now();
      this.lastCount = store.changeCount();
      this.lastError = null;
    } catch (error) {
      const failed = E.autoBackupFailed({}, { cause: error });
      this.lastError = toWire(failed);
      log("backup", `automatic backup failed: ${failed.causeText}`);
      // Do not retry on every check, only after the next interval.
      this.lastAt = this.now();
    }
  }
}
