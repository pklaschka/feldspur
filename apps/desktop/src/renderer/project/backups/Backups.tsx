/**
 * The part “Sicherungen” of “Projekt und Datensatz”: the backups Feldspur wrote by itself and those made by hand,
 * newest first. Each one opens as an independent copy; the project itself is never overwritten.
 *
 * Backups are written and tidied up by the main process (`apps/desktop/src/main/project/backup.ts`).
 */
import type { MessageDescriptor } from "@lingui/core";
import { msg } from "@lingui/core/macro";
import { Plural, Trans, useLingui } from "@lingui/react/macro";
import type { BackupInfo } from "@feldspur/core";
import { restoreFromWire } from "@feldspur/core/errors";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { flushSync } from "react-dom";
import type { BackupOverview, ListedBackup } from "../../../shared/api/index.ts";
import { getShowInFolderLabel } from "../../commands/index.ts";
import { ErrorNote, useErrorToast } from "../../errors/index.ts";
import { formatBytes, formatDateTime } from "../../i18n/index.ts";
import { getBackupsQuery, usePlatform } from "../../platform/index.ts";
import { Badge, Button, Icon, IconButton, LinkButton, PathText, Sheet, showToast, Table } from "../../ui/index.ts";
import { BackupCopy } from "./BackupCopy.tsx";
import { BackupChangeSummarySentence } from "./BackupChangeSummarySentence.tsx";
import { WithAside } from "../WithAside.tsx";
import styles from "./Backups.module.css";

/** How many of the newest backups the list shows before “N ältere Sicherungen zeigen”, as in the design. */
const NEWEST_BACKUPS_SHOWN = 6;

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

/**
 * The part “Sicherungen” of “Projekt und Datensatz” (design screen `projekt-sicherungen`): the list of backups of the
 * open project, newest first (those Feldspur wrote by itself and those made by hand), the older ones folded away; in
 * its head “Ordner zeigen” and “Jetzt sichern”, beside it a note on when Feldspur backs up. A backup always opens as an
 * independent copy; the project itself is never overwritten. Takes no props: it reads the open project and its
 * backups itself.
 */
export function Backups() {
  const { overview, error, createBackupMutation, showBackupFolderMutation } = useBackups();
  const shownError = error ?? createBackupMutation.error ?? showBackupFolderMutation.error;
  // A section of the page without a name of its own: the sheet inside is the named region.
  return (
    <section className={styles.backups}>
      {/* Above the sheet, not inside it: a message is a box of its own. */}
      {shownError && <ErrorNote error={shownError} />}
      {overview?.lastError && <ErrorNote error={restoreFromWire(overview.lastError)} />}
      <WithAside
        asideLayout="belowTable"
        aside={overview && <BackupScheduleNote overview={overview} />}
        note={<Trans>Eine Sicherung öffnet sich immer als Kopie. Dein Projekt wird dabei nie überschrieben.</Trans>}
      >
        <Sheet
          heading={<Trans comment="Heading of the list of backups of a project">Sicherungen</Trans>}
          description={
            <Trans>Feldspur sichert die Projektdatei von selbst. Die Originaldateien gehören nicht dazu.</Trans>
          }
          actions={
            <>
              <Button
                size="sm"
                icon="folder"
                disabled={showBackupFolderMutation.isPending}
                onClick={() => showBackupFolderMutation.mutate()}
              >
                <Trans comment="Button that shows the folder with the backups in the file manager">Ordner zeigen</Trans>
              </Button>
              <Button
                size="sm"
                variant="primary"
                disabled={createBackupMutation.isPending}
                onClick={() => createBackupMutation.mutate()}
              >
                <Trans comment="Button that writes a backup by hand right away, into the backup folder">
                  Jetzt sichern
                </Trans>
              </Button>
            </>
          }
        >
          {overview && <BackupList overview={overview} />}
        </Sheet>
      </WithAside>
    </section>
  );
}

/**
 * The backups as a table, the newest few at first and “N ältere Sicherungen zeigen” below them; or a sentence when
 * there are none yet.
 */
function BackupList(props: { overview: BackupOverview }) {
  const { t } = useLingui();
  const [showsOlder, setShowsOlder] = useState(false);
  const backupRowsRef = useRef<HTMLTableSectionElement>(null);
  const { backups } = props.overview;
  if (backups.length === 0) {
    return (
      <p className={styles.noBackupsSentence}>
        <Trans>Noch keine Sicherungen. Die erste entsteht beim nächsten Schließen oder nach 30 Minuten Arbeit.</Trans>
      </p>
    );
  }
  const shownBackups = showsOlder ? backups : backups.slice(0, NEWEST_BACKUPS_SHOWN);
  const olderCount = backups.length - shownBackups.length;
  const showOlder = () => {
    // The button goes once the older rows are there; focus moves on to the first of them instead of to the page.
    flushSync(() => setShowsOlder(true));
    backupRowsRef.current?.children[NEWEST_BACKUPS_SHOWN]?.querySelector("button")?.focus();
  };
  return (
    <div className={styles.list}>
      <Table
        captionHidden
        stacksWhereNarrow
        caption={t({
          comment: "Backups: name of the table for screen readers",
          message: "Sicherungen, neueste zuerst",
        })}
      >
        <BackupListHeader />
        <tbody ref={backupRowsRef}>
          {shownBackups.map((backup) => (
            <BackupRow key={backup.path} backup={backup} />
          ))}
        </tbody>
      </Table>
      {olderCount > 0 && (
        <p>
          <LinkButton onClick={showOlder}>
            <Plural
              comment="Backups: button below the list that shows the older backups; # is how many there are"
              value={olderCount}
              one="# ältere Sicherung zeigen"
              other="# ältere Sicherungen zeigen"
            />
          </LinkButton>
        </p>
      )}
    </div>
  );
}

