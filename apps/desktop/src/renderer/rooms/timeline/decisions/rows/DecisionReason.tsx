import { Trans } from "@lingui/react/macro";
import styles from "./DecisionReason.module.css";

/**
 * “ · Begründung: „…““ behind what applies in the row of a decided decision point: the reason the researcher wrote
 * down.
 */
export function DecisionReason({ reason }: { reason: string }) {
  return (
    <small className={styles.decisionReason}>
      {" · "}
      <Trans comment="In the row of a decided decision point: the reason the researcher wrote down; {reason}: their words">
        Begründung: „{reason}“
      </Trans>
    </small>
  );
}
