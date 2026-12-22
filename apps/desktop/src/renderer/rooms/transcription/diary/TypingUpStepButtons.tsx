/**
 * “← Voriger Eintrag” and the main button “Nächster Eintrag →” (or “Fertig →”) at the bottom of the typing-up sheet.
 */
import { Trans, useLingui } from "@lingui/react/macro";
import type { ReactNode } from "react";
import { useCommandInfo } from "../../../commands/index.ts";
import { Button, Kbd } from "../../../ui/index.ts";
import { TRANSCRIPTION_COMMANDS } from "../commands.ts";
import type { TypingUpSteps } from "./useTypingUpSteps.ts";
import styles from "./TypingUpStepButtons.module.css";

/** Properties of `TypingUpStepButtons`. */
export interface TypingUpStepButtonsProps {
  steps: Pick<TypingUpSteps, "isFinishing" | "canShowNext" | "showNext" | "showPrevious" | "neighbors">;
  /** Saving failed: going on waits until the text is saved. */
  isBlocked: boolean;
  /** A control between the two buttons, such as “Text löschen…” of a context text. */
  children?: ReactNode;
}

/**
 * The two buttons that lead through typing up: “Voriger Eintrag” (off at the first entry; its key Mod + Shift + Enter
 * stands only in the key sheet) and the main button “Nächster Eintrag” with its key Mod + Enter on it, which reads
 * “Fertig” once nothing else waits to be typed up. Both run the room's commands, so button and key do the same.
 */
export function TypingUpStepButtons(props: TypingUpStepButtonsProps) {
  const { t } = useLingui();
  const { steps } = props;
  const previousInfo = useCommandInfo(TRANSCRIPTION_COMMANDS.showPreviousDiaryEntry);
  const nextInfo = useCommandInfo(TRANSCRIPTION_COMMANDS.showNextDiaryEntry);
  return (
    <div className={styles.typingUpStepButtons}>
      <Button
        icon="back"
        disabled={steps.neighbors.previousStop === null || props.isBlocked}
        onClick={previousInfo.run}
      >
        {previousInfo.label}
      </Button>
      {props.children}
      <Button
        variant="primary"
        iconEnd="arrow"
        className={styles.next}
        disabled={!steps.canShowNext || props.isBlocked}
        aria-keyshortcuts={nextInfo.ariaKeys}
        onClick={nextInfo.run}
      >
        {steps.isFinishing
          ? t({
              comment:
                "Main button of the typing-up sheet once no other diary entry waits to be typed up: saves and shows the tally; pressed again it leads on to the room “Vorschau”",
              message: "Fertig",
            })
          : nextInfo.label}
        {nextInfo.keyParts && <Kbd className={styles.key} keys={nextInfo.keyParts} />}
      </Button>
    </div>
  );
}
