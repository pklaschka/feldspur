/**
 * The body of the sidebar of a contradiction that waits for a decision, or whose decision is to be looked at again
 * (`ConflictInspector`): sentence, band, distance, probable cause, and the form that decides it.
 */
import { ErrorNote } from "../../../../../errors/index.ts";
import { useShowClocksTaskFunction } from "../../../useOpenTask.ts";
import { useSessionChangeMutation } from "../../../../../files/index.ts";
import type { SessionChange } from "../../../useSessionChangeMutation.ts";
import {
  findDecisionPointOfFile,
  getDecisionPoints,
  getLikelyCause,
  isOpenDecisionPoint,
} from "../../../model/index.ts";
import { ConflictDecisionForm } from "./decisionForm/index.ts";
import { ConflictHeading } from "./ConflictHeading.tsx";
import type { DecisionPointBodyProps } from "./ConflictInspector.tsx";
import { DistanceLine } from "./DistanceLine.tsx";
import { EvidenceBand } from "./EvidenceBand.tsx";
import { LikelyCauseNote } from "./LikelyCauseNote.tsx";
import { StaleDecisionNote } from "./StaleDecisionNote.tsx";
import { useDecisionPoints } from "../useDecisionPoints.ts";

/** A contradiction that waits: sentence, band, distance, probable cause, and the form that decides it. */
export function OpenConflict({ decisionPoint, choices, sessionView }: DecisionPointBodyProps<"conflict">) {
  const { source } = decisionPoint;
  const { planMoveOn } = useDecisionPoints(sessionView);
  const sessionChangeMutation = useSessionChangeMutation(sessionView.session.id);
  const showClocksTask = useShowClocksTaskFunction();
  const device = sessionView.devices.find((candidate) => candidate.id === source.deviceId) ?? null;
  const cause = getLikelyCause(source, choices, device);
  const isStale = source.conflict.state === "stale";
  /** Sets the cause right for the device; when that settles the decision point, the selection moves on. */
  const fixCause = (change: SessionChange) => {
    const moveOn = planMoveOn(decisionPoint.id);
    sessionChangeMutation.mutate(change, {
      onSuccess: (newSessionView) => {
        const decisionPointNow = findDecisionPointOfFile(getDecisionPoints(newSessionView), source.id);
        if (!decisionPointNow || !isOpenDecisionPoint(decisionPointNow)) moveOn(newSessionView);
      },
    });
  };
  return (
    <>
      <ConflictHeading decisionPoint={decisionPoint} choiceCount={choices.length} />
      {isStale && <StaleDecisionNote source={source} />}
      <EvidenceBand choices={choices} sourceKind={source.sourceKind} />
      <DistanceLine source={source} choices={choices} />
      {cause && device && (
        <LikelyCauseNote
          cause={cause}
          device={device}
          sessionView={sessionView}
          onFix={fixCause}
          onShowClocks={() => void showClocksTask()}
          isPending={sessionChangeMutation.isPending}
        />
      )}
      {sessionChangeMutation.error != null && <ErrorNote error={sessionChangeMutation.error} />}
      <ConflictDecisionForm
        decisionPoint={decisionPoint}
        choices={choices}
        sessionView={sessionView}
        initialReason={isStale ? source.decision?.reason : undefined}
        onDecided={planMoveOn(decisionPoint.id)}
      />
    </>
  );
}
