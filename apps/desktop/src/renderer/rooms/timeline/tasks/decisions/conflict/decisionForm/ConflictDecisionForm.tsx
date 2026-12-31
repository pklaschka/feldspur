/**
 * “Welche Uhrzeit gilt?” in the sidebar of a contradiction (`ConflictInspector`): the form that decides it.
 */
import { formatFileCount } from "../../../../../../i18n/index.ts";
import { Trans, useLingui } from "@lingui/react/macro";
import { useId, useState } from "react";
import type { SessionView } from "../../../../../../../shared/api/index.ts";
import { useCommand } from "../../../../../../commands/index.ts";
import { ErrorNote } from "../../../../../../errors/index.ts";
import { TimeEntry } from "../../../../../../files/index.ts";
import { Checkbox, TextArea } from "../../../../../../ui/index.ts";
import { TIMELINE_COMMANDS } from "../../../../commands.ts";
import { ConflictChoiceRadioGroup, NONE_OF_THE_CHOICES } from "./ConflictChoiceRadioGroup.tsx";
import type { ConflictChoice } from "../conflictChoices.ts";
import { ConflictDecisionButtons } from "./ConflictDecisionButtons.tsx";
import { ConflictDecisionKeysNote } from "./ConflictDecisionKeysNote.tsx";
import { ConflictDecisionReasonLabel } from "./ConflictDecisionReasonLabel.tsx";
import type { DecisionPoint } from "../../decisionPoints.ts";
import { useRecordConflictDecisionMutation } from "./useRecordConflictDecisionMutation.ts";
import { isRecording } from "../../../../../../model/index.ts";
import styles from "./ConflictDecisionForm.module.css";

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
export function ConflictDecisionForm(props: ConflictDecisionFormProps) {
  const { decisionPoint, choices, sessionView } = props;
  const { i18n } = useLingui();
  const { source, group } = decisionPoint;
  const reasonId = useId();
  const { recordDecision, recordDecisionMutation } = useRecordConflictDecisionMutation(
    decisionPoint,
    sessionView.session.id,
    props.onDecided,
  );
  const [pickedId, setPickedId] = useState<string>(
    choices.find((choice) => choice.isCurrent)?.evidenceId ?? NONE_OF_THE_CHOICES,
  );
  const [reason, setReason] = useState(props.initialReason ?? "");
  const [isForAll, setIsForAll] = useState(true);
  const [isTimeEntryOpen, setIsTimeEntryOpen] = useState(false);
  const pickedChoice = choices.find((choice) => choice.evidenceId === pickedId);
  const decide = (isMouseClick: boolean) => {
    if (!pickedChoice) return setIsTimeEntryOpen(true);
    recordDecision({ pickedChoice, reason, isForAll, isMouseClick });
  };
  useCommand(TIMELINE_COMMANDS.recordDecision, () => decide(false));
  const deviceLabel = group?.deviceLabel ?? "";
  const fileCountText = formatFileCount(decisionPoint.sources, i18n);
  return (
    <div className={styles.conflictDecisionForm}>
      <ConflictChoiceRadioGroup choices={choices} source={source} pickedId={pickedId} onPickedIdChange={setPickedId} />
      {group && pickedChoice && (
        <Checkbox className={styles.forAll} checked={isForAll} onChange={setIsForAll}>
          <Trans comment="Box in the sidebar of a group of similar contradictions; {fileCountText}: a count like “40 Videos”; {deviceLabel}: name of the device">
            Für alle {fileCountText} von {deviceLabel} gleich entscheiden
          </Trans>
        </Checkbox>
      )}
      <ConflictDecisionReasonLabel htmlFor={reasonId} />
      <TextArea id={reasonId} value={reason} onChange={(event) => setReason(event.target.value)} />
      <ConflictDecisionButtons
        hasPickedChoice={pickedChoice !== undefined}
        isDecisionPending={recordDecisionMutation.isPending}
        onRecord={decide}
        listenFromPlainDateTimeMs={isRecording(source) ? source.startPlainDateTimeMs : null}
      />
      {recordDecisionMutation.error != null && <ErrorNote error={recordDecisionMutation.error} />}
      <ConflictDecisionKeysNote />
      <TimeEntry
        source={isTimeEntryOpen ? source : undefined}
        sessionView={sessionView}
        onClose={() => setIsTimeEntryOpen(false)}
      />
    </div>
  );
}
