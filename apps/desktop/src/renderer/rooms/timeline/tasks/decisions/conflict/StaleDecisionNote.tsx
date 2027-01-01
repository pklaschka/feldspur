import { Trans, useLingui } from "@lingui/react/macro";
import type { SourceView } from "../../../../../../shared/api/index.ts";
import { formatDateTime, formatDurationWithUnit } from "../../../../../i18n/index.ts";
import { NoValue, Note } from "../../../../../ui/index.ts";
import { getEvidenceKindName } from "../../../../../files/index.ts";
import { toPlainTimeStringWithSeconds } from "../decisionPointText.ts";
import styles from "./StaleDecisionNote.module.css";

/**
 * What changed since the decision, in the sidebar of a contradiction that is to be looked at anew: a note that names
 * when the decision was made and, per piece of evidence, that it is new or deviates differently than back then.
 */
export function StaleDecisionNote({ source }: { source: SourceView }) {
  const { i18n } = useLingui();
  const decidedAt = source.decision?.at ?? null;
  const decidedAtText = decidedAt === null ? "" : formatDateTime(decidedAt, i18n.locale);
  return (
    <Note tone="warn" className={styles.staleDecisionNote}>
      <p>
        {decidedAt === null ? (
          <Trans comment="Sidebar of a contradiction whose decision needs a second look">
            Seit deiner Entscheidung hat sich etwas geändert:
          </Trans>
        ) : (
          <Trans comment="Sidebar of a contradiction whose decision needs a second look; {decidedAtText}: day and time of the decision">
            Seit deiner Entscheidung vom <time dateTime={decidedAt}>{decidedAtText}</time> Uhr hat sich etwas geändert:
          </Trans>
        )}
      </p>
      <ul className={styles.changes}>
        {source.conflict.staleBecause.map((change) => (
          <li key={change.evidenceId}>
            <StaleChangeSentence change={change} source={source} />
          </li>
        ))}
      </ul>
    </Note>
  );
}

/**
 * One change since the decision: a piece of evidence that is new (“Neu: Metadaten nennt Beginn 10:31:40.”), or one
 * that deviates by another amount than back then.
 */
function StaleChangeSentence(props: { change: SourceView["conflict"]["staleBecause"][number]; source: SourceView }) {
  const { change, source } = props;
  const { i18n } = useLingui();
  // The view sends the evidence of every change along; without it the general name “Zeitbeleg” stands.
  const evidence = source.evidence.find((candidate) => candidate.id === change.evidenceId);
  const evidenceKindName = getEvidenceKindName(evidence?.evidenceKind ?? "", i18n);
  if (change.decidedDifferenceMs === null) {
    const timeText = evidence?.compare ? (
      toPlainTimeStringWithSeconds(evidence.compare.startPlainDateTimeMs)
    ) : (
      <NoValue>
        <Trans comment="Read out by screen readers in place of a dash, in “Neu: Metadaten nennt Beginn –.”">
          unbekannt
        </Trans>
      </NoValue>
    );
    return (
      <Trans comment="Sidebar of a contradiction to look at anew: a piece of evidence that is new since the decision; {evidenceKindName}: like “Metadaten”; {timeText}: like 10:31:40">
        Neu: {evidenceKindName} nennt Beginn {timeText}.
      </Trans>
    );
  }
  const currentText = formatDurationWithUnit(Math.abs(change.currentDifferenceMs), i18n);
  const decidedText = formatDurationWithUnit(Math.abs(change.decidedDifferenceMs), i18n);
  return (
    <Trans comment="Sidebar of a contradiction to look at anew: a piece of evidence deviates differently than at the decision; {evidenceKindName}: like “Metadaten”; {currentText}, {decidedText}: like 7:28 Min.">
      {evidenceKindName} weicht jetzt um {currentText} ab statt um {decidedText}.
    </Trans>
  );
}
