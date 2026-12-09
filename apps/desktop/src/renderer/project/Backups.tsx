/**
 * The part “Sicherungen” of “Projekt und Datensatz”: the backups Feldspur wrote by itself and those made by hand,
 * newest first. Each one opens as an independent copy; the project itself is never overwritten.
 *
 * Backups are written and tidied up by the main process (`apps/desktop/src/main/backup.ts`).
 */
import type { MessageDescriptor } from "@lingui/core";
import { msg } from "@lingui/core/macro";
import { Trans, useLingui } from "@lingui/react/macro";
import type { BackupInfo } from "@feldspur/core";
import { fromWire } from "@feldspur/core/errors";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { BackupOverview } from "../../shared/api.ts";
import { ErrorNote } from "../errors/index.ts";
import { formatBytes, formatDateTime } from "../i18n/index.ts";
import { backupsQuery, recentProjectsQuery, setProject, usePlatform } from "../platform/index.ts";
import { Badge, Button, Sheet, Table } from "../ui/index.ts";

/** The list of backups and the calls that make one and open one as a copy. */
function useBackups() {
  const platform = usePlatform();
  const client = useQueryClient();
  const query = backupsQuery(platform);
  const { data: overview, error } = useQuery(query);
  // A cancelled file dialog returns null; then nothing changes.
  const create = useMutation({
    mutationFn: () => platform.createBackup(),
    onSuccess: () => client.invalidateQueries({ queryKey: query.queryKey }),
  });
  const openCopy = useMutation({
    mutationFn: (path: string | undefined) => platform.openBackupCopy(path),
    onSuccess: (project) => {
      if (!project) return;
      setProject(client, project);
      void client.invalidateQueries({ queryKey: recentProjectsQuery(platform).queryKey });
    },
  });
  return { overview, error, create, openCopy };
}

/**
 * The part “Sicherungen” of “Projekt und Datensatz”: the list of backups of the open project, newest first (those
 * Feldspur wrote by itself and those made by hand), the two actions “Sicherung erstellen…” and “Andere Datei als
 * Kopie öffnen…”, and a note on when Feldspur backs up. A backup always opens as an independent copy; the project
 * itself is never overwritten. Takes no props: it reads the open project and its backups itself.
 */
export function Backups() {
  const { overview, error, create, openCopy } = useBackups();
  const created = create.data;
  const failed = error ?? create.error ?? openCopy.error;
  return (
    <div className="@container grid gap-4">
      {/* Above the sheet, not inside it: a message is a box of its own. */}
      {failed && <ErrorNote error={failed} />}
      {overview?.lastError && <ErrorNote error={fromWire(overview.lastError)} />}
      <div className="grid items-start gap-4 @[62rem]:grid-cols-[minmax(0,1fr)_20rem]">
        <Sheet
          heading={<Trans comment="Heading of the list of backups of a project">Sicherungen</Trans>}
          description={
            <Trans>Feldspur sichert die Projektdatei von selbst. Die Originaldateien gehören nicht dazu.</Trans>
          }
          actions={
            <Button variant="primary" disabled={create.isPending} onClick={() => create.mutate()}>
              <Trans comment="Button that writes a backup now; a file dialog asks where">Sicherung erstellen…</Trans>
            </Button>
          }
        >
          <div className="grid gap-3">
            <p role="status" className="text-[0.86rem] text-good empty:hidden">
              {created && (
                <Trans comment="Status after a backup was written; {created}: path of the file">
                  Gesichert: {created}
                </Trans>
              )}
            </p>
            {overview && <BackupList overview={overview} onOpen={(path) => openCopy.mutate(path)} />}
            <div>
              <Button size="sm" disabled={openCopy.isPending} onClick={() => openCopy.mutate(undefined)}>
                <Trans comment="Button: a file dialog asks for a backup file that is not in the list">
                  Andere Datei als Kopie öffnen…
                </Trans>
              </Button>
            </div>
          </div>
        </Sheet>
        {overview && <HowItWorks overview={overview} />}
      </div>
    </div>
  );
}

