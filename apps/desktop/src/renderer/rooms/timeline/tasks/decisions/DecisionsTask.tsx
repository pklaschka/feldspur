/**
 * The task “Zu entscheiden” in the task panel (`/session/<session>/timeline/decisions`): what only the researcher can
 * decide, decision point by decision point (design `zeitachse-pruefen`).
 */
import { Trans, useLingui } from "@lingui/react/macro";
import { useSearch } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import type { SessionView, SourceView } from "../../../../../shared/api/index.ts";
import { useCommand } from "../../../../commands/index.ts";
import { ErrorNote } from "../../../../errors/index.ts";
import { TimeEntry } from "../../../../files/index.ts";
import { TIMELINE_COMMANDS } from "../../commands.ts";
import { useTaskSessionView } from "../taskParts/index.ts";
import {
  filterDecisionPoints,
  hasConflictInspector,
  isOpenDecisionPoint,
  type DecisionPoint,
  type FileDecisionPoint,
} from "./decisionPoints.ts";
import { DecisionKeyHint, useDecisionKeyHint } from "./DecisionKeyHint.tsx";
import { DecisionPointFilters } from "./DecisionPointFilters.tsx";
import { DecisionPointRow } from "./rows/index.ts";
import type { DecisionsTaskSearch } from "./decisionsTaskSearch.ts";
import { takeDecisionPointFocusRequest, useDecisionPointFocusSerial } from "./decisionPointFocus.ts";
import { useDecisionPointActionsMutation } from "./useDecisionPointActionsMutation.ts";
import { useDecisionPoints } from "./useDecisionPoints.ts";
import styles from "./DecisionsTask.module.css";

/** Properties of `DecisionPointList`. */
interface DecisionPointListProps {
  sessionView: SessionView;
  decisionPointNavigation: ReturnType<typeof useDecisionPoints>;
}

/**
 * The task “Zu entscheiden”, the content of the task panel at `/session/<session>/timeline/decisions` (a child route of
 * the room): the filters with their counts (`?filter=`) and the list of decision points (`DecisionPointRow`); head and
 * sentence are the panel's (`TaskPanel`). Says what “Nächster Punkt” in the head does (`DecisionsTaskTools`; `N`, Shift
 * `N` goes back). A contradiction is decided in the sidebar the room shows for the decision point shown
 * (`ConflictInspector`); a file without a time and an uncertain place are settled right in their rows. `Mod+Enter` on an
 * open uncertain place is “Lage passt” and goes on. Reads the session's view itself; the room's route has loaded it.
 */
export function DecisionsTask() {
  const sessionView = useTaskSessionView();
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
  return <DecisionPointList sessionView={sessionView} decisionPointNavigation={decisionPointNavigation} />;
}

/**
 * The filters, the list of decision points with what its rows do (`useDecisionPointActionsMutation`), the key hint and
 * the dialog “Uhrzeit eintragen”. An error of a change stands above the list until the next change.
 */
function DecisionPointList({ sessionView, decisionPointNavigation }: DecisionPointListProps) {
  const { t } = useLingui();
  const { filter }: DecisionsTaskSearch = useSearch({ strict: false });
  const { decisionPoints, shownDecisionPoint } = decisionPointNavigation;
  const keyHint = useDecisionKeyHint();
  const [timeEntrySource, setTimeEntrySource] = useState<SourceView>();
  const listRef = useListFocus(shownDecisionPoint);
  const { decisionPointActions, confirmPlace, sessionChangeMutation } = useDecisionPointActionsMutation({
    sessionId: sessionView.session.id,
    decisionPointNavigation,
    keyHint,
    listRef,
    onEnterTime: setTimeEntrySource,
  });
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
              isOpen={isShownDecisionPoint(decisionPoint, shownDecisionPoint)}
              sessionView={sessionView}
              {...decisionPointActions}
            />
          ))}
        </ul>
      )}
      <TimeEntry source={timeEntrySource} sessionView={sessionView} onClose={() => setTimeEntrySource(undefined)} />
    </section>
  );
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

/**
 * Lets the focus follow the selection where the list is its place: onto the row of the decision point shown without a
 * sidebar of its own, or onto the list itself when no decision point is left (`decisionPointFocus.ts`).
 *
 * @returns The ref for the list's region.
 */
function useListFocus(shownDecisionPoint: FileDecisionPoint | null) {
  const ref = useRef<HTMLElement>(null);
  const focusSerial = useDecisionPointFocusSerial();
  const rowDecisionPointId =
    shownDecisionPoint && !hasConflictInspector(shownDecisionPoint) ? shownDecisionPoint.id : null;
  const isListTarget = shownDecisionPoint === null;
  // Syncs the focus with a request to move it (`requestDecisionPointFocus`): to the list when no decision point is
  // open, else to the row of the decision point shown when it has no sidebar of its own.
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

/** Whether a row is that of the decision point shown; one that waits for a clock is never shown by itself. */
function isShownDecisionPoint(decisionPoint: DecisionPoint, shownDecisionPoint: FileDecisionPoint | null): boolean {
  return (
    shownDecisionPoint !== null && decisionPoint.kind !== "waitsForClock" && decisionPoint.id === shownDecisionPoint.id
  );
}
