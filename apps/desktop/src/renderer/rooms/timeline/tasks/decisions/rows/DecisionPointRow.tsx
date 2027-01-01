/**
 * One row of the list of the task “Zu entscheiden”: a mark that says what kind of decision point it is, the file with a
 * sentence on what is open, and at the end what can be done about it right in the row. The row of each kind of decision
 * point is a component of its own in this folder (`ConflictRow`, `UntimedRow`, `UncertainRow`, `WaitingRow`,
 * `DecidedRow`); what they share is `DecisionPointSubject` and `RowActions`.
 */
import type { SessionView, SourceView } from "../../../../../../shared/api/index.ts";
import type { DecisionPoint, FileDecisionPoint } from "../../../model/index.ts";
import { ConflictRow } from "./ConflictRow.tsx";
import { DecidedRow } from "./DecidedRow.tsx";
import { UncertainRow } from "./UncertainRow.tsx";
import { UntimedRow } from "./UntimedRow.tsx";
import { WaitingRow } from "./WaitingRow.tsx";
import styles from "./DecisionPointRow.module.css";

/** What a row can do; the task holds the changes and the dialog. */
export interface DecisionPointActions {
  /** Opens the decision point: selects its file on the axis, which shows the sidebar of a contradiction. */
  onOpen: (decisionPoint: FileDecisionPoint) => void;
  /** Opens the dialog “Uhrzeit eintragen” for the file. */
  onEnterTime: (source: SourceView) => void;
  /** Keeps a file without a time as context, out of the chronology. */
  onKeepAsContext: (decisionPoint: FileDecisionPoint) => void;
  /**
   * “Lage passt”: confirms the place of the decision point's file as it lies; `isMouseClick` counts for the key hint.
   */
  onConfirmPlace: (decisionPoint: FileDecisionPoint, isMouseClick: boolean) => void;
  /** Takes a decision or confirmation back. */
  onTakeBack: (decisionPoint: FileDecisionPoint) => void;
  /** “Uhr von … stimmt”: the device's clock showed the right time. */
  onClockIsRight: (deviceId: string) => void;
  /** Leads to the task “Uhren”. */
  onShowClocks: () => void;
}

/** Properties of `DecisionPointRow`. */
export interface DecisionPointRowProps extends DecisionPointActions {
  decisionPoint: DecisionPoint;
  /** Whether this is the decision point the address names as open. */
  isOpen: boolean;
  sessionView: SessionView;
}

/**
 * Properties of the row of one kind of decision point: those of `DecisionPointRow`, with the decision point narrowed to
 * that kind.
 */
export type RowProps<Kind extends DecisionPoint["kind"]> = DecisionPointRowProps & {
  decisionPoint: Extract<DecisionPoint, { kind: Kind }>;
};

/**
 * A row of the list of decision points: the mark of its kind (“≠ 7:28 Min.”, “ohne Uhrzeit”, “wartet auf die Uhr”,
 * “entschieden”), the file's short label with a sentence (a button that opens the decision point), and its actions as
 * links at the end, as in the design. The open row is set off and says “gerade geöffnet”. A group of similar
 * contradictions of one device is one row that is decided for all its files at once.
 */
export function DecisionPointRow(props: DecisionPointRowProps) {
  const { decisionPoint, isOpen } = props;
  return (
    <li className={styles.decisionPointRow} data-decision-point-id={decisionPoint.id} data-open={isOpen || undefined}>
      {decisionPoint.kind === "conflict" ? (
        <ConflictRow {...props} decisionPoint={decisionPoint} />
      ) : decisionPoint.kind === "untimed" ? (
        <UntimedRow {...props} decisionPoint={decisionPoint} />
      ) : decisionPoint.kind === "uncertain" ? (
        <UncertainRow {...props} decisionPoint={decisionPoint} />
      ) : decisionPoint.kind === "waitsForClock" ? (
        <WaitingRow {...props} decisionPoint={decisionPoint} />
      ) : (
        <DecidedRow {...props} decisionPoint={decisionPoint} />
      )}
    </li>
  );
}
