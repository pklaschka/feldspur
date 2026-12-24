import { isExportFileInFolder } from "@feldspur/media/export-files";
import { Plural, Trans, useLingui } from "@lingui/react/macro";
import type { Ref } from "react";
import type { ExportProgress, ExportRun } from "../../../../shared/api.ts";
import { formatBytes } from "../../../i18n/index.ts";
import { CommandButton, Progress } from "../../../ui/index.ts";
import { EXPORT_COMMANDS } from "../commands.ts";
import { EXPORT_STEP_TEXT } from "../exportStepText.ts";
import { formatEstimatedMinutes } from "../exportTexts.ts";
import { StatusCard, StatusCardNote } from "./StatusCard.tsx";
import styles from "./RunningCard.module.css";

/** Below the bar: how many files lie in the folder; before writing, the running step with its count. */
function RunningCount(props: { exportProgress: ExportProgress | null }) {
  const { i18n, t } = useLingui();
  const { exportProgress } = props;
  if (!exportProgress) return null;
  const { step, done, total, exportFiles } = exportProgress;
  if (exportFiles === null) {
    const stepName = t(EXPORT_STEP_TEXT[step]);
    const countsBytes = step === "originalsCheck";
    const doneText = countsBytes ? formatBytes(done, i18n.locale) : String(done);
    const totalText = countsBytes ? formatBytes(total, i18n.locale) : String(total);
    return (
      <Trans comment="Room “Ausgabe”, card “Ausgabe läuft”, before files are written; {stepName}: like “Originale prüfen”; {doneText}, {totalText}: sizes or counts">
        {stepName}: {doneText} von {totalText}
      </Trans>
    );
  }
  const fileCount = exportFiles.length;
  const fileInFolderCount = exportFiles.filter(isExportFileInFolder).length;
  return (
    <Plural
      comment="Room “Ausgabe”, card “Ausgabe läuft”; #: number of files of the export; {fileInFolderCount}: how many are written"
      value={fileCount}
      one={`${fileInFolderCount} von # Datei liegt im Ordner`}
      other={`${fileInFolderCount} von # Dateien liegen im Ordner`}
    />
  );
}

/** “Ausgabe läuft”; while all sessions are exported, also which one this is. */
function RunningHeading(props: { exportRun: ExportRun }) {
  const { exportRun } = props;
  const sessionCount = exportRun.projectSessions?.length ?? 0;
  const sessionNumber =
    (exportRun.projectSessions?.findIndex(({ sessionId }) => sessionId === exportRun.sessionId) ?? -1) + 1;
  if (sessionNumber <= 0)
    return <Trans comment="Room “Ausgabe”: heading of the card while the export runs">Ausgabe läuft</Trans>;
  return (
    <Trans comment="Room “Ausgabe”: heading of the card while all sessions are exported and this one is being written; both are numbers">
      Ausgabe läuft · Einsatz {sessionNumber} von {sessionCount}
    </Trans>
  );
}

/**
 * The card while the export of this session runs (design `ordner-laeuft`): “Ausgabe läuft”, the remaining time and
 * that the computer stays awake, the bar, how many files lie in the folder, “Abbrechen” with the note that finished
 * files stay, and that work can go on. After “Abbrechen” the button is off and the card says “Bricht ab …”. While all
 * sessions are being exported the heading also says which one this is, and “Abbrechen” cancels them all.
 */
export function RunningCard(props: { exportRun: ExportRun; headingRef: Ref<HTMLHeadingElement> }) {
  const { i18n, t } = useLingui();
  const { exportRun } = props;
  const remainingDuration =
    exportRun.remainingDurationMs === null ? null : formatEstimatedMinutes(exportRun.remainingDurationMs, i18n);
  return (
    <StatusCard headingRef={props.headingRef} heading={<RunningHeading exportRun={exportRun} />}>
      <div className={styles.runningCard}>
        <StatusCardNote>
          {remainingDuration ? (
            <Trans comment="Room “Ausgabe”, card “Ausgabe läuft”; {remainingDuration}: like “12 Minuten”">
              noch etwa {remainingDuration} · der Rechner bleibt wach
            </Trans>
          ) : (
            <Trans comment="Room “Ausgabe”, card “Ausgabe läuft”, while the remaining time is not known">
              der Rechner bleibt wach
            </Trans>
          )}
        </StatusCardNote>
        <Progress label={t`Fortschritt der Ausgabe`} value={exportRun.doneFraction} className={styles.progressBar} />
        <StatusCardNote>
          <RunningCount exportProgress={exportRun.exportProgress} />
        </StatusCardNote>
      </div>
      <div className={styles.cancel}>
        <CommandButton
          command={EXPORT_COMMANDS.cancelExport}
          detail={exportRun.kind === "project" ? t`Bricht alle Einsätze ab.` : undefined}
        >
          <Trans comment="Room “Ausgabe”, card “Ausgabe läuft”: button that cancels the export">Abbrechen</Trans>
        </CommandButton>
        <StatusCardNote>
          {exportRun.isCancelling ? (
            <Trans comment="Room “Ausgabe”, card “Ausgabe läuft”, after “Abbrechen” while the export winds down">
              Bricht ab …
            </Trans>
          ) : (
            <Trans comment="Room “Ausgabe”, card “Ausgabe läuft”, beside “Abbrechen”">
              Fertige Dateien bleiben im Ordner.
            </Trans>
          )}
        </StatusCardNote>
      </div>
      <StatusCardNote>
        <Trans comment="Room “Ausgabe”, card “Ausgabe läuft”">
          Du kannst weiterarbeiten. Ausgegeben wird der Stand vom Start der Ausgabe.
        </Trans>
      </StatusCardNote>
    </StatusCard>
  );
}
