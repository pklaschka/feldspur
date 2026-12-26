/**
 * How “Alle Einsätze ausgeben” ended, as a dialog over the overview: what became of each session, and the ways into the
 * folder. The other pages say it with a message that leads here (`useProjectExportMessage.ts`).
 */
import { restoreFromWire, type WireError } from "@feldspur/core/errors";
import { Trans, useLingui } from "@lingui/react/macro";
import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import type { ProjectExportOutcome } from "../../shared/api.ts";
import { shortenHomeFolder } from "../../shared/folder.ts";
import { ErrorNote } from "../errors/index.ts";
import { EXPORT_FOLDER_GONE_TEXT } from "../i18n/index.ts";
import { usePlatform } from "../platform/index.ts";
import { Button, Dialog, Note } from "../ui/index.ts";
import { ProjectExportOutcomeRow } from "./ProjectExportOutcomeRow.tsx";
import { getProjectExportOutcomeTitle, isNotBegun } from "./projectExportTexts.ts";
import { useIsExportRunning } from "./useIsExportRunning.ts";
import { useProjectExportDefaults } from "./useProjectExportDefaults.ts";
import { useProjectExportOutcome } from "./useProjectExportOutcome.ts";
import { useStartProjectExportFunction } from "./useStartProjectExportFunction.ts";
import styles from "./ProjectExportOutcomeDialog.module.css";

/** Start of the name of the readme among the files the export wrote on top of the sessions' folders. */
const README_NAME_START = "LIESMICH";

/**
 * Shows itself as soon as an export of all sessions has ended and until it is closed; then the main process forgets how
 * the export ended. Takes no props.
 */
export function ProjectExportOutcomeDialog() {
  const { projectExportOutcome, dismissOutcome } = useProjectExportOutcome();
  // While the dialog closes, it still shows what it was about.
  const [lastOutcome, setLastOutcome] = useState(projectExportOutcome);
  if (projectExportOutcome && projectExportOutcome !== lastOutcome) setLastOutcome(projectExportOutcome);
  const shownOutcome = projectExportOutcome ?? lastOutcome;
  if (!shownOutcome) return null;
  return (
    <OutcomeDialog open={projectExportOutcome !== null} projectExportOutcome={shownOutcome} onClose={dismissOutcome} />
  );
}

/**
 * The dialog itself, for a result that is there. “Erneut ausgeben” and “Trotzdem ausgeben” start another export of the
 * same sessions, which closes the dialog; those that lie in the folder in their current state stay untouched.
 */
function OutcomeDialog(props: { open: boolean; projectExportOutcome: ProjectExportOutcome; onClose: () => void }) {
  const { i18n } = useLingui();
  const { projectExportOutcome } = props;
  const { exportFolderError, sessions } = projectExportOutcome;
  const folderLinks = useFolderLinks();
  const startProjectExport = useStartProjectExportFunction();
  const isExportRunning = useIsExportRunning();
  const sessionIds = sessions.map(({ sessionId }) => sessionId);
  return (
    <Dialog
      open={props.open}
      onClose={props.onClose}
      size="list"
      title={i18n._(getProjectExportOutcomeTitle(projectExportOutcome))}
      actions={
        <OutcomeActions
          projectExportOutcome={projectExportOutcome}
          folderLinks={folderLinks}
          isExportRunning={isExportRunning}
          onExportAgain={() => startProjectExport({ sessionIds })}
          onClose={props.onClose}
        />
      }
    >
      <div className={styles.projectExportOutcomeDialog}>
        {exportFolderError && (
          <ExportFolderErrorSection
            exportFolderError={exportFolderError}
            onShowPathToFix={projectExportOutcome.pathToFix === null ? null : folderLinks.showPathToFix}
          />
        )}
        {!isNotBegun(projectExportOutcome) && (
          <ul>
            {sessions.map((session) => (
              <ProjectExportOutcomeRow
                key={session.sessionId}
                session={session}
                isExportRunning={isExportRunning}
                onExportAnyway={() =>
                  startProjectExport({ sessionIds, acceptOriginalsSessionIds: [session.sessionId] })
                }
              />
            ))}
          </ul>
        )}
        <ReadmeNote projectExportOutcome={projectExportOutcome} />
        <FolderLinksNotes folderLinks={folderLinks} />
      </div>
    </Dialog>
  );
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
      {folderLinks.isFolderMissing && (
        <Note tone="warn" role="status">
          {t(EXPORT_FOLDER_GONE_TEXT)}
        </Note>
      )}
      {folderLinks.error && <ErrorNote error={folderLinks.error} />}
    </>
  );
}

/**
 * Why the export folder could not be used, with “Im Ordner zeigen” where something in it is in the way, and
 * “Ausgabeordner ändern…”; once another one is chosen, its path instead. What fails there is said here, since messages
 * wait while a dialog is open.
 *
 * @param props.onShowPathToFix Shows what is in the way; `null`: there is nothing to show.
 */
