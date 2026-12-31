/**
 * The dialog “Alle Einsätze ausgeben” (design screen `alle-ausgeben`): which sessions are exported, into which folder,
 * and how much that will be. It opens from the head of the overview; the run itself shows in the bar on the left.
 */
import type { MessageDescriptor } from "@lingui/core";
import { msg } from "@lingui/core/macro";
import { Plural, Trans, useLingui } from "@lingui/react/macro";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import type { ExportFolderReadiness, SessionInProjectExportOverview } from "../../../shared/api.ts";
import { ErrorNote } from "../../errors/index.ts";
import { formatBytes } from "../../i18n/index.ts";
import { getProjectExportOverviewQuery, usePlatform } from "../../platform/index.ts";
import { Button, Dialog, Field } from "../../ui/index.ts";
import { ExportFolderControl } from "../projectExportDefaults/ExportFolderControl.tsx";
import { isSessionChoosable, ProjectExportSessionRow } from "./ProjectExportSessionRow.tsx";
import { ProjectExportSummary } from "./ProjectExportSummary.tsx";
import { useIsExportRunning } from "./useIsExportRunning.ts";
import { useProjectExportDefaults } from "../projectExportDefaults/useProjectExportDefaults.ts";
import { useStartProjectExportFunction } from "./useStartProjectExportFunction.ts";
import styles from "./ProjectExportDialog.module.css";

/** What is wrong with the export folder on this computer; `null` where nothing is. */
const EXPORT_FOLDER_PROBLEM = {
  ready: null,
  missing: msg({
    comment: "Below the path of the export folder: it is not there (another computer, a drive is unplugged)",
    message: "Feldspur findet diesen Ordner nicht.",
  }),
  notWritable: msg({
    comment: "Below the path of the export folder",
    message: "In diesen Ordner kann Feldspur nicht schreiben.",
  }),
  // The field itself says that none is chosen; starting asks for one first, so this does not hold it up.
  notChosen: null,
} as const satisfies Record<ExportFolderReadiness, MessageDescriptor | null>;

/**
 * The dialog with all sessions of the project, those that need writing chosen from the start. Starting closes it.
 *
 * @param props.openWorkCountBySessionId How much is still open in each session, as its header counts it; a session
 *   missing here says nothing about it.
 */
// long-function: the dialog in one piece, its parts are components of their own; what is left is its frame.
export function ProjectExportDialog(props: {
  open: boolean;
  onClose: () => void;
  openWorkCountBySessionId: Readonly<Record<string, number>>;
}) {
  const { t } = useLingui();
  const platform = usePlatform();
  const startProjectExport = useStartProjectExportFunction();
  const isExportRunning = useIsExportRunning();
  const { data: overview, error } = useQuery({ ...getProjectExportOverviewQuery(platform), enabled: props.open });
  const { chosenSessions, chooseSession, resetChoice } = useSessionChoice(overview?.sessions ?? []);
  const chosenCount = chosenSessions.length;
  const hasExportFolderProblem =
    overview !== undefined && EXPORT_FOLDER_PROBLEM[overview.exportFolderReadiness] !== null;
  const leave = () => {
    resetChoice();
    props.onClose();
  };
  const start = () => {
    startProjectExport({ sessionIds: chosenSessions.map(({ sessionId }) => sessionId) });
    leave();
  };
  return (
    <Dialog
      className={styles.projectExportDialog}
      open={props.open}
      onClose={leave}
      size="list"
      title={t({ comment: "Heading of the dialog that exports all sessions", message: "Alle Einsätze ausgeben" })}
      description={
        /* plain: the `<p>` the dialog puts it in says what it is; this only draws it quieter */
        <span className={styles.lead}>
          <Trans>Angehakt ist, was neu geschrieben werden muss. Jeder Einsatz bekommt einen eigenen Unterordner.</Trans>
        </span>
      }
      actions={
        <>
          <ProjectExportSummary chosenSessions={chosenSessions} isExportRunning={isExportRunning} />
          <Button onClick={leave}>
            <Trans comment="Button that leaves a dialog without doing anything">Abbrechen</Trans>
          </Button>
          <Button
            variant="primary"
            disabled={chosenCount === 0 || hasExportFolderProblem || isExportRunning}
            onClick={start}
          >
            <Plural
              comment="Main button of the dialog that exports all sessions: starts with the chosen ones"
              value={chosenCount}
              _0="Einsätze ausgeben"
              one="Einen Einsatz ausgeben"
              other="# Einsätze ausgeben"
            />
          </Button>
        </>
      }
    >
      {error && <ErrorNote error={error} />}
      <ul>
        {overview?.sessions.map((session) => (
          <ProjectExportSessionRow
            key={session.sessionId}
            session={session}
            isChosen={chosenSessions.includes(session)}
            openWorkCount={props.openWorkCountBySessionId[session.sessionId] ?? 0}
            onChosenChange={(isChosen) => chooseSession(session.sessionId, isChosen)}
          />
        ))}
      </ul>
      <DeletedFilesNote chosenSessions={chosenSessions} />
      {overview && (
        <ExportFolderSection
          exportFolder={overview.exportFolder}
          exportFolderReadiness={overview.exportFolderReadiness}
        />
      )}
    </Dialog>
  );
}

