/**
 * The task “Zu entscheiden” in the task panel (`/session/<session>/timeline/decisions`): what only the researcher can
 * decide, decision point by decision point (design `zeitachse-pruefen`).
 */
import { Trans, useLingui } from "@lingui/react/macro";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { useEffect, useId, useRef, useState } from "react";
import { contextKey } from "@feldspur/core/resolve";
import type { SessionView, SourceView } from "../../../../shared/api.ts";
import { useCommand, useCommandInfo } from "../../../commands/index.ts";
import { ErrorNote } from "../../../errors/index.ts";
import { TimeEntry } from "../../../files/index.ts";
import { announce, CommandButton, Kbd } from "../../../ui/index.ts";
import { TIMELINE_COMMANDS } from "../commands.ts";
import { timeline } from "../store.ts";
import { TaskLead } from "../TaskLead.tsx";
import { TaskPanelHeader } from "../TaskPanelHeader.tsx";
import { TIMELINE_TASKS } from "../tasks.ts";
import { useSessionChangeMutation, type SessionChange } from "../useSessionChangeMutation.ts";
import { useTaskSessionView } from "../useTaskSessionView.ts";
import {
  filterDecisionPoints,
  hasConflictInspector,
  isOpenDecisionPoint,
  type FileDecisionPoint,
} from "./decisionPoints.ts";
import { DecisionKeyHint, useDecisionKeyHint } from "./DecisionKeyHint.tsx";
import { DecisionPointFilters } from "./DecisionPointFilters.tsx";
import { DecisionPointRow, type DecisionPointActions } from "./rows/DecisionPointRow.tsx";
import { DecisionsHelp } from "./DecisionsHelp.tsx";
import type { DecisionsTaskSearch } from "./decisionsTaskSearch.ts";
import { takeDecisionPointFocusRequest, useDecisionPointFocusSerial } from "./decisionPointFocus.ts";
import { useDecisionPoints } from "./useDecisionPoints.ts";
import styles from "./DecisionsTask.module.css";

/**
 * The task “Zu entscheiden”, the content of the task panel at `/session/<session>/timeline/decisions` (a child route
 * of the room): the head with the tabs, “Nächster Punkt” (`N`; Shift `N` goes back), “Wie funktioniert das?”
 * (`DecisionsHelp`) and the button that folds the panel; below it the sentence on what the task is about, the filters
 * with their counts (`?filter=`), and the list of decision points (`DecisionPointRow`). A contradiction is decided in the
 * sidebar the room shows for the decision point shown (`ConflictInspector`); a file without a time and an uncertain place are
 * settled right in their rows. `Mod+Enter` on an open uncertain place is “Lage passt” and goes on. Reads the
 * session's view itself; the room's route has loaded it.
 */
export function DecisionsTask() {
  const sessionView = useTaskSessionView();
  const bodyId = useId();
  const isCollapsed = timeline.useValue((state) => state.isTaskPanelCollapsed);
  const decisionPointNavigation = useDecisionPoints(sessionView);
  const hasOpenDecisionPoints = decisionPointNavigation.decisionPoints.some(isOpenDecisionPoint);
  useCommand(
    TIMELINE_COMMANDS.showNextDecisionPoint,
    () => void decisionPointNavigation.stepToDecisionPoint("next"),
    hasOpenDecisionPoints,
  );
  useCommand(
    TIMELINE_COMMANDS.showPreviousDecisionPoint,
    () => void decisionPointNavigation.stepToDecisionPoint("previous"),
    hasOpenDecisionPoints,
  );
  return (
    <>
      <TaskPanelHeader
        sessionView={sessionView}
        bodyId={bodyId}
        help={DecisionsHelp}
        tools={<NextDecisionPointButton />}
      />
      <div id={bodyId} hidden={isCollapsed}>
        <TaskLead>
          <Trans comment="Below the head of the task panel: what the task “Zu entscheiden” is about. The first sentence is set bold.">
            <b>Zuletzt, was nur du entscheiden kannst.</b> Widersprüche zwischen Zeitbelegen und Dateien ohne Uhrzeit.
          </Trans>
        </TaskLead>
        <DecisionPointList sessionView={sessionView} decisionPointNavigation={decisionPointNavigation} />
      </div>
    </>
  );
}

