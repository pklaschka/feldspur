/**
 * The sidebar of a contradiction in the task “Zu entscheiden” (design `zeitachse-pruefen`): the pieces of time
 * evidence side by side, what probably causes the contradiction, and the decision. It stands where the sidebar of a
 * file stands otherwise, in three states: open, decided, and to be looked at anew. The open and the to be looked at
 * anew are `OpenConflict` (own file); the decided one is `DecidedPoint` here.
 */
import { Trans, useLingui } from "@lingui/react/macro";
import { useEffect, useRef } from "react";
import type { SessionView } from "../../../../shared/api.ts";
import { useEscapeCommand } from "../../../commands/index.ts";
import { ErrorNote } from "../../../errors/index.ts";
import { formatDateTime } from "../../../i18n/index.ts";
import { announce, Badge, Button, CommandIconButton } from "../../../ui/index.ts";
import { TIMELINE_COMMANDS } from "../commands.ts";
import { getEvidenceKindName } from "../evidenceKindText.ts";
import { useSessionChangeMutation } from "../useSessionChangeMutation.ts";
import { getConflictChoices, type ConflictChoice } from "./conflictChoices.ts";
import type { InspectedDecisionPoint } from "./decisionPoints.ts";
import { EvidenceBand } from "./EvidenceBand.tsx";
import { OpenConflict } from "./OpenConflict.tsx";
import {
  requestDecisionPointFocus,
  takeDecisionPointFocusRequest,
  useDecisionPointFocusSerial,
} from "./decisionPointFocus.ts";
import { formatPointTime } from "./decisionPointText.ts";
import styles from "./ConflictInspector.module.css";

/** Properties of `ConflictInspector`. */
export interface ConflictInspectorProps {
  /** The decision point shown in the task “Zu entscheiden” (`hasConflictInspector`). */
  point: InspectedDecisionPoint;
  sessionView: SessionView;
  /** Closes the sidebar, which unselects the point's file. */
  onClose: () => void;
}

/**
 * The sidebar of the point that is open in the task “Zu entscheiden”, in the place of the sidebar of a file
 * (`FileInspector`) and wider: a mark for its state, the file, a sentence on what is the matter, the times the pieces
 * of evidence name on a band, their distance, the probable cause with the button that sets it right for the device,
 * and “Welche Uhrzeit gilt?” (`ConflictDecisionForm`). A decided point shows what applies with its reason and
 * “Entscheidung zurücknehmen”; one to be looked at anew says what changed. After a decision the selection moves on
 * to the next open decision point and the focus follows (`decisionPointFocus.ts`). Esc or its close button closes it. Give it the
 * point's id as `key`, so the form starts fresh for each point.
 */
export function ConflictInspector({ point, sessionView, onClose }: ConflictInspectorProps) {
  const { t } = useLingui();
  useEscapeCommand(TIMELINE_COMMANDS.closeFileInspector, onClose);
  const ref = useInspectorFocus(point.id);
  const { source } = point;
  const choices = getConflictChoices(source);
  return (
    <aside
      ref={ref}
      tabIndex={-1}
      className={styles.conflictInspector}
      aria-label={t({
        comment: "Name of the sidebar that shows the decision point shown in the task “Zu entscheiden”",
        message: "Geöffneter Punkt",
      })}
    >
      <div className={styles.head}>
        <StateBadge point={point} />
        <strong className={styles.label} data-kind={source.kind}>
          {source.label}
        </strong>
        <span className={styles.fileName} title={source.fileName}>
          {source.fileName}
        </span>
        <CommandIconButton command={TIMELINE_COMMANDS.closeFileInspector} icon="close" variant="ghost" size="sm" />
      </div>
      {point.kind === "decided" ? (
        <DecidedPoint point={point} choices={choices} sessionView={sessionView} />
      ) : (
        // A new state starts the form afresh: open again after a decision was taken back, or to be looked at anew.
        <OpenConflict key={source.conflict.state} point={point} choices={choices} sessionView={sessionView} />
      )}
    </aside>
  );
}

/**
 * Takes the focus onto the sidebar when the selection jumped to its point (a decision was stored, `N` was pressed).
 *
 * @returns `ref` for the sidebar.
 */
