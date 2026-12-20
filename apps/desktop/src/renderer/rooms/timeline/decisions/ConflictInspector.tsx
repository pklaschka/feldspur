/**
 * The sidebar of a contradiction in the task “Zu entscheiden” (design `zeitachse-pruefen`): the pieces of time
 * evidence side by side, what probably causes the contradiction, and the decision. It stands where the sidebar of a
 * file stands otherwise, in three states: open, decided, and to be looked at anew.
 */
import { Plural, Trans, useLingui } from "@lingui/react/macro";
import { useEffect, useRef } from "react";
import type { SessionView, SourceView } from "../../../../shared/api.ts";
import { useEscapeCommand } from "../../../commands/index.ts";
import { ErrorNote } from "../../../errors/index.ts";
import { isRecording } from "../../../files/index.ts";
import { formatDateTime, formatDurationWithUnit } from "../../../i18n/index.ts";
import { announce, Badge, Button, CommandIconButton, Note } from "../../../ui/index.ts";
import { TIMELINE_COMMANDS } from "../commands.ts";
import { getEvidenceKindName } from "../evidenceKindText.ts";
import { useShowClocksTask } from "../useOpenTask.ts";
import { useSessionChangeMutation, type SessionChange } from "../useSessionChangeMutation.ts";
import { getChoiceDistanceMs, getConflictChoices, getLikelyCause, type ConflictChoice } from "./conflictChoices.ts";
import { ConflictDecisionForm } from "./ConflictDecisionForm.tsx";
import {
  findDecisionPointOfFile,
  getDecisionPoints,
  isOpenDecisionPoint,
  type InspectedDecisionPoint,
} from "./decisionPoints.ts";
import { EvidenceBand } from "./EvidenceBand.tsx";
import { LikelyCauseNote } from "./LikelyCauseNote.tsx";
import { requestPointFocus, takePointFocusRequest, usePointFocusSerial } from "./pointFocus.ts";
import { formatFileCount, formatPointTime } from "./pointText.ts";
import { useDecisionPoints } from "./useDecisionPoints.ts";
import styles from "./ConflictInspector.module.css";

