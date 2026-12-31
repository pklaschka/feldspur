/**
 * The label of the reason field in the sidebar of a contradiction (`ConflictDecisionForm`).
 */
import { Trans } from "@lingui/react/macro";
import { Caption } from "../../../../../../ui/index.ts";
import styles from "./ConflictDecisionReasonLabel.module.css";

/**
 * The `<label>` “Begründung · freiwillig, steht im Begleitprotokoll” above the field for the reason of a decision.
 *
 * @param htmlFor The id of the field it names.
 */
export function ConflictDecisionReasonLabel({ htmlFor }: { htmlFor: string }) {
  return (
    <label htmlFor={htmlFor} className={styles.conflictDecisionReasonLabel}>
      <Caption>
        <Trans comment="Label of the field for the reason of a decision in the sidebar of a contradiction">
          Begründung
        </Trans>
      </Caption>{" "}
      <Trans comment="After the label “Begründung” in the sidebar of a contradiction: the field may stay empty, its text goes into the accompanying log">
        · freiwillig, steht im Begleitprotokoll
      </Trans>
    </label>
  );
}