/** “Nächster Punkt” with its key in the head of the task panel; it pushes help and folding to the right end. */
function NextDecisionPointButton() {
  const { keyParts } = useCommandInfo(TIMELINE_COMMANDS.showNextDecisionPoint);
  return (
    <span className={styles.tools}>
      <CommandButton command={TIMELINE_COMMANDS.showNextDecisionPoint} size="sm">
        <Trans comment="Button in the head of the task “Zu entscheiden”: selects the next decision point that waits for a decision; its key stands beside it">
          Nächster Punkt
        </Trans>
        <Kbd keys={keyParts} />
      </CommandButton>
    </span>
  );
}

/** Properties of `DecisionPointList`. */
interface DecisionPointListProps {
  sessionView: SessionView;
  decisionPointNavigation: ReturnType<typeof useDecisionPoints>;
}

/**
 * The filters, the list of decision points with what its rows do, the key hint and the dialog “Uhrzeit eintragen”. An error of
 * a change stands above the list until the next change.
 */
// long-function: the rows' actions are one table of short calls that share the mutation and the way on
function DecisionPointList({ sessionView, decisionPointNavigation }: DecisionPointListProps) {
  const { t } = useLingui();
  const navigate = useNavigate();
  const { filter }: DecisionsTaskSearch = useSearch({ strict: false });
  const { decisionPoints, shownDecisionPoint, showDecisionPoint, planMoveOn } = decisionPointNavigation;
  const sessionId = sessionView.session.id;
  const sessionChangeMutation = useSessionChangeMutation(sessionId);
  const keyHint = useDecisionKeyHint();
  const [timeEntrySource, setTimeEntrySource] = useState<SourceView>();
  const listRef = useListFocus(shownDecisionPoint);
  /** Makes a change and, once it is stored, moves on from the decision point it settled. */
  const settle = (decisionPoint: FileDecisionPoint, change: SessionChange) => {
    const moveOn = planMoveOn(decisionPoint.id);
    sessionChangeMutation.mutate(change, { onSuccess: moveOn });
  };
  const confirmPlace = (decisionPoint: FileDecisionPoint, isMouseClick: boolean) => {
    const { id, startPlainDateTimeMs } = decisionPoint.source;
    if (startPlainDateTimeMs === null) return;
    if (isMouseClick) keyHint.countMouseConfirmation();
    settle(decisionPoint, (platform) => platform.confirmPlacement(id, startPlainDateTimeMs));
  };
  const actions: DecisionPointActions = {
    onOpen: (decisionPoint) => showDecisionPoint(decisionPoint),
    onEnterTime: setTimeEntrySource,
    onKeepAsContext: (decisionPoint) =>
      settle(decisionPoint, (platform) => platform.setContext(contextKey.source(decisionPoint.source.id), true)),
    onConfirmPlace: confirmPlace,
    onTakeBack: (decisionPoint) => {
      const evidenceId = decisionPoint.source.decision?.evidenceId;
      if (evidenceId === undefined) return;
      sessionChangeMutation.mutate((platform) => platform.removeEvidence(evidenceId), {
        onSuccess: () => {
          announce(
            t({
              comment: "Read out after a decision on a file's place was taken back",
              message: "Entscheidung zurückgenommen.",
            }),
          );
          // The row and its link leave the list (or the filter “Entschieden”): the focus stays in the list.
          listRef.current?.focus();
        },
      });
    },
    onClockIsRight: (deviceId) => sessionChangeMutation.mutate((platform) => platform.setDeviceOffset(deviceId, 0)),
    onShowClocks: () => void navigate({ to: TIMELINE_TASKS.clocks.to, params: { sessionId } }),
  };
  const isUncertainOpen = shownDecisionPoint?.kind === "uncertain";
  useCommand(
    TIMELINE_COMMANDS.recordDecision,
    () => shownDecisionPoint && confirmPlace(shownDecisionPoint, false),
    isUncertainOpen,
  );
  const shownDecisionPoints = filterDecisionPoints(decisionPoints, filter);
  return (
    <section
      ref={listRef}
      tabIndex={-1}
      className={styles.decisionsTask}
      aria-label={t({
        comment: "Name of the list of decision points in the task “Zu entscheiden” of the room “Zeitachse”",
        message: "Punkte zu entscheiden",
      })}
    >
      <DecisionPointFilters decisionPoints={decisionPoints} filter={filter} />
      <DecisionKeyHint keyHint={keyHint} className={styles.hint} onDismissed={() => listRef.current?.focus()} />
      {sessionChangeMutation.error != null && (
        <div className={styles.error}>
          <ErrorNote error={sessionChangeMutation.error} />
        </div>
      )}
      {shownDecisionPoints.length === 0 ? (
        <EmptyListMessage isFiltered={filter !== undefined} />
      ) : (
        <ul className={styles.list}>
          {shownDecisionPoints.map((decisionPoint) => (
            <DecisionPointRow
              key={`${decisionPoint.kind}:${decisionPoint.id}`}
              decisionPoint={decisionPoint}
              isOpen={
                shownDecisionPoint !== null &&
                decisionPoint.kind !== "waitsForClock" &&
                decisionPoint.id === shownDecisionPoint.id
              }
              sessionView={sessionView}
              {...actions}
            />
          ))}
        </ul>
      )}
      <TimeEntry source={timeEntrySource} sessionView={sessionView} onClose={() => setTimeEntrySource(undefined)} />
    </section>
  );
}

