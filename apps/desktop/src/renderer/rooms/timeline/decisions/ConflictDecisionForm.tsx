import { toMilliseconds } from "@feldspur/core/time";
import { Plural, Trans, useLingui } from "@lingui/react/macro";
import { useId, useState } from "react";
import type { SessionView } from "../../../../shared/api.ts";
import { useCommand, useCommandInfo } from "../../../commands/index.ts";
import { ErrorNote } from "../../../errors/index.ts";
import { isRecording, TimeEntry } from "../../../files/index.ts";
import { formatDurationWithUnit, formatUncertainty } from "../../../i18n/index.ts";
import { playback } from "../../../platform/index.ts";
import { announce, Button, Caption, Checkbox, Kbd, RadioGroup, TextArea } from "../../../ui/index.ts";
import { TIMELINE_COMMANDS } from "../commands.ts";
import { getEvidenceKindName } from "../evidenceKindText.ts";
import { useSessionChangeMutation } from "../useSessionChangeMutation.ts";
import type { ConflictChoice } from "./conflictChoices.ts";
import { useDecisionKeyHint } from "./DecisionKeyHint.tsx";
import type { DecisionPoint } from "./decisionPoints.ts";
import { formatFileCount, toPlainTimeStringWithSeconds } from "./decisionPointText.ts";
import styles from "./ConflictDecisionForm.module.css";

/** The choice “Keine der beiden”: no piece of evidence applies, a time is entered by hand. */
const NONE = "none";

/** From this uncertainty on a choice says how precise the place would be; below it the place counts as certain. */
const NOTABLE_UNCERTAINTY_MS = toMilliseconds({ seconds: 2 });

/** Properties of `ConflictDecisionForm`. */
export interface ConflictDecisionFormProps {
  decisionPoint: Extract<DecisionPoint, { kind: "conflict" }>;
  /** What the reason field starts with: the reason of the earlier decision when it is looked at anew. */
  initialReason?: string;
  choices: readonly ConflictChoice[];
  sessionView: SessionView;
  /** Called with the session's new view once the decision is stored: the selection moves on. */
  onDecided: (sessionView: SessionView) => void;
}

/**
 * “Welche Uhrzeit gilt?” in the sidebar of a contradiction: each piece of evidence as a choice with what it would do
 * to the file's place, “Keine der beiden” (then a time is entered by hand), a reason for the accompanying log, and
 * “Entscheidung festhalten” (`Mod+Enter`, also from the reason field). A group is decided for all its files alike
 * unless the box is cleared. “Anhören” plays the axis from where the file lies. Starts with the piece the place rests
 * on now; an error stays below the buttons.
 */