/** That the export deletes files the defaults no longer include, and how much; in which sessions say their rows. Nothing while it deletes nothing. */
function DeletedFilesNote(props: { chosenSessions: readonly SessionInProjectExportOverview[] }) {
  const { i18n } = useLingui();
  const sizesBytes = props.chosenSessions.flatMap(({ deletedSizeBytes }) => deletedSizeBytes ?? []);
  if (sizesBytes.length === 0) return null;
  const deletedSize = formatBytes(
    sizesBytes.reduce((byteSum, bytes) => byteSum + bytes, 0),
    i18n.locale,
  );
  return (
    <p className={styles.deletedFilesNote}>
      <Trans comment="Dialog that exports all sessions: files of an earlier export whose tick was taken away in the defaults are deleted, never sessions; {deletedSize}: like “2,1 GB”">
        Aus den Ordnern der Einsätze löscht Feldspur die Dateien, die in den Vorgaben kein Häkchen mehr haben (
        {deletedSize}).
      </Trans>
    </p>
  );
}

/** The export folder with its button, and what holds for every session. */
function ExportFolderSection(props: { exportFolder: string | null; exportFolderReadiness: ExportFolderReadiness }) {
  const { i18n } = useLingui();
  const { error, isChanging, chooseExportFolder } = useProjectExportDefaults();
  const exportFolderProblem = EXPORT_FOLDER_PROBLEM[props.exportFolderReadiness];
  return (
    <section className={styles.exportFolderSection}>
      <Field
        label={
          /* plain: the `<label>` the field puts it in says what it is; this only draws it quieter */
          <span className={styles.exportFolderLabel}>
            <Trans comment="Dialog that exports all sessions: label of the export folder">Ausgabeordner</Trans>
          </span>
        }
        error={exportFolderProblem && i18n._(exportFolderProblem)}
      >
        <ExportFolderControl
          place="dialog"
          exportFolder={props.exportFolder}
          isChanging={isChanging}
          onChoose={chooseExportFolder}
        />
      </Field>
      {error && <ErrorNote error={error} />}
      <p className={styles.note}>
        <Trans>
          Es gelten die Vorgaben des Projekts. Offene Punkte halten nichts auf, sie stehen im Begleitprotokoll.
        </Trans>
      </p>
    </section>
  );
}

/**
 * Which sessions are exported: all that can be, until the person takes one out.
 *
 * @returns `chosenSessions`; `chooseSession(sessionId, isChosen)`; `resetChoice()`, for when the dialog closes.
 */
function useSessionChoice(sessions: readonly SessionInProjectExportOverview[]) {
  // Sessions the person took out (ids).
  const [skippedSessionIds, setSkippedSessionIds] = useState<ReadonlySet<string>>(new Set());
  return {
    chosenSessions: sessions.filter(
      (session) => isSessionChoosable(session) && !skippedSessionIds.has(session.sessionId),
    ),
    chooseSession: (sessionId: string, isChosen: boolean) =>
      setSkippedSessionIds(
        isChosen
          ? new Set([...skippedSessionIds].filter((skippedSessionId) => skippedSessionId !== sessionId))
          : new Set([...skippedSessionIds, sessionId]),
      ),
    resetChoice: () => setSkippedSessionIds(new Set()),
  };
}
