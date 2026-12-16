import type { MessageDescriptor } from "@lingui/core";
import type { EvidenceKind } from "@feldspur/core";
import { msg } from "@lingui/core/macro";
import { Trans, useLingui } from "@lingui/react/macro";
import { toPlainTimeString } from "@feldspur/core/time";
import type { EvidenceView } from "../../../shared/api.ts";
import { formatDurationShort, formatDurationDigitsWithDays } from "../../i18n/index.ts";
import { Badge, Switch } from "../../ui/index.ts";
import { getEvidenceTimes } from "./fileInspector.ts";
import styles from "./EvidenceListItem.module.css";

/** The kinds of time evidence by their names in the list, one for each kind `packages/core` knows. */
const EVIDENCE_KIND_TEXT = {
  // lingui-set comment="Sidebar of a file on the time axis, list “Zeitbelege”: name of a kind of time evidence"
  metadata: msg`Metadaten`,
  filename: msg`Dateiname`,
  spoken: msg`Angesagte Uhrzeit`,
  anchor: msg`Anker`,
  manual: msg`Von Hand eingetragen`,
  checked: msg`Von dir geprüft`,
  // lingui-reset
} as const satisfies Record<EvidenceKind, MessageDescriptor>;

/** The view types the kind only as text: is it one of the kinds with a name? */
const isNamedEvidenceKind = (kind: string): kind is keyof typeof EVIDENCE_KIND_TEXT =>
  Object.hasOwn(EVIDENCE_KIND_TEXT, kind);

/** Properties of `EvidenceListItem`. */
export interface EvidenceListItemProps {
  evidence: EvidenceView;
  /** Switches the evidence on or off for the file's place. */
  onEnabledChange: (evidenceId: string, isEnabled: boolean) => void;
}

/**
 * One piece of time evidence in the sidebar of a file: a switch with the kind's name that takes it in or out of the
 * reckoning, what it states, and at the end whether it counts: a badge “gilt” with how exact it is on the one the
 * file's place rests on. Evidence derived from an anchor cannot be switched off here: the anchor is deleted on
 * the axis.
 */
export function EvidenceListItem({ evidence, onEnabledChange }: EvidenceListItemProps) {
  const { i18n, t } = useLingui();
  const kindName = isNamedEvidenceKind(evidence.kind)
    ? i18n._(EVIDENCE_KIND_TEXT[evidence.kind])
    : t({ comment: "Name of a piece of time evidence of a kind Feldspur has no name for", message: "Zeitbeleg" });
  const toleranceText = formatDurationShort(evidence.uncertaintyMs, i18n.locale);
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
          <strong>{kindName}</strong>
        </Switch>
        <EvidenceSentence evidence={evidence} />
      </div>
      <p className={styles.standing}>
        {evidence.chosen ? (
          <Badge tone="accent">
            <Trans comment="Badge at the end of a line of time evidence: the file's place rests on this one; {toleranceText}: how exact, like “1 Sek.”">
              gilt ± {toleranceText}
            </Trans>
          </Badge>
        ) : evidence.enabled ? (
          <span aria-hidden="true">–</span>
        ) : (
          <Trans comment="At the end of a line of time evidence: it is switched off and does not count">aus</Trans>
        )}
      </p>
    </li>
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
          nennt {observedPlainTimeString}
        </Trans>
      ) : evidenceTimes.deviceClockOffsetMs > 0 ? (
        <Trans comment="Below a piece of time evidence read off a device clock: the time the device shows, and how far its clock runs ahead; {clockOffsetDigits}: like 2:47">
          Gerät sagt {observedPlainTimeString}, es geht {clockOffsetDigits} vor
        </Trans>
      ) : (
        <Trans comment="Below a piece of time evidence read off a device clock: the time the device shows, and how far its clock runs behind; {clockOffsetDigits}: like 2:47">
          Gerät sagt {observedPlainTimeString}, es geht {clockOffsetDigits} nach
        </Trans>
      )}
    </p>
  );
}
