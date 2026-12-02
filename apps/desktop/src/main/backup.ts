/**
 * Automatische Sicherungen des offenen Projekts.
 *
 * - Beim Öffnen, wenn die letzte automatische Sicherung länger als eine halbe Stunde her ist (so lässt sich der Stand
 *   vor dieser Sitzung immer zurückholen).
 * - Während der Arbeit höchstens alle 30 Minuten, und nur, wenn sich seit der letzten Sicherung etwas geändert hat.
 * - Beim Schließen bzw. Wechseln des Projekts, wenn sich seitdem etwas geändert hat.
 *
 * Die letzten zehn bleiben liegen (`BACKUP_KEEP`). Schlägt eine Sicherung fehl (z. B. schreibgeschützter Ordner),
 * arbeitet die App weiter; die Meldung steht im Dialog „Sicherungen“.
 *
 * `state.ts` hält das eine `AutoBackup` und meldet Öffnen und Schließen (`attach`, `detach`), `main.ts` ruft `tick`
 * im Takt von `AUTO_BACKUP_CHECK_MS`. Wie und wohin gesichert wird, steht in `packages/core` (`backupTo`,
 * `rotateBackups`); Sicherungen von Hand laufen über `ipc/project.ts`.
 */
import {
  BACKUP_KEEP,
  backupDir,
  listBackups,
  nextBackupPath,
  rotateBackups,
  systemLocal,
  type ProjectStore,
} from "@feldspur/core";
import type { BackupOverview } from "../shared/api.ts";
import { log } from "@feldspur/media";
import { defineErrors, type ErrorsOf, outside, toWire, type WireError } from "@feldspur/core/errors";

const E = defineErrors("main/backup", {
  autoBackupFailed: outside(),
});
/** Fehler aus diesem Modul; die Texte dazu stehen in `apps/desktop/src/renderer/errors/texts/`. */
export type BackupErrors = ErrorsOf<typeof E>;

/** Mindestabstand zwischen zwei automatischen Sicherungen. */
export const AUTO_BACKUP_INTERVAL_MS = 30 * 60_000;
/** So oft schaut die App nach, ob eine Sicherung fällig ist. */
export const AUTO_BACKUP_CHECK_MS = 5 * 60_000;

/**
 * Entscheidet, wann gesichert wird. „Geändert“ heißt: Der Änderungszähler des Projekts (`changeCount`) steht anders
 * als bei der letzten Sicherung. `now` lässt sich in Tests ersetzen.
 */
export class AutoBackup {
  private store: ProjectStore | null = null;
  private lastCount = 0;
  private lastAt = 0;
  private lastError: WireError | null = null;

  constructor(private readonly now: () => number = Date.now) {}

  /** Neues Projekt übernehmen. `fresh`: gerade angelegt oder aus einer Sicherung kopiert, also nichts zu sichern. */
  attach(store: ProjectStore, opts: { fresh: boolean }): void {
    this.store = store;
    this.lastError = null;
    this.lastCount = store.changeCount();
    const newest = listBackups(store.path).find((b) => b.kind === "automatisch");
    this.lastAt = newest ? Temporal.Instant.from(newest.createdAt).epochMilliseconds : 0;
    if (!opts.fresh && this.now() - this.lastAt >= AUTO_BACKUP_INTERVAL_MS) this.run();
  }

  /** Regelmäßig aufrufen: sichert, wenn es Änderungen gibt und die letzte Sicherung lange genug her ist. */
  tick(): void {
    if (this.changed() && this.now() - this.lastAt >= AUTO_BACKUP_INTERVAL_MS) this.run();
  }

  /** Vor dem Schließen des Projekts: Änderungen seit der letzten Sicherung noch sichern. */
  detach(): void {
    if (this.changed()) this.run();
    this.store = null;
  }

  /** Stand für den Dialog „Sicherungen“; null ohne offenes Projekt. */
  overview(): BackupOverview | null {
    const s = this.store;
    if (!s) return null;
    return {
      dir: backupDir(s.path),
      backups: listBackups(s.path),
      keepAutomatic: BACKUP_KEEP.automatisch ?? 0,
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
    const s = this.store;
    if (!s) return;
    try {
      const target = nextBackupPath(s.path, "automatisch", systemLocal(this.now()));
      s.backupTo(target);
      log("sicherung", `automatische Sicherung ${target}`);
      rotateBackups(s.path, "automatisch");
      this.lastAt = this.now();
      this.lastCount = s.changeCount();
      this.lastError = null;
    } catch (e) {
      const failed = E.autoBackupFailed({}, { cause: e });
      this.lastError = toWire(failed);
      log("sicherung", `automatische Sicherung fehlgeschlagen: ${failed.causeText}`);
      // Nicht bei jedem Blick erneut versuchen, sondern erst nach dem nächsten Abstand.
      this.lastAt = this.now();
    }
  }
}
