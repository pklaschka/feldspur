/**
 * The sidebar of a contradiction in the task “Zu entscheiden” (design `zeitachse-pruefen`): the pieces of time
 * evidence side by side, what probably causes the contradiction, and the decision. It stands where the sidebar of a
 * file stands otherwise, in three states: open, decided, and to be looked at anew. The open and the to be looked at
 * anew are `OpenConflict` (own file); the decided one is `DecidedConflict` here.
 */
import { Trans, useLingui } from "@lingui/react/macro";
import { useEffect, useRef } from "react";
import type { SessionView } from "../../../../../../shared/api/index.ts";
import { useEscapeCommand, useLeaveTextFieldCommand } from "../../../../../commands/index.ts";
import { ErrorNote } from "../../../../../errors/index.ts";
import { formatDateTime } from "../../../../../i18n/index.ts";
import { announce, Badge, Button, CommandIconButton } from "../../../../../ui/index.ts";
import { TIMELINE_COMMANDS } from "../../../commands.ts";
import { getEvidenceKindName } from "../../../../../files/index.ts";
import { useSessionChangeMutation } from "../../../useSessionChangeMutation.ts";
import { getConflictChoices, type ConflictChoice } from "./conflictChoices.ts";
import type { InspectedDecisionPoint } from "../../decisionPoints.ts";
import { EvidenceBand } from "./EvidenceBand.tsx";
import { OpenConflict } from "./OpenConflict.tsx";
import {
  requestDecisionPointFocus,
  takeDecisionPointFocusRequest,
  useDecisionPointFocusSerial,
} from "../decisionPointFocus.ts";
import { toPlainTimeStringWithSeconds } from "../decisionPointText.ts";
import styles from "./ConflictInspector.module.css";

/** Properties of `ConflictInspector`. */
export interface ConflictInspectorProps {
  /** The decision point shown in the task “Zu entscheiden” (`hasConflictInspector`). */
  decisionPoint: InspectedDecisionPoint;
  sessionView: SessionView;
  /** Closes the sidebar, which unselects the decision point's file. */
  onClose: () => void;
}

/** Properties the states of the sidebar share (`OpenConflict` and `DecidedConflict`). */
export interface DecisionPointBodyProps<Kind extends InspectedDecisionPoint["kind"]> {
  decisionPoint: Extract<InspectedDecisionPoint, { kind: Kind }>;
  choices: readonly ConflictChoice[];
  sessionView: SessionView;
}

/**
 * The sidebar of the decision point that is open in the task “Zu entscheiden”, in the place of the sidebar of a file
 * (`FileInspector`) and wider: a mark for its state, the file, a sentence on what is the matter, the times the pieces
 * of evidence name on a band, their distance, the probable cause with the button that sets it right for the device, and
 * “Welche Uhrzeit gilt?” (`ConflictDecisionForm`). A decided decision point shows what applies with its reason and
 * “Entscheidung zurücknehmen”; one to be looked at anew says what changed. After a decision the selection moves on to
 * the next open decision point and the focus follows (`decisionPointFocus.ts`). Esc or its close button closes it;
 * from the reason being typed Esc leads to the sidebar first. Give it the decision point's id as `key`, so the form
 * starts fresh for each decision point.
 */
export function ConflictInspector({ decisionPoint, sessionView, onClose }: ConflictInspectorProps) {
  const { t } = useLingui();
  useEscapeCommand(TIMELINE_COMMANDS.closeFileInspector, onClose);
  const textFieldsAreaProps = useLeaveTextFieldCommand(TIMELINE_COMMANDS.leaveTextField);
  const ref = useInspectorFocus(decisionPoint.id);
  const { source } = decisionPoint;
  const choices = getConflictChoices(source);
  return (
    <aside
      ref={ref}
      {...textFieldsAreaProps}
      className={styles.conflictInspector}
      aria-label={t({
        comment: "Name of the sidebar that shows the decision point shown in the task “Zu entscheiden”",
        message: "Geöffneter Punkt",
      })}
    >
      <div className={styles.head}>
        <StateBadge decisionPoint={decisionPoint} />
        <strong className={styles.label} data-kind={source.sourceKind}>
          {source.label}
        </strong>
        <code className={styles.fileName}>{source.fileName}</code>
        <CommandIconButton command={TIMELINE_COMMANDS.closeFileInspector} icon="close" variant="ghost" size="sm" />
      </div>
      {decisionPoint.kind === "decided" ? (
        <DecidedConflict decisionPoint={decisionPoint} choices={choices} sessionView={sessionView} />
      ) : (
        // A new state starts the form afresh: open again after a decision was taken back, or to be looked at anew.
        <OpenConflict
          key={source.conflict.state}
          decisionPoint={decisionPoint}
          choices={choices}
          sessionView={sessionView}
        />
      )}
    </aside>
  );
}