/**
 * Lets the focus follow the selection where the list is its place: onto the row of the decision point shown without a sidebar of
 * its own, or onto the list itself when no decision point is left (`decisionPointFocus.ts`).
 *
 * @returns The ref for the list's region.
 */
function useListFocus(shownDecisionPoint: FileDecisionPoint | null) {
  const ref = useRef<HTMLElement>(null);
  const focusSerial = useDecisionPointFocusSerial();
  const rowDecisionPointId =
    shownDecisionPoint && !hasConflictInspector(shownDecisionPoint) ? shownDecisionPoint.id : null;
  const isListTarget = shownDecisionPoint === null;
  // Syncs the focus with a request to move it (`requestDecisionPointFocus`): to the list when no decision point is open, else to the
  // row of the decision point shown when it has no sidebar of its own.
  useEffect(() => {
    if (focusSerial === 0) return;
    if (isListTarget) {
      if (takeDecisionPointFocusRequest(null)) ref.current?.focus();
    } else if (rowDecisionPointId !== null && takeDecisionPointFocusRequest(rowDecisionPointId)) {
      ref.current
        ?.querySelector<HTMLElement>(`[data-decision-point-id="${CSS.escape(rowDecisionPointId)}"] button`)
        ?.focus();
    }
  }, [focusSerial, rowDecisionPointId, isListTarget]);
  return ref;
}

/** What the list says when it has no row: nothing is left to decide, or the filter shows nothing. */
function EmptyListMessage({ isFiltered }: { isFiltered: boolean }) {
  return (
    <p className={styles.empty}>
      {isFiltered ? (
        <Trans comment="In the list of decision points while a filter is chosen that shows no decision point">
          Kein Punkt dieser Art.
        </Trans>
      ) : (
        <Trans comment="In the list of decision points when nothing is left: no contradiction, no file without a time">
          Nichts mehr zu entscheiden. Kein Widerspruch zwischen Zeitbelegen, keine Datei ohne Uhrzeit.
        </Trans>
      )}
    </p>
  );
}
