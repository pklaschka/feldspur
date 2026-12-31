import { Trans, useLingui } from "@lingui/react/macro";
import { useQuery } from "@tanstack/react-query";
import { getVolumeLevelsMeasurementQuery } from "../../../../platform/index.ts";
import { Progress } from "../../../../ui/index.ts";
import styles from "./VolumeLevelsMeasurementProgress.module.css";

/**
 * How far “Alle Dateien messen” has come: a bar, and which file of how many it measures. Before the first report of
 * the run the bar only says that something runs.
 */
export function VolumeLevelsMeasurementProgress(props: { sessionId: string }) {
  const { t } = useLingui();
  const { data: measurement } = useQuery(getVolumeLevelsMeasurementQuery(props.sessionId));
  const totalCount = measurement?.total ?? 0;
  const fileNumber = (measurement?.done ?? 0) + 1;
  const fileName = measurement?.fileName ?? "";
  return (
    <div className={styles.volumeLevelsMeasurementProgress}>
      <Progress
        label={t({
          comment: "Name of the progress bar while “Alle Dateien messen” measures the recordings of the session",
          message: "Pegel aller Aufnahmen",
        })}
        value={totalCount > 0 ? (measurement?.done ?? 0) / totalCount : undefined}
      />
      {fileName && (
        <p className={styles.measurementStep}>
          <Trans comment="While “Alle Dateien messen” runs; {fileNumber}: the recording in hand, counted from 1; {totalCount}: all recordings it measures; {fileName}: the file in hand">
            Aufnahme {fileNumber} von {totalCount} · <code className={styles.fileName}>{fileName}</code>
          </Trans>
        </p>
      )}
    </div>
  );
}