/** The mark at the head: “≠ Widerspruch”, “≠ Neu prüfen” or “Entschieden”. */
function StateBadge({ decisionPoint }: { decisionPoint: InspectedDecisionPoint }) {
  if (decisionPoint.kind === "decided")
    return (
      <Badge tone="good" icon="check">
        <Trans comment="Mark at the head of the sidebar of a decision point that is decided">Entschieden</Trans>
      </Badge>
    );
  const isStale = decisionPoint.source.conflict.state === "stale";
  return (
    <Badge tone={isStale ? "warn" : "bad"}>
      <span aria-hidden="true">≠</span>{" "}
      {isStale ? (
        <Trans comment="Mark at the head of the sidebar of a contradiction whose decision needs a second look">
          Neu prüfen
        </Trans>
      ) : (
        <Trans comment="Mark at the head of the sidebar of a contradiction between pieces of time evidence">
          Widerspruch
        </Trans>
      )}
    </Badge>
  );
}

/** A decided decision point: what applies, the reason, the times that still disagree, and the way back. */
function DecidedConflict({ decisionPoint, choices, sessionView }: DecisionPointBodyProps<"decided">) {
  const { i18n } = useLingui();
  const { source } = decisionPoint;
  const decision = source.decision;
  const { takeBackDecision, takeBackMutation } = useTakeBackDecisionMutation(decisionPoint, sessionView.session.id);
  const placementBasisKindName =
    decision?.placementBasisId != null ? getEvidenceKindName(decision.placementBasisKind, i18n) : null;
  const startText =
    source.startPlainDateTimeMs === null ? "" : toPlainTimeStringWithSeconds(source.startPlainDateTimeMs);
  const decidedAtText = decision?.at == null ? "" : formatDateTime(decision.at, i18n.locale);
  const reason = decision?.reason.trim() ?? "";
  return (
    <>
      <h2 className={styles.heading}>
        {placementBasisKindName === null ? (
          <Trans comment="Heading in the sidebar of a decided decision point: the researcher confirmed where the file lies; {startText}: like 10:24:12">
            Du hast die Lage bestätigt: Beginn <time dateTime={startText}>{startText}</time>.
          </Trans>
        ) : (
          <Trans comment="Heading in the sidebar of a decided decision point; {placementBasisKindName}: kind of time evidence like “Dateiname”; {startText}: like 10:24:12">
            {placementBasisKindName} gilt: Beginn <time dateTime={startText}>{startText}</time>.
          </Trans>
        )}
      </h2>
      {decision?.at != null && (
        <p className={styles.summary}>
          <Trans comment="Sidebar of a decided decision point; {decidedAtText}: day and time of the decision">
            Entschieden am <time dateTime={decision.at}>{decidedAtText}</time> Uhr
          </Trans>
        </p>
      )}
      {choices.length > 1 && <EvidenceBand choices={choices} sourceKind={source.sourceKind} />}
      {reason !== "" && (
        <p className={styles.reason}>
          <Trans comment="Sidebar of a decided decision point: the reason the researcher wrote down; {reason}: their words">
            Begründung: „{reason}“
          </Trans>
        </p>
      )}
      <div className={styles.buttons}>
        <Button disabled={takeBackMutation.isPending} onClick={takeBackDecision}>
          <Trans comment="Button in the sidebar of a decided decision point: takes the decision back, the decision point is open again">
            Entscheidung zurücknehmen
          </Trans>
        </Button>
      </div>
      {takeBackMutation.error != null && <ErrorNote error={takeBackMutation.error} />}
    </>
  );
}

/**
 * Takes the focus onto the sidebar when the selection jumped to its decision point (a decision was stored, `N` was
 * pressed).
 *
 * @returns `ref` for the sidebar.
 */
function useInspectorFocus(decisionPointId: string) {
  const ref = useRef<HTMLElement>(null);
  const focusSerial = useDecisionPointFocusSerial();
  // Syncs the focus with a request to move it to this decision point (`requestDecisionPointFocus`): the sidebar takes
  // it when the request is for its decision point.
  useEffect(() => {
    if (focusSerial !== 0 && takeDecisionPointFocusRequest(decisionPointId)) ref.current?.focus();
  }, [focusSerial, decisionPointId]);
  return ref;
}

/**
 * The mutation that takes a decision back (“Entscheidung zurücknehmen”): the decision point is open again, and its
 * sidebar takes the focus, since the button is gone.
 *
 * @returns `takeBackDecision`, the function the button calls, and `takeBackMutation`, for its error and whether it
 *   runs.
 */
function useTakeBackDecisionMutation(
  decisionPoint: DecisionPointBodyProps<"decided">["decisionPoint"],
  sessionId: string,
) {
  const { t } = useLingui();
  const takeBackMutation = useSessionChangeMutation(sessionId);
  const evidenceId = decisionPoint.source.decision?.evidenceId;
  const takeBackDecision = () => {
    if (evidenceId === undefined) return;
    takeBackMutation.mutate((platform) => platform.removeEvidence(evidenceId), {
      onSuccess: () => {
        announce(
          t({
            comment: "Read out after a decision on a file's place was taken back",
            message: "Entscheidung zurückgenommen.",
          }),
        );
        requestDecisionPointFocus(decisionPoint.id);
      },
    });
  };
  return { takeBackDecision, takeBackMutation };
}
