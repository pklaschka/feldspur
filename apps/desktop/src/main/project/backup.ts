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
 * `project-lifecycle/` holds the one `AutoBackup` and reports opening and closing (`attach`, `detach`), `main.ts` calls `tick`
 * every `AUTO_BACKUP_CHECK_INTERVAL_DURATION_MS`. How and where backups are written lives in `packages/core`
 * (`backupTo`, `rotateBackups`); manual backups and opening one as a copy go through `ipc/backups.ts`.
 */
import { existsSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import {
  BACKUP_KEEP,
  formatFileStamp,
  getBackupFolder,
  getBackups,
  getNextBackupPath,
  rotateBackups,
  getComputerClockPlainDateTime,
  type ProjectStore,
} from "@feldspur/core";
import type { BackupOverview, ListedBackup } from "../../shared/api/index.ts";
import { getBackupChangeSummaries } from "./changelog.ts";
import { log } from "@feldspur/media";
import { defineErrors, type ErrorsOf, defineOutsideError, toWire, type WireError } from "@feldspur/core/errors";
import { toMilliseconds } from "@feldspur/core/time";

const E = defineErrors("main/backup", {
  autoBackupFailed: defineOutsideError(),
});
/** Errors from this module; their texts live in `apps/desktop/src/renderer/errors/texts/`. */
export type BackupErrors = ErrorsOf<typeof E>;

/** Minimum interval between two automatic backups. */
export const AUTO_BACKUP_INTERVAL_DURATION_MS = toMilliseconds({ minutes: 30 });
/** How often the app checks whether a backup is due. */
export const AUTO_BACKUP_CHECK_INTERVAL_DURATION_MS = toMilliseconds({ minutes: 5 });

/**
 * Decides when to back up. “Changed” means: the project's change counter (`changeCount`) differs from the last backup.
 * `getNowEpochMs` can be replaced in tests.
 */
export class AutoBackup {
  private store: ProjectStore | null = null;
  private lastChangeCount = 0;
  /** When the last automatic backup was written or failed, in ms since 1970-01-01 00:00 UTC; 0 = none yet. */
  private lastBackupEpochMs = 0;
  private lastError: WireError | null = null;

  constructor(private readonly getNowEpochMs: () => number = Date.now) {}

  /** Take over a new project. `fresh`: just created or copied from a backup, so nothing to back up. */
  attach(store: ProjectStore, options: { fresh: boolean }): void {
    this.store = store;
    this.lastError = null;
    this.lastChangeCount = store.changeCount();
    const newestAutomaticBackup = getBackups(store.path).find((backup) => backup.kind === "automatic");
    this.lastBackupEpochMs = newestAutomaticBackup
      ? Temporal.Instant.from(newestAutomaticBackup.createdAt).epochMilliseconds
      : 0;
    if (!options.fresh && this.isBackupDue()) this.backUp();
  }

  /** Call regularly: backs up if there are changes and the last backup is long enough ago. */
  tick(): void {
    if (this.hasChanged() && this.isBackupDue()) this.backUp();
  }

  /** Before closing the project: back up any changes since the last backup. */
  detach(): void {
    if (this.hasChanged()) this.backUp();
    this.store = null;
  }

  /** State for the “Sicherungen” (backups) dialog; null without an open project. */
  getOverview(): BackupOverview | null {
    const store = this.store;
    if (!store) return null;
    return {
      folder: getBackupFolder(store.path),
      backups: getListedBackups(store),
      keepAutomatic: BACKUP_KEEP.automatic ?? 0,
      lastAutomaticAt: this.lastBackupEpochMs
        ? Temporal.Instant.fromEpochMilliseconds(this.lastBackupEpochMs).toString({ fractionalSecondDigits: 3 })
        : null,
      lastError: this.lastError,
    };
  }

  /** Whether the project changed since the last backup. */
  private hasChanged(): boolean {
    return !!this.store && this.store.changeCount() !== this.lastChangeCount;
  }

  /** Whether the last automatic backup was made at least `AUTO_BACKUP_INTERVAL_DURATION_MS` ago. */
  private isBackupDue(): boolean {
    return this.getNowEpochMs() - this.lastBackupEpochMs >= AUTO_BACKUP_INTERVAL_DURATION_MS;
  }

  /** Writes an automatic backup now and keeps the newest ones; a failure is kept for the overview. */
  private backUp(): void {
    const store = this.store;
    if (!store) return;
    try {
      const backupPath = getNextBackupPath(
        store.path,
        "automatic",
        getComputerClockPlainDateTime(this.getNowEpochMs()),
      );
      store.backupTo(backupPath);
      log("backup", `automatic backup ${backupPath}`);
      rotateBackups(store.path, "automatic");
      this.lastBackupEpochMs = this.getNowEpochMs();
      this.lastChangeCount = store.changeCount();
      this.lastError = null;
    } catch (error) {
      const backupError = E.autoBackupFailed({}, { cause: error });
      this.lastError = toWire(backupError);
      log("backup", `automatic backup failed: ${backupError.causeText}`);
      // Do not retry on every check, only after the next interval.
      this.lastBackupEpochMs = this.getNowEpochMs();
    }
  }
}

/**
 * Where a copy of a backup goes unless another place is chosen: next to the project (or, without one, next to the
 * backup folder), named after the project and the backup's time, “Zoo (Stand 2026-11-29_18-40-00).feldspur”. A name
 * that is taken gets a number, “… 2.feldspur”.
 *
 * @param projectPath The project the backup belongs to; null if it is not known (a file chosen while no project is
 *   open).
 * @param createdEpochMs When the backup was written, in ms since 1970-01-01 00:00 UTC.
 */
export function getBackupCopyPath(projectPath: string | null, backupPath: string, createdEpochMs: number): string {
  const fileStamp = formatFileStamp(getComputerClockPlainDateTime(createdEpochMs));
  const projectName = basename(projectPath ?? backupPath)
    .replace(/\.feldspur$/i, "")
    .replace(/_\d{4}-\d\d-\d\d_.*$/, "");
  const copyFolder = projectPath ? dirname(projectPath) : dirname(dirname(backupPath));
  const getNumberedPath = (copyNumber: number) =>
    join(copyFolder, `${projectName} (Stand ${fileStamp})${copyNumber > 1 ? ` ${copyNumber}` : ""}.feldspur`);
  let copyNumber = 1;
  while (existsSync(getNumberedPath(copyNumber))) copyNumber += 1;
  return getNumberedPath(copyNumber);
}

/** The backups of the open project as “Sicherungen” lists them: newest first, each with its changes and copy path. */
function getListedBackups(store: ProjectStore): ListedBackup[] {
  const backups = getBackups(store.path);
  const changeSummaries = getBackupChangeSummaries(store.history, backups);
  return backups.map((backup, index) => ({
    ...backup,
    changeSummary: changeSummaries[index]!,
    copyPath: getBackupCopyPath(store.path, backup.path, Temporal.Instant.from(backup.createdAt).epochMilliseconds),
  }));
}