function ExportFolderErrorSection(props: { exportFolderError: WireError; onShowPathToFix: (() => void) | null }) {
  const { projectExportDefaults, savedAt, error, isChanging, chooseExportFolder } = useProjectExportDefaults();
  const newExportFolder = savedAt > 0 ? projectExportDefaults?.exportFolder : null;
  const shownExportFolder = newExportFolder && shortenHomeFolder(newExportFolder);
  return (
    <>
      {!shownExportFolder && <ErrorNote error={restoreFromWire(props.exportFolderError)} />}
      <output>
        {shownExportFolder && (
          <Trans comment="Result of exporting all sessions, after another export folder was chosen; {shownExportFolder}: its path">
            Der Ausgabeordner ist jetzt {shownExportFolder}.
          </Trans>
        )}
      </output>
      {error && <ErrorNote error={error} />}
      <div className={styles.exportFolderErrorActions}>
        {!shownExportFolder && props.onShowPathToFix && (
          <Button icon="folder" onClick={props.onShowPathToFix}>
            <Trans comment="Button in the result of exporting all sessions: shows the file that is in the way in the system's file manager">
              Im Ordner zeigen
            </Trans>
          </Button>
        )}
        <Button icon="folder" disabled={isChanging} onClick={chooseExportFolder}>
          <Trans comment="Button in the result of exporting all sessions when the export folder could not be used: asks for another one">
            Ausgabeordner ändern…
          </Trans>
        </Button>
      </div>
    </>
  );
}

/** The buttons at the foot: into the folder, once more while something is missing, and “Schließen”. */
function OutcomeActions(props: {
  projectExportOutcome: ProjectExportOutcome;
  folderLinks: ReturnType<typeof useFolderLinks>;
  isExportRunning: boolean;
  onExportAgain: () => void;
  onClose: () => void;
}) {
  const { projectExportOutcome, folderLinks } = props;
  return (
    <>
      {!isNotBegun(projectExportOutcome) && (
        <Button icon="folder" onClick={folderLinks.showFolder}>
          <Trans comment="Button that shows the export folder in the file manager">Ordner zeigen</Trans>
        </Button>
      )}
      {isReadmeWritten(projectExportOutcome) && (
        <Button onClick={folderLinks.openReadme}>
          <Trans comment="Button that opens the readme of the exported project in the browser">LIESMICH öffnen</Trans>
        </Button>
      )}
      {!projectExportOutcome.isComplete && (
        <Button disabled={props.isExportRunning} onClick={props.onExportAgain}>
          <Trans comment="Button in the result of exporting all sessions: exports once more what is not finished">
            Erneut ausgeben
          </Trans>
        </Button>
      )}
      <Button variant="primary" data-autofocus onClick={props.onClose}>
        <Trans comment="Button that closes the dialog on how an export ended">Schließen</Trans>
      </Button>
    </>
  );
}

/** What stands below the sessions about the readme they share; nothing where the folder's error says it already. */
function ReadmeNote(props: { projectExportOutcome: ProjectExportOutcome }) {
  const { projectExportOutcome } = props;
  if (projectExportOutcome.exportFolderError) return null;
  if (!isReadmeWritten(projectExportOutcome) && projectExportOutcome.isComplete) return null;
  return (
    <p className={styles.readmeNote}>
      {isReadmeWritten(projectExportOutcome) ? (
        <Trans>Die gemeinsame LIESMICH beschreibt alle Einsätze im Ordner.</Trans>
      ) : (
        <Trans>Die gemeinsame LIESMICH fehlt, bis alle gewählten Einsätze im Ordner stehen.</Trans>
      )}
    </p>
  );
}

/** The ways into the folder. What fails there is said in the dialog, since messages wait while a dialog is open. */
function useFolderLinks() {
  const platform = usePlatform();
  const showFolderMutation = useMutation({ mutationFn: () => platform.showProjectExportFolder() });
  const openReadmeMutation = useMutation({ mutationFn: () => platform.openProjectReadme() });
  const showPathToFixMutation = useMutation({ mutationFn: () => platform.showPathToFix(null) });
  return {
    showFolder: () => showFolderMutation.mutate(),
    openReadme: () => openReadmeMutation.mutate(),
    /** Shows what is in the way of the export in the file manager, marked in its folder. */
    showPathToFix: () => showPathToFixMutation.mutate(),
    /** “LIESMICH öffnen” found no file: it was moved or deleted since the export. */
    isReadmeMissing: openReadmeMutation.data === false,
    /** “Ordner zeigen” or “Im Ordner zeigen” opened no folder: it was moved or deleted since the export. */
    isFolderMissing: showFolderMutation.data === false || showPathToFixMutation.data === false,
    error: showFolderMutation.error ?? openReadmeMutation.error ?? showPathToFixMutation.error,
  };
}

/** Whether this export wrote the readme that describes all sessions. */
function isReadmeWritten({ files }: ProjectExportOutcome) {
  return files.some((fileName) => fileName.startsWith(README_NAME_START));
}
