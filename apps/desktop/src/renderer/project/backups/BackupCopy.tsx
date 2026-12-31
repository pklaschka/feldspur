/**
 * Opening a backup as a copy (design screen `projekt-sicherung-kopie`): the row's button and the sheet it opens, which
 * says what happens, where the copy goes and lets that place be changed before the copy opens.
 */
import { Trans, useLingui } from "@lingui/react/macro";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useId, useRef, useState } from "react";
import type { BackupCopyRequest, ListedBackup } from "../../../shared/api/index.ts";
import { ErrorNote } from "../../errors/index.ts";
import { formatDateTime } from "../../i18n/index.ts";
import { getRecentProjectsQuery, PROJECT_SWITCH_META, setProject, usePlatform } from "../../platform/index.ts";
import { Button, Field, LinkButton, TextInput } from "../../ui/index.ts";
import styles from "./BackupCopy.module.css";
import { getInvokerProps } from "../../ui/index.ts";

/**
 * A backup row's button “Als Kopie öffnen”, which reads as a link (it stays a button, since it opens something on
 * this page), and the sheet it opens below the row: what opening a copy means, where the copy goes (“Speicherort
 * ändern…” asks the system's save dialog), “Abbrechen” and “Kopie öffnen”. The sheet is a `<dialog popover="auto">`
 * anchored at the button: opening moves the focus onto the sheet, Esc or a click elsewhere closes it, and focus returns
 * to the button.
 */
export function BackupCopy(props: { backup: ListedBackup }) {
  const { i18n, t } = useLingui();
  const sheetId = useId();
  const sheetRef = useRef<HTMLDialogElement>(null);
  const backupDateTime = formatDateTime(props.backup.createdAt, i18n.locale);
  return (
    <>
      <LinkButton
        className={styles.openButton}
        {...getInvokerProps(sheetId, "show-popover")}
        aria-label={t({
          comment:
            "Backups: name of the button of one row; {backupDateTime}: date and time of the backup. Must contain the button's visible text “Als Kopie öffnen” as it is translated",
          message: `Sicherung vom ${backupDateTime} Uhr als Kopie öffnen`,
        })}
      >
        <Trans comment="Backups: button of one row; a sheet asks where the copy goes">Als Kopie öffnen</Trans>
      </LinkButton>
      <dialog
        id={sheetId}
        ref={sheetRef}
        popover="auto"
        tabIndex={-1}
        aria-labelledby={`${sheetId}-heading`}
        className={styles.backupCopy}
        // Into the sheet on opening, as with the other sheets (`Legend`, `DeviceClockHelp`): a screen reader names it,
        // reads what opening a copy means, and Tab goes on inside. A popover takes no focus by itself.
        onToggle={(event) => {
          if (event.newState === "open") sheetRef.current?.focus();
        }}
      >
        <BackupCopyForm
          backup={props.backup}
          headingId={`${sheetId}-heading`}
          backupDateTime={backupDateTime}
          onCancel={() => sheetRef.current?.hidePopover()}
        />
      </dialog>
    </>
  );
}

/**
 * The content of the sheet: what opening means, the place of the copy and the buttons. It starts at the suggested
 * place; a place chosen with “Speicherort ändern…” stays while the page is open, also when the sheet closes.
 */
function BackupCopyForm(props: {
  backup: ListedBackup;
  headingId: string;
  backupDateTime: string;
  onCancel: () => void;
}) {
  const platform = usePlatform();
  const openCopyMutation = useOpenBackupCopyMutation();
  const [copyPath, setCopyPath] = useState(props.backup.copyPath);
  const chooseCopyPathMutation = useMutation({
    mutationFn: () => platform.chooseBackupCopyPath(copyPath),
    // A cancelled dialog returns null; then the place stays.
    onSuccess: (chosenPath) => chosenPath && setCopyPath(chosenPath),
  });
  const backupDateTime = props.backupDateTime;
  const shownError = openCopyMutation.error ?? chooseCopyPathMutation.error;
  return (
    <>
      <h2 id={props.headingId} className={styles.heading}>
        <Trans comment="Backups: heading of the sheet that opens a backup as a copy; {backupDateTime}: date and time of the backup">
          Sicherung vom <time dateTime={props.backup.createdAt}>{backupDateTime}</time> Uhr öffnen
        </Trans>
      </h2>
      <p className={styles.copyExplanation}>
        <Trans>
          Feldspur legt eine Kopie an und öffnet sie an Stelle deines Projekts. Dein Projekt bleibt unverändert und
          steht weiter unter „Zuletzt geöffnet“. Willst du bei diesem Stand weitermachen, arbeite in der Kopie weiter.
        </Trans>
      </p>
      <Field
        label={<Trans comment="Backups: label of the path where the copy is saved">Kopie speichern als</Trans>}
        hint={<Trans>Die Originaldateien werden nicht kopiert. Die Kopie findet sie am selben Ort.</Trans>}
      >
        <TextInput readOnly value={copyPath} />
      </Field>
      {shownError && <ErrorNote error={shownError} />}
      <div className={styles.actions}>
        <Button size="sm" disabled={chooseCopyPathMutation.isPending} onClick={() => chooseCopyPathMutation.mutate()}>
          <Trans comment="Backups: button that asks with the system's save dialog where the copy goes">
            Speicherort ändern…
          </Trans>
        </Button>
        <Button size="sm" className={styles.cancel} onClick={props.onCancel}>
          <Trans comment="Button that leaves a dialog without doing anything">Abbrechen</Trans>
        </Button>
        <Button
          size="sm"
          variant="primary"
          disabled={openCopyMutation.isPending}
          onClick={() => openCopyMutation.mutate({ backupPath: props.backup.path, copyPath })}
        >
          <Trans comment="Backups: button that copies the backup and opens the copy">Kopie öffnen</Trans>
        </Button>
      </div>
    </>
  );
}

/**
 * The call that opens a backup as a copy; the copy then becomes the open project and joins the recent list. Without a
 * request the main process asks for the backup and the copy's place with the system's dialogs.
 *
 * @returns A mutation that resolves to the opened copy, or to null if a dialog was cancelled.
 */
function useOpenBackupCopyMutation() {
  const platform = usePlatform();
  const queryClient = useQueryClient();
  return useMutation({
    meta: PROJECT_SWITCH_META,
    mutationFn: (request: BackupCopyRequest | undefined) => platform.openBackupCopy(request),
    onSuccess: (project) => {
      if (!project) return;
      setProject(queryClient, project);
      void queryClient.invalidateQueries({ queryKey: getRecentProjectsQuery(platform).queryKey });
    },
  });
}