function useInspectorFocus(pointId: string) {
  const ref = useRef<HTMLElement>(null);
  const focusSerial = useDecisionPointFocusSerial();
  // Syncs the focus with a request to move it to this point (`requestDecisionPointFocus`): the sidebar takes it when the
  // request is for its point.
  useEffect(() => {
    if (focusSerial !== 0 && takeDecisionPointFocusRequest(pointId)) ref.current?.focus();
  }, [focusSerial, pointId]);
  return ref;
}

/** The mark at the head: “≠ Widerspruch”, “≠ Neu prüfen” or “Entschieden”. */
function StateBadge({ point }: { point: InspectedDecisionPoint }) {
  if (point.kind === "decided")
    return (
      <Badge tone="good" icon="check">
        <Trans comment="Mark at the head of the sidebar of a point that is decided">Entschieden</Trans>
      </Badge>
    );
  const isStale = point.source.conflict.state === "stale";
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

/** Properties the states of the sidebar share (`OpenConflict` and `DecidedPoint`). */
export interface PointBodyProps<Kind extends InspectedDecisionPoint["kind"]> {
  point: Extract<InspectedDecisionPoint, { kind: Kind }>;
  choices: readonly ConflictChoice[];
  sessionView: SessionView;
}

/**
 * The mutation that takes a decision back (“Entscheidung zurücknehmen”): the point is open again, and its sidebar
 * takes the focus, since the button is gone.
 *
 * @returns `takeBackDecision`, the function the button calls, and `takeBackMutation`, for its error and whether it
 *   runs.
 */
function useTakeBackDecisionMutation(point: PointBodyProps<"decided">["point"], sessionId: string) {
  const { t } = useLingui();
  const takeBackMutation = useSessionChangeMutation(sessionId);
  const evidenceId = point.source.decision?.evidenceId;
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
        requestDecisionPointFocus(point.id);
      },
    });
  };
  return { takeBackDecision, takeBackMutation };
}

/** A decided point: what applies, the reason, the times that still disagree, and the way back. */
function DecidedPoint({ point, choices, sessionView }: PointBodyProps<"decided">) {
  const { i18n } = useLingui();
  const { source } = point;
  const decision = source.decision;
  const { takeBackDecision, takeBackMutation } = useTakeBackDecisionMutation(point, sessionView.session.id);
  const basisKindName = decision?.basisId != null ? getEvidenceKindName(decision.basisKind, i18n) : null;
  const startText = source.startPlainDateTimeMs === null ? "" : formatPointTime(source.startPlainDateTimeMs);
  const decidedAtText = decision?.at == null ? null : formatDateTime(decision.at, i18n.locale);
  const reason = decision?.reason.trim() ?? "";
  return (
    <>
      <h2 className={styles.heading}>
        {basisKindName === null ? (
          <Trans comment="Heading in the sidebar of a decided point: the researcher confirmed where the file lies; {startText}: like 10:24:12">
            Du hast die Lage bestätigt: Beginn {startText}.
          </Trans>
        ) : (
          <Trans comment="Heading in the sidebar of a decided point; {basisKindName}: kind of time evidence like “Dateiname”; {startText}: like 10:24:12">
            {basisKindName} gilt: Beginn {startText}.
          </Trans>
        )}
      </h2>
      {decidedAtText !== null && (
        <p className={styles.summary}>
          <Trans comment="Sidebar of a decided point; {decidedAtText}: day and time of the decision">
            Entschieden am {decidedAtText}
          </Trans>
        </p>
      )}
      {choices.length > 1 && <EvidenceBand choices={choices} sourceKind={source.kind} />}
      {reason !== "" && (
        <p className={styles.reason}>
          <Trans comment="Sidebar of a decided point: the reason the researcher wrote down; {reason}: their words">
            Begründung: „{reason}“
          </Trans>
        </p>
      )}
      <div className={styles.buttons}>
        <Button disabled={takeBackMutation.isPending} onClick={takeBackDecision}>
          <Trans comment="Button in the sidebar of a decided point: takes the decision back, the point is open again">
            Entscheidung zurücknehmen
          </Trans>
        </Button>
      </div>
      {takeBackMutation.error != null && <ErrorNote error={takeBackMutation.error} />}
    </>
  );
}
