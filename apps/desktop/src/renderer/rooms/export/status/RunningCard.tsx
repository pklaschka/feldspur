import { isExportFileInFolder } from "@feldspur/media/export-files";
import { Plural, Trans, useLingui } from "@lingui/react/macro";
import type { Ref } from "react";
import type { ExportProgress, ExportRun } from "../../../../shared/api.ts";
import { formatBytes } from "../../../i18n/index.ts";
import { CommandButton, Progress } from "../../../ui/index.ts";
import { EXPORT_COMMANDS } from "../commands.ts";
import { EXPORT_STEP_TEXT } from "../texts/exportStepText.ts";
import { formatEstimatedDuration } from "../texts/exportTexts.ts";
import { StatusCard, StatusCardNote } from "./StatusCard.tsx";
import styles from "./RunningCard.module.css";

/**
 * The card while the export of this session runs (design `ordner-laeuft`): “Ausgabe läuft”, the bar, below it how many
 * files lie in the folder and the remaining time, “Abbrechen” with the note that finished files stay, and that work can
 * go on while the computer stays awake. After “Abbrechen” the button is off and the card says “Bricht ab …”. While all
 * sessions are being exported the heading also says which one this is, and “Abbrechen” cancels them all.
 */
export function RunningCard(props: { exportRun: ExportRun; headingRef: Ref<HTMLHeadingElement> }) {
  const { i18n, t } = useLingui();
  const { exportRun } = props;
  const remainingDuration =
    exportRun.remainingDurationMs === null ? null : formatEstimatedDuration(exportRun.remainingDurationMs, i18n);
  return (
    <StatusCard
      className={styles.runningCard}
      headingRef={props.headingRef}
      heading={<RunningHeading exportRun={exportRun} />}
    >
      <div className={styles.progress}>
        <Progress label={t`Fortschritt der Ausgabe`} value={exportRun.doneFraction} />
        <div className={styles.runningFigures}>
          <StatusCardNote>
            <RunningCount exportProgress={exportRun.exportProgress} />
          </StatusCardNote>
          <p className={styles.remainingDuration} data-known={remainingDuration !== null || undefined}>
            {remainingDuration ? (
              <Trans comment="Room “Ausgabe”, card “Ausgabe läuft”, beside “3 von 8 Dateien liegen im Ordner”; {remainingDuration}: like “12 Minuten” or “40 Sekunden”">
                noch etwa {remainingDuration}
              </Trans>
            ) : (
              <Trans comment="Room “Ausgabe”, card “Ausgabe läuft”, beside “3 von 8 Dateien liegen im Ordner”, while the remaining time cannot be said">
                Restzeit noch unbekannt
              </Trans>
            )}
          </p>
        </div>
      </div>
      <div className={styles.cancel}>
        <CommandButton
          command={EXPORT_COMMANDS.cancelExport}
          detail={exportRun.exportRunKind === "project" ? t`Bricht alle Einsätze ab.` : undefined}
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
          Du kannst weiterarbeiten, der Rechner bleibt wach. Ausgegeben wird der Stand vom Start der Ausgabe.
        </Trans>
      </StatusCardNote>
    </StatusCard>
  );
}

/** Below the bar: how many files lie in the folder; before writing, the running step with its count. */
function RunningCount(props: { exportProgress: ExportProgress | null }) {
  const { i18n, t } = useLingui();
  const { exportProgress } = props;
  if (!exportProgress) return null;
  const { exportStep, done, total, exportFiles } = exportProgress;
  if (exportFiles === null) {
    const stepName = t(EXPORT_STEP_TEXT[exportStep]);
    const countsBytes = exportStep === "originalsCheck";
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
