import { Trans, useLingui } from "@lingui/react/macro";
import type { EvidenceView, SourceView } from "../../../shared/api/index.ts";
import { formatUncertainty } from "../../i18n/index.ts";
import { Button, FieldGroup } from "../../ui/index.ts";
import styles from "./EnteredTimeEvidenceList.module.css";
import { getEnteredPlainTimeString, getEvidenceInListOrder, isEnteredTimeEvidence } from "../placementEvidence.ts";

/**
 * The line “Schon eingetragen” of the dialog “Uhrzeit eintragen”: the time evidence someone entered for the file so
 * far, each piece with how exact it is and a button that deletes it. The one the file's place rests on stands first.
 * Renders nothing while there is none.
 */
export function EnteredTimeEvidenceList(props: { source: SourceView; onDelete: (evidenceId: string) => void }) {
  const enteredTimeEvidenceList = getEvidenceInListOrder(props.source.evidence).filter(isEnteredTimeEvidence);
  if (enteredTimeEvidenceList.length === 0) return null;
  return (
    <FieldGroup
      layout="row"
      label={
        <Trans comment="Entering a time by hand: label of the line with the time evidence entered for the file before">
          Schon eingetragen
        </Trans>
      }
    >
      <ul className={styles.enteredTimeEvidenceList}>
        {enteredTimeEvidenceList.map((evidence) => (
          <EnteredTimeEvidenceListItem
            key={evidence.id}
            evidence={evidence}
            onDelete={() => props.onDelete(evidence.id)}
          />
        ))}
      </ul>
    </FieldGroup>
  );
}

/**
 * One time evidence entered before: the time it names, how exact it is and whether it was said in the recording, and
 * “Löschen”.
 */
function EnteredTimeEvidenceListItem({ evidence, onDelete }: { evidence: EvidenceView; onDelete: () => void }) {
  const { i18n, t } = useLingui();
  const enteredPlainTimeString = getEnteredPlainTimeString(evidence);
  const uncertainty = formatUncertainty(evidence.uncertaintyMs, i18n);
  return (
    <li className={styles.enteredTimeEvidence}>
      <time dateTime={enteredPlainTimeString}>{enteredPlainTimeString}</time>
      <small className={styles.exactness}>
        {evidence.evidenceKind === "spoken" ? (
          <Trans comment="Entering a time by hand, beside a time evidence entered before: it was said or shown in the recording; {uncertainty}: like “1 s”">
            angesagt, ± {uncertainty}
          </Trans>
        ) : (
          <Trans comment="Entering a time by hand, beside a time evidence entered before by hand; {uncertainty}: like “5 Min.”">
            von Hand, ± {uncertainty}
          </Trans>
        )}
      </small>
      <Button
        size="sm"
        icon="trash"
        aria-label={t({
          comment:
            "Button at a time evidence someone entered for a file: deletes it at once, a message with “Rückgängig” follows; {enteredPlainTimeString}: the time, hh:mm:ss",
          message: `Zeitbeleg ${enteredPlainTimeString} löschen`,
        })}
        onClick={onDelete}
      >
        <Trans comment="Button at a time evidence entered before for the file: deletes it">Löschen</Trans>
      </Button>
    </li>
  );
}
