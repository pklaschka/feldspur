import { Trans, useLingui } from "@lingui/react/macro";
import type { AnalysisRun } from "../../../shared/api.ts";
import { Button, Progress } from "../../ui/index.ts";
import styles from "./AnalysisSearch.module.css";

/** Properties of `AnalysisSearch`. */
export interface AnalysisSearchProps {
  sessionId: string;
  /** The audio analysis that runs, whichever session it belongs to; `null`: none. */
  running: AnalysisRun | null;
  onStart: () => void;
  onCancel: () => void;
}

/**
 * “Vorschläge aus den Tonspuren suchen” in the head of the work area. The button starts the audio analysis; while
 * it runs for this session, a bar with the count of sound tracks done and the file in hand stands in its place, with
 * “Abbrechen”. While another session's sound tracks are compared the button rests, since one analysis runs at a time.
 */
export function AnalysisSearch({ sessionId, running, onStart, onCancel }: AnalysisSearchProps) {
  const { t } = useLingui();
  if (running?.sessionId === sessionId) return <RunningSearch running={running} onCancel={onCancel} />;
  return (
    <Button
      size="sm"
      icon="headphones"
      className={styles.analysisSearch}
      disabled={running !== null}
      tooltip={
        running
          ? t({
              comment: "Tooltip of the resting button “Vorschläge aus den Tonspuren suchen”",
              message: "Feldspur vergleicht gerade die Tonspuren eines anderen Einsatzes.",
            })
          : t({
              comment: "Tooltip of the button “Vorschläge aus den Tonspuren suchen”",
              message: "Feldspur vergleicht die Tonspuren und schlägt vor, wie weit jede Uhr abweicht.",
            })
      }
      onClick={onStart}
    >
      <Trans comment="Button in the work area of the room “Zeitachse”: compares the sound tracks and suggests clock offsets">
        Vorschläge aus den Tonspuren suchen
      </Trans>
    </Button>
  );
}

/** The running audio analysis: what Feldspur does, how far it is, and “Abbrechen”. */
function RunningSearch({ running, onCancel }: { running: AnalysisRun; onCancel: () => void }) {
  const { t } = useLingui();
  const { done: doneCount, total: totalCount, fileName, cancelling } = running;
  return (
    <span className={styles.analysisSearch} role="status">
      <span className={styles.state}>
        {cancelling ? (
          <Trans comment="While the sound tracks are compared, after “Abbrechen”">Feldspur bricht ab.</Trans>
        ) : totalCount === 0 ? (
          <Trans comment="While the sound tracks are compared, before the first file">
            Tonspuren werden verglichen.
          </Trans>
        ) : (
          <Trans comment="While the sound tracks are compared; {doneCount}, {totalCount}: counts of sound tracks; {fileName}: the file in hand">
            Tonspur {doneCount} von {totalCount} · <span className={styles.file}>{fileName}</span>
          </Trans>
        )}
      </span>
      <Progress
        className={styles.bar}
        label={t({
          comment: "Name of the progress bar while the sound tracks are compared",
          message: "Tonspuren vergleichen",
        })}
        value={totalCount > 0 ? doneCount / totalCount : undefined}
      />
      <Button size="sm" disabled={cancelling} onClick={onCancel}>
        <Trans comment="Button: stops comparing the sound tracks; what is compared until then stays">Abbrechen</Trans>
      </Button>
    </span>
  );
}
