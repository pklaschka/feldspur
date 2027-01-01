import { Trans, useLingui } from "@lingui/react/macro";
import { useEffect, useRef } from "react";
import type { AnalysisRun } from "../../../../../shared/api/index.ts";
import { Button, Progress } from "../../../../ui/index.ts";
import styles from "./AnalysisSearch.module.css";

/** Properties of `AnalysisSearch`. */
export interface AnalysisSearchProps {
  sessionId: string;
  /** The audio analysis that runs, whichever session it belongs to; `null`: none. */
  currentRun: AnalysisRun | null;
  onStart: () => void;
  onCancel: () => void;
}

/**
 * “Vorschläge aus den Tonspuren suchen” in the header of the task panel. The button starts the audio analysis; while it
 * runs for this session, the current audio track, a progress bar and “Abbrechen” are shown in its place. While another
 * session's audio tracks are compared the button rests, since one analysis runs at a time; it stays reachable by
 * keyboard so that its tooltip can say why. When one replaces the other, the focus moves along to the new one.
 */
export function AnalysisSearch({ sessionId, currentRun, onStart, onCancel }: AnalysisSearchProps) {
  const ownRun = currentRun?.sessionId === sessionId ? currentRun : null;
  const analysisSearchRef = useRef<HTMLDivElement>(null);
  const isOwnRunShown = ownRun !== null;
  const wasOwnRunShown = useRef(isOwnRunShown);
  // Syncs the focus with the change between the button and the running search.
  useEffect(() => {
    if (wasOwnRunShown.current === isOwnRunShown) return;
    wasOwnRunShown.current = isOwnRunShown;
    // Button and running search take each other's place: focus on the one that went fell back to the page. It goes to
    // the one that came, so the keyboard stays where it was; focus somewhere else stays there.
    const focused = document.activeElement;
    if (focused && focused !== document.body) return;
    analysisSearchRef.current?.querySelector("button")?.focus();
  }, [isOwnRunShown]);
  return (
    <div ref={analysisSearchRef} className={styles.analysisSearch}>
      {/* Drawn also while empty: a live region that comes with its text is often not read out. */}
      <output className={styles.progressText}>{ownRun && <RunText run={ownRun} />}</output>
      {ownRun ? (
        <RunControls run={ownRun} onCancel={onCancel} />
      ) : (
        <SearchButton isOtherRunning={currentRun !== null} onStart={onStart} />
      )}
    </div>
  );
}

/** The button that starts the search; it rests while another session's audio tracks are compared. */
function SearchButton({ isOtherRunning, onStart }: { isOtherRunning: boolean; onStart: () => void }) {
  const { t } = useLingui();
  return (
    <Button
      size="sm"
      icon="headphones"
      // Not `disabled`: a disabled button cannot be focused, and its tooltip says why it rests.
      aria-disabled={isOtherRunning || undefined}
      tooltip={
        isOtherRunning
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
      {/* plain: one element, so the button's gap does not part the words */}
      <span>
        <Trans comment="Button in the task panel of the room “Zeitachse”: compares the audio tracks and suggests clock offsets. The marked words are left out where space is tight; the rest must still read as a button">
          Vorschläge <small className={styles.detail}>aus den Tonspuren</small> suchen
        </Trans>
      </span>
    </Button>
  );
}

/** What the running search is at: the audio track in hand, the suggestions at the end, or stopping. */
function RunText({ run }: { run: AnalysisRun }) {
  const { done: doneCount, total: totalCount, fileName, cancelling } = run;
  if (cancelling)
    return <Trans comment="While the audio tracks are compared, after “Abbrechen”">Feldspur bricht ab.</Trans>;
  if (totalCount === 0) {
    return (
      <Trans comment="While the audio tracks are compared, before the first file">Tonspuren werden verglichen.</Trans>
    );
  }
  if (fileName === "") {
    return (
      <Trans comment="While the audio tracks are compared: all are read, the suggestions are worked out">
        Vorschläge werden gesucht.
      </Trans>
    );
  }
  const trackNumber = doneCount + 1;
  return (
    <Trans comment="While the audio tracks are compared; {trackNumber}: the audio track in hand, counted from 1; {totalCount}: all audio tracks of the session; {fileName}: the file in hand">
      Tonspur {trackNumber} von {totalCount} · <code className={styles.fileName}>{fileName}</code>
    </Trans>
  );
}

/** How far the running search is, and “Abbrechen”, which rests (still focusable) once asked for. */
function RunControls({ run, onCancel }: { run: AnalysisRun; onCancel: () => void }) {
  const { t } = useLingui();
  const { done: doneCount, total: totalCount, cancelling } = run;
  return (
    <>
      <Progress
        className={styles.progressBar}
        label={t({
          comment: "Name of the progress bar while the audio tracks are compared",
          message: "Tonspuren vergleichen",
        })}
        value={totalCount > 0 ? doneCount / totalCount : undefined}
      />
      {/* Not `disabled`: focus stays on the button until the search is over and the search button takes its place. */}
      <Button size="sm" aria-disabled={cancelling || undefined} onClick={onCancel}>
        <Trans comment="Button: stops comparing the audio tracks; what is compared until then stays">Abbrechen</Trans>
      </Button>
    </>
  );
}