/** Properties of `ConflictInspector`. */
export interface ConflictInspectorProps {
  /** The open point of the task “Zu entscheiden” (`hasConflictInspector`). */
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
 * to the next open point and the focus follows (`pointFocus.ts`). Esc or its close button closes it. Give it the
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
        comment: "Name of the sidebar that shows the open point of the task “Zu entscheiden”",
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
  const focusSerial = usePointFocusSerial();
  useEffect(() => {
    if (focusSerial !== 0 && takePointFocusRequest(pointId)) ref.current?.focus();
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

/** Properties the states of the sidebar share. */
interface PointBodyProps<Kind extends InspectedDecisionPoint["kind"]> {
  point: Extract<InspectedDecisionPoint, { kind: Kind }>;
  choices: readonly ConflictChoice[];
  sessionView: SessionView;
}

/** A contradiction that waits: sentence, band, distance, probable cause, and the form that decides it. */
function OpenConflict({ point, choices, sessionView }: PointBodyProps<"conflict">) {
  const { source } = point;
  const { planMoveOn } = useDecisionPoints(sessionView);
  const sessionChangeMutation = useSessionChangeMutation(sessionView.session.id);
  const showClocksTask = useShowClocksTask();
  const device = sessionView.devices.find((candidate) => candidate.id === source.deviceId) ?? null;
  const cause = getLikelyCause(source, choices, device);
  const isStale = source.conflict.state === "stale";
  /** Sets the cause right for the device; when that settles the point, the selection moves on. */
  const fixCause = (change: SessionChange) => {
    const moveOn = planMoveOn(point.id);
    sessionChangeMutation.mutate(change, {
      onSuccess: (newSessionView) => {
        const pointNow = findDecisionPointOfFile(getDecisionPoints(newSessionView), source.id);
        if (!pointNow || !isOpenDecisionPoint(pointNow)) moveOn(newSessionView);
      },
    });
  };
  return (
    <>
      <ConflictHeading point={point} choiceCount={choices.length} />
      {isStale && <StaleNote source={source} />}
      <EvidenceBand choices={choices} sourceKind={source.kind} />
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
        point={point}
        choices={choices}
        sessionView={sessionView}
        initialReason={isStale ? source.decision?.reason : undefined}
        onDecided={planMoveOn(point.id)}
      />
    </>
  );
}

/** The sentence on what is the matter, and for a group how many files more it holds for. */
function ConflictHeading({ point, choiceCount }: { point: PointBodyProps<"conflict">["point"]; choiceCount: number }) {
  const { i18n } = useLingui();
  const otherSources = point.sources.filter((groupSource) => groupSource.id !== point.source.id);
  const otherCountText = otherSources.length > 0 ? formatFileCount(otherSources, i18n) : "";
  const deviceLabel = point.group?.deviceLabel ?? "";
  return (
    <>
      <h2 className={styles.heading}>
        <Plural
          comment="Heading in the sidebar of a contradiction; the count is that of the pieces of time evidence that disagree"
          value={choiceCount}
          _2="Zwei Zeitbelege nennen verschiedene Uhrzeiten."
          other="Zeitbelege nennen verschiedene Uhrzeiten."
        />
      </h2>
      {otherSources.length > 0 && (
        <p className={styles.summary}>
          <Trans comment="Sidebar of a group of similar contradictions, below the heading; {otherCountText}: a count like “39 Videos”; {deviceLabel}: name of the device">
            Dasselbe bei {otherCountText} mehr von {deviceLabel}.
          </Trans>
        </p>
      )}
    </>
  );
}

/** “Abstand 7:28 Min. · das Video ist 7:28 Min. lang”: how far the times lie apart, beside the recording's length. */
function DistanceLine({ source, choices }: { source: SourceView; choices: readonly ConflictChoice[] }) {
  const { i18n } = useLingui();
  const distanceMs = getChoiceDistanceMs(choices) || Math.abs(source.conflict.worstDifferenceMs);
  const distanceText = formatDurationWithUnit(distanceMs, i18n);
  const lengthText =
    isRecording(source) && source.durationMs !== null ? formatDurationWithUnit(source.durationMs, i18n) : null;
  return (
    <p className={styles.summary}>
      {lengthText === null ? (
        <Trans comment="Sidebar of a contradiction, below the band of times; {distanceText}: like 7:28 Min.">
          Abstand {distanceText}
        </Trans>
      ) : source.kind === "video" ? (
        <Trans comment="Sidebar of a contradiction of a video, below the band of times; {distanceText}, {lengthText}: like 7:28 Min.">
          Abstand {distanceText} · das Video ist {lengthText} lang
        </Trans>
      ) : (
        <Trans comment="Sidebar of a contradiction of a sound recording, below the band of times; {distanceText}, {lengthText}: like 7:28 Min.">
          Abstand {distanceText} · die Aufnahme ist {lengthText} lang
        </Trans>
      )}
    </p>
  );
}

/** What changed since the decision, for a contradiction to be looked at anew. */
function StaleNote({ source }: { source: SourceView }) {
  const { i18n } = useLingui();
  const decidedAt = source.decision?.at ?? null;
  const decidedAtText = decidedAt === null ? null : formatDateTime(decidedAt, i18n.locale);
  return (
    <Note tone="warn" className={styles.note}>
      <p>
        {decidedAtText === null ? (
          <Trans comment="Sidebar of a contradiction whose decision needs a second look">
            Seit deiner Entscheidung hat sich etwas geändert:
          </Trans>
        ) : (
          <Trans comment="Sidebar of a contradiction whose decision needs a second look; {decidedAtText}: day and time of the decision">
            Seit deiner Entscheidung vom {decidedAtText} hat sich etwas geändert:
          </Trans>
        )}
      </p>
      <ul className={styles.changes}>
        {source.conflict.staleBecause.map((change) => {
          const evidence = source.evidence.find((candidate) => candidate.id === change.evidenceId);
          const kindName = getEvidenceKindName(evidence?.kind ?? "", i18n);
          const timeText = evidence?.compare ? formatPointTime(evidence.compare.startPlainDateTimeMs) : "–";
          const currentText = formatDurationWithUnit(Math.abs(change.currentDifferenceMs), i18n);
          const decidedText = formatDurationWithUnit(Math.abs(change.decidedDifferenceMs ?? 0), i18n);
          return (
            <li key={change.evidenceId}>
              {change.decidedDifferenceMs === null ? (
                <Trans comment="Sidebar of a contradiction to look at anew: a piece of evidence that is new since the decision; {kindName}: like “Metadaten”; {timeText}: like 10:31:40">
                  Neu: {kindName} nennt Beginn {timeText}.
                </Trans>
              ) : (
                <Trans comment="Sidebar of a contradiction to look at anew: a piece of evidence deviates differently than at the decision; {kindName}: like “Metadaten”; {currentText}, {decidedText}: like 7:28 Min.">
                  {kindName} weicht jetzt um {currentText} ab statt um {decidedText}.
                </Trans>
              )}
            </li>
          );
        })}
      </ul>
    </Note>
  );
}

/**
 * Taking a decision back: the point is open again, and its sidebar takes the focus, since the button is gone.
 *
 * @returns `takeBack` and the mutation, for its error and whether it runs.
 */
function useTakeBack(point: PointBodyProps<"decided">["point"], sessionId: string) {
  const { t } = useLingui();
  const sessionChangeMutation = useSessionChangeMutation(sessionId);
  const evidenceId = point.source.decision?.evidenceId;
  const takeBack = () => {
    if (evidenceId === undefined) return;
    sessionChangeMutation.mutate((platform) => platform.removeEvidence(evidenceId), {
      onSuccess: () => {
        announce(
          t({
            comment: "Read out after a decision on a file's place was taken back",
            message: "Entscheidung zurückgenommen.",
          }),
        );
        requestPointFocus(point.id);
      },
    });
  };
  return { takeBack, sessionChangeMutation };
}

/** A decided point: what applies, the reason, the times that still disagree, and the way back. */
function DecidedPoint({ point, choices, sessionView }: PointBodyProps<"decided">) {
  const { i18n } = useLingui();
  const { source } = point;
  const decision = source.decision;
  const { takeBack, sessionChangeMutation } = useTakeBack(point, sessionView.session.id);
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
        <Button disabled={sessionChangeMutation.isPending} onClick={takeBack}>
          <Trans comment="Button in the sidebar of a decided point: takes the decision back, the point is open again">
            Entscheidung zurücknehmen
          </Trans>
        </Button>
      </div>
      {sessionChangeMutation.error != null && <ErrorNote error={sessionChangeMutation.error} />}
    </>
  );
}