// long-function: one form whose parts share the picked choice and the reason
export function ConflictDecisionForm(props: ConflictDecisionFormProps) {
  const { decisionPoint, choices, sessionView, onDecided } = props;
  const { i18n, t } = useLingui();
  const { source, group } = decisionPoint;
  const reasonId = useId();
  const sessionChangeMutation = useSessionChangeMutation(sessionView.session.id);
  const keyHint = useDecisionKeyHint();
  const [pickedId, setPickedId] = useState<string>(choices.find((choice) => choice.isCurrent)?.evidenceId ?? NONE);
  const [reason, setReason] = useState(props.initialReason ?? "");
  const [isForAll, setIsForAll] = useState(true);
  const [isTimeEntryOpen, setIsTimeEntryOpen] = useState(false);
  const choiceCount = choices.length;
  const pickedChoice = choices.find((choice) => choice.evidenceId === pickedId);
  const startPlainDateTimeMs = source.startPlainDateTimeMs;
  const decide = (isMouseClick: boolean) => {
    if (!pickedChoice) return setIsTimeEntryOpen(true);
    if (startPlainDateTimeMs === null || sessionChangeMutation.isPending) return;
    if (isMouseClick) keyHint.countMouseConfirmation();
    const trimmedReason = reason.trim();
    sessionChangeMutation.mutate(
      group && isForAll
        ? (platform) =>
            platform.decideMany({
              sourceIds: decisionPoint.sources.map((groupSource) => groupSource.id),
              kind: pickedChoice.kind,
              reason: trimmedReason,
            })
        : (platform) =>
            platform.decidePlacement({
              sourceId: source.id,
              evidenceId: pickedChoice.evidenceId,
              expectedStartPlainDateTimeMs: startPlainDateTimeMs,
              reason: trimmedReason,
            }),
      {
        onSuccess: (newSessionView) => {
          announce(
            t({
              comment: "Read out after a decision on a contradiction was stored",
              message: "Entscheidung festgehalten.",
            }),
          );
          onDecided(newSessionView);
        },
      },
    );
  };
  useCommand(TIMELINE_COMMANDS.recordDecision, () => decide(false));
  const confirmInfo = useCommandInfo(TIMELINE_COMMANDS.recordDecision);
  const nextKeys = useCommandInfo(TIMELINE_COMMANDS.showNextDecisionPoint).keyParts;
  const previousKeys = useCommandInfo(TIMELINE_COMMANDS.showPreviousDecisionPoint).keyParts;
  const fileLabel = source.label;
  const deviceLabel = group?.deviceLabel ?? "";
  const fileCountText = formatFileCount(decisionPoint.sources, i18n);
  return (
    <div className={styles.conflictDecisionForm}>
      <RadioGroup
        appearance="cards"
        legend={
          <Caption>
            <Trans comment="Heading above the choices in the sidebar of a contradiction">Welche Uhrzeit gilt?</Trans>
          </Caption>
        }
        value={pickedId}
        onChange={setPickedId}
        options={[
          ...choices.map((choice) => ({
            value: choice.evidenceId,
            label: <ChoiceLabel choice={choice} />,
            description: <ChoiceConsequence choice={choice} fileLabel={fileLabel} />,
          })),
          {
            value: NONE,
            label: (
              <strong>
                <Plural
                  comment="The last choice in the sidebar of a contradiction: none of the pieces of evidence applies"
                  value={choiceCount}
                  _2="Keine der beiden"
                  other="Keine davon"
                />
              </strong>
            ),
            description: isRecording(source) ? (
              <Trans comment="Below the choice “Keine der beiden” in the sidebar of a contradiction of a recording">
                Uhrzeit von Hand eintragen oder Ansage markieren
              </Trans>
            ) : (
              <Trans comment="Below the choice “Keine der beiden” in the sidebar of a contradiction of a photo">
                Uhrzeit von Hand eintragen
              </Trans>
            ),
          },
        ]}
      />
      {group && pickedChoice && (
        <Checkbox className={styles.forAll} checked={isForAll} onChange={setIsForAll}>
          <Trans comment="Box in the sidebar of a group of similar contradictions; {fileCountText}: a count like “40 Videos”; {deviceLabel}: name of the device">
            Für alle {fileCountText} von {deviceLabel} gleich entscheiden
          </Trans>
        </Checkbox>
      )}
      <label htmlFor={reasonId} className={styles.reasonLabel}>
        <Caption>
          <Trans comment="Label of the field for the reason of a decision in the sidebar of a contradiction">
            Begründung
          </Trans>
        </Caption>{" "}
        <Trans comment="After the label “Begründung” in the sidebar of a contradiction: the field may stay empty, its text goes into the accompanying log">
          · freiwillig, steht im Begleitprotokoll
        </Trans>
      </label>
      <TextArea id={reasonId} value={reason} onChange={(event) => setReason(event.target.value)} />
      <div className={styles.buttons}>
        <Button
          variant="primary"
          aria-keyshortcuts={confirmInfo.ariaKeys}
          aria-haspopup={pickedChoice ? undefined : "dialog"}
          disabled={sessionChangeMutation.isPending}
          onClick={(event) => decide(event.detail > 0)}
        >
          {pickedChoice ? (
            <Trans comment="Main button in the sidebar of a contradiction: stores the decision">
              Entscheidung festhalten
            </Trans>
          ) : (
            <Trans comment="Main button in the sidebar of a contradiction while “Keine der beiden” is chosen: opens the dialog that enters a time by hand">
              Uhrzeit eintragen
            </Trans>
          )}
        </Button>
        {isRecording(source) && startPlainDateTimeMs !== null && (
          <Button
            icon="headphones"
            onClick={() => {
              playback.seek(startPlainDateTimeMs);
              playback.play();
            }}
          >
            <Trans comment="Button in the sidebar of a contradiction: plays the time axis from where the file lies">
              Anhören
            </Trans>
          </Button>
        )}
      </div>
      {sessionChangeMutation.error != null && <ErrorNote error={sessionChangeMutation.error} />}
      <p className={styles.keys}>
        <Trans comment="Foot of the sidebar of a contradiction; <0/>, <1/>, <2/>: keys">
          Lässt sich jederzeit zurücknehmen. Festhalten mit <Kbd keys={confirmInfo.keyParts} />, nächster Punkt mit{" "}
          <Kbd keys={nextKeys} />, zurück mit <Kbd keys={previousKeys} />
        </Trans>
      </p>
      <TimeEntry
        source={isTimeEntryOpen ? source : undefined}
        sessionView={sessionView}
        onClose={() => setIsTimeEntryOpen(false)}
      />
    </div>
  );
}

/** “Dateiname: Beginn 10:24:12”: the kind of a piece of evidence and where the file would begin if it applied. */
function ChoiceLabel({ choice }: { choice: ConflictChoice }) {
  const { i18n } = useLingui();
  const kindName = getEvidenceKindName(choice.kind, i18n);
  const timeText = toPlainTimeStringWithSeconds(choice.startPlainDateTimeMs);
  return (
    <strong>
      <Trans comment="A choice in the sidebar of a contradiction; {kindName}: kind of time evidence like “Dateiname”; {timeText}: a time like 10:24:12">
        {kindName}: Beginn {timeText}
      </Trans>
    </strong>
  );
}

/** What follows from a choice: the file stays or moves by so much, and how precise its place would be. */
function ChoiceConsequence({ choice, fileLabel }: { choice: ConflictChoice; fileLabel: string }) {
  const { i18n } = useLingui();
  const distanceText = formatDurationWithUnit(Math.abs(choice.moveMs), i18n);
  const precision =
    choice.uncertaintyMs > NOTABLE_UNCERTAINTY_MS ? formatUncertainty(choice.uncertaintyMs, i18n) : null;
  return (
    <>
      {choice.isCurrent ? (
        <Trans comment="Below a choice in the sidebar of a contradiction: what follows; {fileLabel}: short label of the file like V-03">
          dann bleibt {fileLabel}, wo es jetzt liegt
        </Trans>
      ) : choice.moveMs > 0 ? (
        <Trans comment="Below a choice in the sidebar of a contradiction: what follows; {fileLabel}: short label of the file like V-03; {distanceText}: like 7:28 Min.">
          dann rückt {fileLabel} um {distanceText} nach hinten
        </Trans>
      ) : (
        <Trans comment="Below a choice in the sidebar of a contradiction: what follows; {fileLabel}: short label of the file like V-03; {distanceText}: like 7:28 Min.">
          dann rückt {fileLabel} um {distanceText} nach vorn
        </Trans>
      )}
      {precision !== null && (
        <>
          {" "}
          <Trans comment="After what follows from a choice in the sidebar of a contradiction: how precise the place would be; {precision}: like ±5 Min.">
            und liegt auf {precision} genau
          </Trans>
        </>
      )}
    </>
  );
}
