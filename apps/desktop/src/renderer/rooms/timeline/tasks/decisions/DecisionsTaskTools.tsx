import { Trans } from "@lingui/react/macro";
import { useCommandInfo } from "../../../../commands/index.ts";
import { CommandButton, Kbd } from "../../../../ui/index.ts";
import { TIMELINE_COMMANDS } from "../../commands.ts";
import styles from "./DecisionsTaskTools.module.css";

/**
 * What the task “Zu entscheiden” puts into the head of the task panel: “Nächster Punkt” with its key; it pushes help and
 * folding to the right end. What the button does, the task attaches (`DecisionsTask`).
 */
export function DecisionsTaskTools() {
  const { keyParts } = useCommandInfo(TIMELINE_COMMANDS.showNextDecisionPoint);
  return (
    <span className={styles.decisionsTaskTools}>
      <CommandButton command={TIMELINE_COMMANDS.showNextDecisionPoint} size="sm">
        <Trans comment="Button in the head of the task “Zu entscheiden”: selects the next decision point that waits for a decision; its key stands beside it">
          Nächster Punkt
        </Trans>
        <Kbd keys={keyParts} />
      </CommandButton>
    </span>
  );
}
