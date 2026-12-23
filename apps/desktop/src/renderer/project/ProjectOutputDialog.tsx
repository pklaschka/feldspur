/**
 * The dialog “Alle Einsätze ausgeben” (design screen `alle-ausgeben`): which sessions are exported, into which folder,
 * and how much that will be. It opens from the head of the overview; the run itself shows in the bar on the left.
 */
import type { MessageDescriptor } from "@lingui/core";
import { msg } from "@lingui/core/macro";
import { Plural, Trans, useLingui } from "@lingui/react/macro";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import type { OutputDirState, ProjectOutputSession } from "../../shared/api.ts";
import { ErrorNote } from "../errors/index.ts";
import { getProjectOutputOverviewQuery, usePlatform } from "../platform/index.ts";
import { Button, Dialog, Field } from "../ui/index.ts";
import { OutputDirControl } from "./OutputDirControl.tsx";
import { ProjectOutputSessionRow } from "./ProjectOutputSessionRow.tsx";
import { ProjectOutputSummary } from "./ProjectOutputSummary.tsx";
import { useExportDefaults } from "./useExportDefaults.ts";
import { useIsOutputRunning, useStartProjectOutput } from "./useProjectOutput.ts";
import styles from "./ProjectOutputDialog.module.css";

/** What is wrong with the output folder on this computer; `null` where nothing is. */
const OUTPUT_DIR_PROBLEM = {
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
} as const satisfies Record<OutputDirState, MessageDescriptor | null>;

/** Whether a session has something new to write, so that it can be chosen and is from the start. */
const isChoosable = ({ exportState }: ProjectOutputSession) => exportState === "never" || exportState === "stale";

/**
 * Which sessions are exported: all that can be, until the person takes one out.
 *
 * @returns `chosenSessions`; `chooseSession(sessionId, isChosen)`; `resetChoice()`, for when the dialog closes.
 */
function useSessionChoice(sessions: readonly ProjectOutputSession[]) {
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
export function ProjectOutputDialog(props: {
  open: boolean;
  onClose: () => void;
  openWorkCountBySessionId: Readonly<Record<string, number>>;
}) {
  const { t } = useLingui();
  const platform = usePlatform();
  const startProjectOutput = useStartProjectOutput();
  const isOutputRunning = useIsOutputRunning();
  const { data: overview, error } = useQuery({ ...getProjectOutputOverviewQuery(platform), enabled: props.open });
  const { chosenSessions, chooseSession, resetChoice } = useSessionChoice(overview?.sessions ?? []);
  const chosenCount = chosenSessions.length;
  const leave = () => {
    resetChoice();
    props.onClose();
  };
  const start = () => {
    startProjectOutput(chosenSessions.map(({ sessionId }) => sessionId));
    leave();
  };
  return (
    <Dialog
      open={props.open}
      onClose={leave}
      size="wide"
      title={t({ comment: "Heading of the dialog that exports all sessions", message: "Alle Einsätze ausgeben" })}
      description={
        <span className={styles.lead}>
          <Trans>Angehakt ist, was neu geschrieben werden muss. Jeder Einsatz bekommt einen eigenen Unterordner.</Trans>
        </span>
      }
      actions={
        <>
          <ProjectOutputSummary chosenSessions={chosenSessions} isOutputRunning={isOutputRunning} />
          <Button onClick={leave}>
            <Trans comment="Button that leaves a dialog without doing anything">Abbrechen</Trans>
          </Button>
          <Button variant="primary" disabled={chosenCount === 0 || isOutputRunning} onClick={start}>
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
      <div className={styles.projectOutputDialog}>
        {error && <ErrorNote error={error} />}
        <ul>
          {overview?.sessions.map((session) => (
            <ProjectOutputSessionRow
              key={session.sessionId}
              session={session}
              isChosen={chosenSessions.includes(session)}
              openWorkCount={props.openWorkCountBySessionId[session.sessionId] ?? 0}
              onChosenChange={(isChosen) => chooseSession(session.sessionId, isChosen)}
            />
          ))}
        </ul>
        {overview && <OutputDirSection outputDir={overview.outputDir} outputDirState={overview.outputDirState} />}
      </div>
    </Dialog>
  );
}

/** The output folder with its button, and what holds for every session. */
function OutputDirSection(props: { outputDir: string | null; outputDirState: OutputDirState }) {
  const { i18n } = useLingui();
  const { error, isChanging, chooseOutputDir } = useExportDefaults();
  const outputDirProblem = OUTPUT_DIR_PROBLEM[props.outputDirState];
  return (
    <section className={styles.outputDirSection}>
      <Field
        label={
          <span className={styles.outputDirLabel}>
            <Trans comment="Dialog that exports all sessions: label of the output folder">Ausgabeordner</Trans>
          </span>
        }
        error={outputDirProblem && i18n._(outputDirProblem)}
      >
        <OutputDirControl
          place="dialog"
          outputDir={props.outputDir}
          isChanging={isChanging}
          onChoose={chooseOutputDir}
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
