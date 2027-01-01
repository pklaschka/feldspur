/**
 * The buttons of the sidebar of a contradiction (`ConflictDecisionForm`): record the decision, listen.
 */
import { Trans } from "@lingui/react/macro";
import { useCommandInfo } from "../../../../../../commands/index.ts";
import { playback } from "../../../../../../platform/index.ts";
import { Button } from "../../../../../../ui/index.ts";
import { TIMELINE_COMMANDS } from "../../../../commands.ts";
import styles from "./ConflictDecisionButtons.module.css";

/** Properties of `ConflictDecisionButtons`. */
export interface ConflictDecisionButtonsProps {
  /** Whether a piece of evidence is picked; while “Keine der beiden” is, the main button opens “Uhrzeit eintragen”. */
  hasPickedChoice: boolean;
  /** Whether a decision is being stored: the main button rests meanwhile. */
  isDecisionPending: boolean;
  /** The main button was pressed; `isMouseClick` is false for a press by keyboard. */
  onRecord: (isMouseClick: boolean) => void;
  /**
   * Where the file starts on the axis; “Anhören” plays from there; `null` hides “Anhören” (a photo, or no place yet).
   */
  listenFromPlainDateTimeMs: number | null;
}

/**
 * “Entscheidung festhalten” (with its key `Mod+Enter`, command `recordDecision`; “Uhrzeit eintragen” while “Keine der
 * beiden” is picked) and, for a recording with a place, “Anhören”, which plays the time axis from where the file
 * starts.
 */
export function ConflictDecisionButtons(props: ConflictDecisionButtonsProps) {
  const { listenFromPlainDateTimeMs } = props;
  const recordInfo = useCommandInfo(TIMELINE_COMMANDS.recordDecision);
  return (
    <div className={styles.conflictDecisionButtons}>
      <Button
        variant="primary"
        aria-keyshortcuts={recordInfo.ariaKeys}
        aria-haspopup={props.hasPickedChoice ? undefined : "dialog"}
        disabled={props.isDecisionPending}
        onClick={(event) => props.onRecord(event.detail > 0)}
      >
        {props.hasPickedChoice ? (
          <Trans comment="Main button in the sidebar of a contradiction: stores the decision">
            Entscheidung festhalten
          </Trans>
        ) : (
          <Trans comment="Main button in the sidebar of a contradiction while “Keine der beiden” is chosen: opens the dialog that enters a time by hand">
            Uhrzeit eintragen
          </Trans>
        )}
      </Button>
      {listenFromPlainDateTimeMs !== null && (
        <Button
          icon="headphones"
          onClick={() => {
            playback.seek(listenFromPlainDateTimeMs);
            playback.play();
          }}
        >
          <Trans comment="Button in the sidebar of a contradiction: plays the time axis from where the file lies">
            Anhören
          </Trans>
        </Button>
      )}
    </div>
  );
}
