/**
 * The line at the bottom of the sidebar of a contradiction (`ConflictDecisionForm`): taking back, and the keys.
 */
import { Trans } from "@lingui/react/macro";
import { useCommandInfo } from "../../../../../../commands/index.ts";
import { Kbd } from "../../../../../../ui/index.ts";
import { TIMELINE_COMMANDS } from "../../../../commands.ts";
import styles from "./ConflictDecisionKeysNote.module.css";

/**
 * “Lässt sich jederzeit zurücknehmen. Festhalten mit ⌘ Enter, nächster Punkt mit N, zurück mit ⇧ N”: the keys of the
 * commands `recordDecision`, `showNextDecisionPoint` and `showPreviousDecisionPoint`, as they are bound.
 */
export function ConflictDecisionKeysNote() {
  const recordKeys = useCommandInfo(TIMELINE_COMMANDS.recordDecision).keyParts;
  const nextKeys = useCommandInfo(TIMELINE_COMMANDS.showNextDecisionPoint).keyParts;
  const previousKeys = useCommandInfo(TIMELINE_COMMANDS.showPreviousDecisionPoint).keyParts;
  return (
    <p className={styles.conflictDecisionKeysNote}>
      <Trans comment="Footer of the sidebar of a contradiction; <0/>, <1/>, <2/>: keys">
        Lässt sich jederzeit zurücknehmen. Festhalten mit <Kbd keys={recordKeys} />, nächster Punkt mit{" "}
        <Kbd keys={nextKeys} />, zurück mit <Kbd keys={previousKeys} />
      </Trans>
    </p>
  );
}