/** The backups as a table, or a sentence when there are none yet. */
function BackupList(props: { overview: BackupOverview; onOpen: (path: string) => void }) {
  const { t } = useLingui();
  if (props.overview.backups.length === 0) {
    return (
      <p className="text-muted">
        <Trans>Noch keine Sicherungen. Die erste entsteht beim nächsten Schließen oder nach 30 Minuten Arbeit.</Trans>
      </p>
    );
  }
  return (
    <Table
      captionHidden
      caption={t({ comment: "Backups: name of the table for screen readers", message: "Sicherungen, neueste zuerst" })}
    >
      <thead>
        <tr>
          <th>
            <Trans comment="Backups: column with the moment the backup was written">Stand vom</Trans>
          </th>
          <th>
            <Trans comment="Backups: column with the reason of the backup">Anlass</Trans>
          </th>
          <th data-align="end">
            <Trans comment="Backups: column with the size of the file">Größe</Trans>
          </th>
          <th>
            <span className="sr-only">
              <Trans comment="Backups: column with the button per row, for screen readers">Öffnen</Trans>
            </span>
          </th>
        </tr>
      </thead>
      <tbody>
        {props.overview.backups.map((backup) => (
          <BackupRow key={backup.path} backup={backup} onOpen={() => props.onOpen(backup.path)} />
        ))}
      </tbody>
    </Table>
  );
}

/** Why a backup was written, as its badge says it; one entry per kind of backup. */
const BACKUP_REASON = {
  /** Written by Feldspur itself: on opening, on closing, every 30 minutes. */
  automatic: msg({ comment: "Backups: reason of a backup Feldspur wrote by itself", message: "automatisch" }),
  /** Written before the project file was updated for a new version of Feldspur. */
  "before-update": msg({
    comment: "Backups: reason of a backup written before the project file was updated for a new version",
    message: "vor neuer Version",
  }),
  /** Asked for by the user. */
  manual: msg({ comment: "Backups: reason of a backup the user asked for", message: "von Hand" }),
} as const satisfies Record<BackupInfo["kind"], MessageDescriptor>;

/** One backup: when, why, how large, and the button that opens it as a copy. */
function BackupRow(props: { backup: BackupInfo; onOpen: () => void }) {
  const { t, i18n } = useLingui();
  const { backup } = props;
  const when = formatDateTime(backup.createdAt, i18n.locale);
  return (
    <tr>
      <th scope="row" className="tabular-nums">
        {when}
      </th>
      <td>
        <Badge tone={backup.kind === "manual" ? "good" : "plain"}>{i18n._(BACKUP_REASON[backup.kind])}</Badge>
      </td>
      <td data-align="end">{formatBytes(backup.size, i18n.locale)}</td>
      <td data-align="end">
        <Button
          size="sm"
          aria-label={t({
            comment: "Backups: name of the button of one row; {when}: date and time of the backup",
            message: `Sicherung vom ${when} als Kopie öffnen…`,
          })}
          onClick={props.onOpen}
        >
          <Trans comment="Backups: button of one row; a file dialog asks where the copy goes">Als Kopie öffnen…</Trans>
        </Button>
      </td>
    </tr>
  );
}

/** The note beside the list: when Feldspur backs up, how many stay, and where they lie. */
function HowItWorks(props: { overview: BackupOverview }) {
  const platform = usePlatform();
  const { i18n } = useLingui();
  const { overview } = props;
  const keep = overview.keepAutomatic;
  const last = overview.lastAutomaticAt && formatDateTime(overview.lastAutomaticAt, i18n.locale);
  return (
    <aside className="grid gap-3">
      <Sheet quiet heading={<Trans comment="Heading of the note on how backups work">So sichert Feldspur</Trans>}>
        <div className="grid gap-2 text-[0.9rem]">
          <p>
            <Trans>
              Beim Öffnen, beim Schließen und alle 30 Minuten, wenn sich etwas geändert hat. Außerdem vor jeder
              Umstellung auf eine neue Feldspur-Version.
            </Trans>
          </p>
          <p>
            <Trans comment="Backups: {keep} is how many automatic backups are kept">
              Die letzten {keep} automatischen Sicherungen bleiben, von Hand angelegte immer.
            </Trans>
          </p>
          {last && (
            <p className="text-muted">
              <Trans comment="Backups: {last}: date and time">Zuletzt automatisch gesichert: {last}</Trans>
            </p>
          )}
          <p className="text-[0.86rem] wrap-anywhere text-muted">{overview.dir}</p>
          <div>
            <Button size="sm" icon="folder" onClick={() => void platform.showBackupFolder()}>
              <Trans comment="Button that shows the folder with the backups in the file manager">Ordner zeigen</Trans>
            </Button>
          </div>
        </div>
      </Sheet>
      <p className="px-1 text-[0.86rem] text-muted">
        <Trans>Eine Sicherung öffnet sich immer als Kopie. Dein Projekt wird dabei nie überschrieben.</Trans>
      </p>
    </aside>
  );
}
