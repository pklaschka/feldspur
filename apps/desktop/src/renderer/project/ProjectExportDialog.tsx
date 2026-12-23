/**
 * The dialog “Alle Einsätze ausgeben” (design screen `alle-ausgeben`): which sessions are exported, into which folder,
 * and how much that will be. It opens from the head of the overview; the run itself shows in the bar on the left.
 */
import type { MessageDescriptor } from "@lingui/core";
import { msg } from "@lingui/core/macro";
import { Plural, Trans, useLingui } from "@lingui/react/macro";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import type { ExportDirState, ProjectExportOverviewSession } from "../../shared/api.ts";
import { ErrorNote } from "../errors/index.ts";
import { getProjectExportOverviewQuery, usePlatform } from "../platform/index.ts";
import { Button, Dialog, Field } from "../ui/index.ts";
import { ExportDirControl } from "./ExportDirControl.tsx";
import { ProjectExportSessionRow } from "./ProjectExportSessionRow.tsx";
import { ProjectExportSummary } from "./ProjectExportSummary.tsx";
import { useProjectExportDefaults } from "./useProjectExportDefaults.ts";
import { useIsExportRunning, useStartProjectExport } from "./useProjectExport.ts";
import styles from "./ProjectExportDialog.module.css";

/** What is wrong with the export folder on this computer; `null` where nothing is. */
const EXPORT_DIR_PROBLEM = {
  ready: null,
  missing: msg({
    comment: "Below the path of the output folder: it is not there (another computer, a drive is unplugged)",
    message: "Feldspur findet diesen Ordner nicht.",
  }),
  notWritable: msg({
    comment: "Below the path of the output folder",
    message: "In diesen Ordner kann Feldspur nicht schreiben.",
  }),
  // The field itself says that none is chosen; starting asks for one first.
  notChosen: null,
} as const satisfies Record<ExportDirState, MessageDescriptor | null>;

/** Whether a session has something new to write, so that it can be chosen and is from the start. */
const isChoosable = ({ exportState }: ProjectExportOverviewSession) =>
  exportState === "never" || exportState === "stale";

/**
 * Which sessions are exported: all that can be, until the person takes one out.
 *
 * @returns `chosenSessions`; `chooseSession(sessionId, isChosen)`; `resetChoice()`, for when the dialog closes.
 */
function useSessionChoice(sessions: readonly ProjectExportOverviewSession[]) {
  // Sessions the person took out (ids).
  const [skippedSessionIds, setSkippedSessionIds] = useState<ReadonlySet<string>>(new Set());
  return {
    chosenSessions: sessions.filter((session) => isChoosable(session) && !skippedSessionIds.has(session.sessionId)),
    chooseSession: (sessionId: string, isChosen: boolean) =>
      setSkippedSessionIds(
        isChosen
          ? new Set([...skippedSessionIds].filter((skippedSessionId) => skippedSessionId !== sessionId))
          : new Set([...skippedSessionIds, sessionId]),
      ),
    resetChoice: () => setSkippedSessionIds(new Set()),
  };
}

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
  const startProjectExport = useStartProjectExport();
  const isExportRunning = useIsExportRunning();
  const { data: overview, error } = useQuery({ ...getProjectExportOverviewQuery(platform), enabled: props.open });
  const { chosenSessions, chooseSession, resetChoice } = useSessionChoice(overview?.sessions ?? []);
  const chosenCount = chosenSessions.length;
  const leave = () => {
    resetChoice();
    props.onClose();
  };
  const start = () => {
    startProjectExport(chosenSessions.map(({ sessionId }) => sessionId));
    leave();
  };
  return (
    <Dialog
      open={props.open}
      onClose={leave}
      size="list"
      title={t({ comment: "Heading of the dialog that exports all sessions", message: "Alle Einsätze ausgeben" })}
      description={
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
          <Button variant="primary" disabled={chosenCount === 0 || isExportRunning} onClick={start}>
            <Plural
              comment="Main button of the dialog that exports all sessions: starts with the chosen ones"
              value={chosenCount}
              one="# Einsatz ausgeben"
              other="# Einsätze ausgeben"
            />
          </Button>
        </>
      }
    >
      <div className={styles.projectExportDialog}>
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
        {overview && <ExportDirSection exportDir={overview.exportDir} exportDirState={overview.exportDirState} />}
      </div>
    </Dialog>
  );
}

/** The export folder with its button, and what holds for every session. */
function ExportDirSection(props: { exportDir: string | null; exportDirState: ExportDirState }) {
  const { i18n } = useLingui();
  const { error, isChanging, chooseExportDir } = useProjectExportDefaults();
  const exportDirProblem = EXPORT_DIR_PROBLEM[props.exportDirState];
  return (
    <section className={styles.exportDirSection}>
      <Field
        label={
          <span className={styles.exportDirLabel}>
            <Trans comment="Dialog that exports all sessions: label of the output folder">Ausgabeordner</Trans>
          </span>
        }
        error={exportDirProblem && i18n._(exportDirProblem)}
      >
        <ExportDirControl
          place="dialog"
          exportDir={props.exportDir}
          isChanging={isChanging}
          onChoose={chooseExportDir}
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
