import { Trans, useLingui } from "@lingui/react/macro";
import { toPlainTimeString } from "@feldspur/core/time";
import type { EvidenceView } from "../../../shared/api/index.ts";
import { formatDurationDigitsWithDays, formatUncertainty } from "../../i18n/index.ts";
import { Badge, IconButton, NoValue, Switch } from "../../ui/index.ts";
import { getEvidenceKindName } from "./evidenceKindText.ts";
import { getEnteredPlainTimeString, getEvidenceTimes, isEnteredTimeEvidence } from "../placementEvidence.ts";
import styles from "./EvidenceListItem.module.css";

/** Properties of `EvidenceListItem`. */
export interface EvidenceListItemProps {
  evidence: EvidenceView;
  /** Switches the evidence on or off for the file's place. */
  onEnabledChange: (evidenceId: string, isEnabled: boolean) => void;
  /** Deletes a time evidence someone entered (`isEnteredTimeEvidence`); other evidence shows no button for it. */
  onDelete: (evidenceId: string) => void;
}

/**
 * One piece of a file's time evidence: a switch with the kind's name that takes it in or out of the
 * reckoning, what it states, and at the end whether it counts: a badge “gilt” with how exact it is on the one the
 * file's place rests on. A time evidence someone entered has a button beside it that deletes it. Evidence derived from
 * an anchor cannot be switched off here: the anchor is deleted on the axis.
 */
export function EvidenceListItem({ evidence, onEnabledChange, onDelete }: EvidenceListItemProps) {
  const { i18n } = useLingui();
  const evidenceKindName = getEvidenceKindName(evidence.evidenceKind, i18n);
  const uncertainty = formatUncertainty(evidence.uncertaintyMs, i18n);
  return (
    <li className={styles.evidenceListItem}>
      <div className={styles.text}>
        <Switch
          checked={evidence.enabled}
          // Not while a change is on its way: a switch that turns disabled loses the keyboard's focus. The list
          // ignores a second change until the first is done.
          disabled={evidence.derived}
          onChange={(isEnabled) => onEnabledChange(evidence.id, isEnabled)}
        >
          <strong>{evidenceKindName}</strong>
        </Switch>
        <EvidenceSentence evidence={evidence} />
      </div>
      <p className={styles.standing}>
        {evidence.chosen ? (
          <Badge tone="accent">
            <Trans comment="Badge at the end of a line of time evidence: the file's place rests on this one; {uncertainty}: how exact, like “1 s”">
              gilt ± {uncertainty}
            </Trans>
          </Badge>
        ) : evidence.enabled ? (
          <NoValue>
            <Trans comment="Read out by screen readers in place of a dash at the end of a line of time evidence: it is switched on, but the file's place rests on another one">
              gilt hier nicht
            </Trans>
          </NoValue>
        ) : (
          <Trans comment="At the end of a line of time evidence: it is switched off and does not count">aus</Trans>
        )}
      </p>
      {isEnteredTimeEvidence(evidence) && (
        <DeleteTimeEvidenceButton
          enteredPlainTimeString={getEnteredPlainTimeString(evidence)}
          onDelete={() => onDelete(evidence.id)}
        />
      )}
    </li>
  );
}

/** The button that deletes a time evidence someone entered, named after the time it names. */
function DeleteTimeEvidenceButton(props: { enteredPlainTimeString: string; onDelete: () => void }) {
  const { t } = useLingui();
  const { enteredPlainTimeString } = props;
  return (
    <IconButton
      className={styles.deleteButton}
      icon="trash"
      size="sm"
      variant="ghost"
      label={t({
        comment:
          "Button at a time evidence someone entered for a file: deletes it at once, a message with “Rückgängig” follows; {enteredPlainTimeString}: the time, hh:mm:ss",
        message: `Zeitbeleg ${enteredPlainTimeString} löschen`,
      })}
      onClick={props.onDelete}
    />
  );
}

/** What the evidence states: the time it names and, for a device clock that is corrected, by how much. */
function EvidenceSentence({ evidence }: { evidence: EvidenceView }) {
  const { i18n } = useLingui();
  const evidenceTimes = getEvidenceTimes(evidence);
  if (!evidenceTimes) return null;
  const observedPlainTimeString = toPlainTimeString(evidenceTimes.observedPlainDateTimeMs);
  const clockOffsetDigits = formatDurationDigitsWithDays(Math.abs(evidenceTimes.deviceClockOffsetMs), i18n.locale);
  return (
    <p className={styles.evidenceSentence}>
      {evidenceTimes.deviceClockOffsetMs === 0 ? (
        <Trans comment="Below a piece of time evidence: the time it names, hh:mm:ss">
          nennt <time dateTime={observedPlainTimeString}>{observedPlainTimeString}</time>
        </Trans>
      ) : evidenceTimes.deviceClockOffsetMs > 0 ? (
        <Trans comment="Below a piece of time evidence read off a device clock: the time the device shows, and how far its clock runs ahead; {clockOffsetDigits}: like 2:47">
          Gerät sagt <time dateTime={observedPlainTimeString}>{observedPlainTimeString}</time>, es geht{" "}
          {clockOffsetDigits} vor
        </Trans>
      ) : (
        <Trans comment="Below a piece of time evidence read off a device clock: the time the device shows, and how far its clock runs behind; {clockOffsetDigits}: like 2:47">
          Gerät sagt <time dateTime={observedPlainTimeString}>{observedPlainTimeString}</time>, es geht{" "}
          {clockOffsetDigits} nach
        </Trans>
      )}
    </p>
  );
}