/** The head of the table of backups: when, why, the newest changes, how large, and the column of the buttons. */
function BackupListHeader() {
  return (
    <thead>
      <tr>
        <th>
          <Trans comment="Backups: column with the moment the backup was written">Stand vom</Trans>
        </th>
        <th>
          <Trans comment="Backups: column with the reason of the backup">Anlass</Trans>
        </th>
        <th>
          <Trans comment="Backups: column with the newest changes a backup holds, since the backup before it">
            Letzte Änderungen in diesem Stand
          </Trans>
        </th>
        <th data-align="end">
          <Trans comment="Backups: column with the size of the file">Größe</Trans>
        </th>
        <th>
          <span data-visually-hidden>
            <Trans comment="Backups: column with the button per row, for screen readers">Öffnen</Trans>
          </span>
        </th>
      </tr>
    </thead>
  );
}

/** One backup: when, why, its newest changes, how large, and the buttons that open it as a copy and show its file. */
function BackupRow(props: { backup: ListedBackup }) {
  const { i18n } = useLingui();
  const { backup } = props;
  return (
    <tr className={styles.backupRow}>
      <th scope="row" className={styles.createdAt}>
        <time dateTime={backup.createdAt}>{formatDateTime(backup.createdAt, i18n.locale)}</time>
      </th>
      <td>
        <Badge tone={backup.kind === "manual" ? "good" : "plain"}>{i18n._(BACKUP_REASON[backup.kind])}</Badge>
      </td>
      <td data-stacked="line" className={styles.changeSummary}>
        <BackupChangeSummarySentence changeSummary={backup.changeSummary} />
      </td>
      <td data-align="end" className={styles.size}>
        {formatBytes(backup.size, i18n.locale)}
      </td>
      <td data-align="end">
        {/* plain: the row's two buttons side by side */}
        <div className={styles.backupActions}>
          <BackupCopy backup={backup} />
          <ShowBackupInFolderButton backup={backup} />
        </div>
      </td>
    </tr>
  );
}

/** The button of a row that shows the backup's file in the file manager; a message says so if the file is gone. */
function ShowBackupInFolderButton({ backup }: { backup: ListedBackup }) {
  const { i18n } = useLingui();
  const platform = usePlatform();
  const showErrorToast = useErrorToast();
  return (
    <IconButton
      icon="folder"
      size="sm"
      label={i18n._(getShowInFolderLabel())}
      detail={formatDateTime(backup.createdAt, i18n.locale)}
      onClick={() => void platform.showInFolder(backup.path).catch(showErrorToast)}
    />
  );
}

/** The box beside the list: when Feldspur backs up, how many are kept, and in which folder they are stored. */
function BackupScheduleNote(props: { overview: BackupOverview }) {
  const { i18n } = useLingui();
  const { overview } = props;
  const keptCount = overview.keepAutomatic;
  const lastBackupDateTime = overview.lastAutomaticAt ? formatDateTime(overview.lastAutomaticAt, i18n.locale) : "";
  return (
    <Sheet quiet heading={<Trans comment="Heading of the note on how backups work">So sichert Feldspur</Trans>}>
      <div className={styles.backupSchedule}>
        <p>
          <Trans>
            Beim Öffnen, beim Schließen und alle 30 Minuten, wenn sich etwas geändert hat. Außerdem vor jeder Umstellung
            auf eine neue Feldspur-Version.
          </Trans>
        </p>
        <p>
          <Trans comment="Backups: {keptCount} is how many automatic backups are kept">
            Die letzten {keptCount} automatischen Sicherungen bleiben, von Hand angelegte immer.
          </Trans>
        </p>
        {overview.lastAutomaticAt && (
          <p className={styles.lastAutomaticBackup}>
            <Trans comment="Backups: {lastBackupDateTime}: date and time of the last automatic backup">
              Zuletzt automatisch gesichert: <time dateTime={overview.lastAutomaticAt}>{lastBackupDateTime}</time> Uhr
            </Trans>
          </p>
        )}
        <p className={styles.backupFolder}>
          <Icon name="folder" />
          {/* The visible line is the path alone; for screen readers it says what the path is. */}
          <span data-visually-hidden>
            <Trans comment="Backups: said before the path of the folder with the backups, for screen readers">
              Ordner der Sicherungen:
            </Trans>
          </span>{" "}
          <PathText path={overview.folder} />
        </p>
      </div>
    </Sheet>
  );
}

/** The list of backups and the calls that make one now and show their folder. */
function useBackups() {
  const { t } = useLingui();
  const platform = usePlatform();
  const queryClient = useQueryClient();
  const query = getBackupsQuery(platform);
  const { data: overview, error } = useQuery(query);
  const createBackupMutation = useMutation({
    mutationFn: () => platform.createBackup(),
    onSuccess: (backupPath) => {
      showToast({
        text: t({
          comment: "Message after a backup was written by hand; {backupPath}: path of the file",
          message: `Gesichert: ${backupPath}`,
        }),
      });
      return queryClient.invalidateQueries({ queryKey: query.queryKey, exact: true });
    },
  });
  const showBackupFolderMutation = useMutation({ mutationFn: () => platform.showBackupFolder() });
  return { overview, error, createBackupMutation, showBackupFolderMutation };
}
