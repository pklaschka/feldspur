/**
 * How “Alle Einsätze ausgeben” ended, as a dialog over the overview: what became of each session, and the ways into the
 * folder. The other pages say it with a message that leads here (`useProjectExportMessage.ts`).
 */
import { Trans, useLingui } from "@lingui/react/macro";
import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import type { ProjectExportOutcome } from "../../shared/api.ts";
import { ErrorNote } from "../errors/index.ts";
import { EXPORT_DIR_GONE_TEXT } from "../i18n/index.ts";
import { usePlatform } from "../platform/index.ts";
import { Button, Dialog, Note } from "../ui/index.ts";
import { ProjectExportOutcomeRow } from "./ProjectExportOutcomeRow.tsx";
import { getProjectExportOutcomeTitle } from "./projectExportTexts.ts";
import { useProjectExportOutcome } from "./useProjectExport.ts";
import styles from "./ProjectExportOutcomeDialog.module.css";

/** Start of the name of the readme among the files the export wrote on top of the sessions' folders. */
const README_NAME_START = "LIESMICH";

/**
 * Shows itself as soon as an export of all sessions has ended and until it is closed; then the main process forgets how
 * the export ended. Takes no props.
 */
export function ProjectExportOutcomeDialog() {
  const { projectExportOutcome, dismiss } = useProjectExportOutcome();
  // While the dialog closes, it still shows what it was about.
  const [lastResult, setLastResult] = useState(projectExportOutcome);
  if (projectExportOutcome && projectExportOutcome !== lastResult) setLastResult(projectExportOutcome);
  const shownResult = projectExportOutcome ?? lastResult;
  if (!shownResult) return null;
  return <OutcomeDialog open={projectExportOutcome !== null} projectExportOutcome={shownResult} onClose={dismiss} />;
}

/** The ways into the folder. What fails there is said in the dialog, since messages wait while a dialog is open. */
function useFolderLinks() {
  const platform = usePlatform();
  const showDirMutation = useMutation({ mutationFn: () => platform.showProjectExportDir() });
  const openReadmeMutation = useMutation({ mutationFn: () => platform.openProjectReadme() });
  return {
    showDir: () => showDirMutation.mutate(),
    openReadme: () => openReadmeMutation.mutate(),
    /** “LIESMICH öffnen” found no file: it was moved or deleted since the export. */
    isReadmeMissing: openReadmeMutation.data === false,
    /** “Ordner zeigen” did not open the folder: it was moved or deleted since the export. */
    isDirMissing: showDirMutation.data === false,
    error: showDirMutation.error ?? openReadmeMutation.error,
  };
}

/** What did not work with the ways into the folder; nothing while all did. */
function FolderLinksNotes(props: { folderLinks: ReturnType<typeof useFolderLinks> }) {
  const { t } = useLingui();
  const { folderLinks } = props;
  return (
    <>
      {folderLinks.isReadmeMissing && (
        <Note tone="warn" role="status">
          <Trans comment="After “LIESMICH öffnen”: the file was moved or deleted since the export">
            Die LIESMICH liegt nicht mehr im Ausgabeordner.
          </Trans>
        </Note>
      )}
      {folderLinks.isDirMissing && (
        <Note tone="warn" role="status">
          {t(EXPORT_DIR_GONE_TEXT)}
        </Note>
      )}
      {folderLinks.error && <ErrorNote error={folderLinks.error} />}
    </>
  );
}

/** The dialog itself, for a result that is there. */
function OutcomeDialog(props: { open: boolean; projectExportOutcome: ProjectExportOutcome; onClose: () => void }) {
  const { i18n } = useLingui();
  const { projectExportOutcome } = props;
  const folderLinks = useFolderLinks();
  const isReadmeWritten = projectExportOutcome.files.some((fileName) => fileName.startsWith(README_NAME_START));
  return (
    <Dialog
      open={props.open}
      onClose={props.onClose}
      size="list"
      title={i18n._(getProjectExportOutcomeTitle(projectExportOutcome))}
      actions={
        <>
          <Button icon="folder" onClick={folderLinks.showDir}>
            <Trans comment="Button that shows the export folder in the file manager">Ordner zeigen</Trans>
          </Button>
          {isReadmeWritten && (
            <Button onClick={folderLinks.openReadme}>
              <Trans comment="Button that opens the readme of the exported project in the browser">
                LIESMICH öffnen
              </Trans>
            </Button>
          )}
          <Button variant="primary" data-autofocus onClick={props.onClose}>
            <Trans comment="Button that closes the dialog on how an export ended">Schließen</Trans>
          </Button>
        </>
      }
    >
      <div className={styles.projectExportOutcomeDialog}>
        <ul>
          {projectExportOutcome.sessions.map((session) => (
            <ProjectExportOutcomeRow key={session.sessionId} session={session} />
          ))}
        </ul>
        {(isReadmeWritten || !projectExportOutcome.complete) && (
          <p className={styles.readmeNote}>
            {isReadmeWritten ? (
              <Trans>Die gemeinsame LIESMICH beschreibt alle Einsätze im Ordner.</Trans>
            ) : (
              <Trans>Die gemeinsame LIESMICH fehlt, bis alle gewählten Einsätze im Ordner stehen.</Trans>
            )}
          </p>
        )}
        <FolderLinksNotes folderLinks={folderLinks} />
      </div>
    </Dialog>
  );
}
