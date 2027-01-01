/**
 * “← Voriger Eintrag” and the main button “Nächster Eintrag →” (or “Fertig →”) at the bottom of the diary transcription
 * sheet.
 */
import { useLingui } from "@lingui/react/macro";
import type { ReactNode } from "react";
import { useCommandInfo } from "../../../../commands/index.ts";
import { Button, Kbd } from "../../../../ui/index.ts";
import { TRANSCRIPTION_COMMANDS } from "../../commands.ts";
import type { DiaryTranscriptionSteps } from "./useDiaryTranscriptionSteps.ts";
import styles from "./DiaryTranscriptionStepButtons.module.css";

/** Properties of `DiaryTranscriptionStepButtons`. */
export interface DiaryTranscriptionStepButtonsProps {
  steps: Pick<DiaryTranscriptionSteps, "isFinishing" | "canShowNext" | "showNext" | "showPrevious" | "neighbours">;
  /** Saving failed: going on waits until the text is saved. */
  isBlocked: boolean;
  /** A control between the two buttons, such as “Text löschen…” of a context text. */
  children?: ReactNode;
}

/**
 * The two buttons that lead through typing up: “Voriger Eintrag” (off at the first entry; its key Mod + Shift + Enter
 * is listed only in the key sheet) and the main button “Nächster Eintrag” with its key Mod + Enter on it, which reads
 * “Fertig” once nothing else waits to be typed up. Both run the room's commands, so button and key do the same.
 */
export function DiaryTranscriptionStepButtons(props: DiaryTranscriptionStepButtonsProps) {
  const { t } = useLingui();
  const { steps } = props;
  const previousInfo = useCommandInfo(TRANSCRIPTION_COMMANDS.showPreviousDiaryEntry);
  const nextInfo = useCommandInfo(TRANSCRIPTION_COMMANDS.showNextDiaryEntry);
  return (
    <div className={styles.diaryTranscriptionStepButtons}>
      <Button
        icon="back"
        disabled={steps.neighbours.previousDiaryEntry === null || props.isBlocked}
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
                "Main button of the diary transcription sheet once no other diary entry waits to be typed up: saves and shows the tally; pressed again it leads on to the room “Vorschau”",
              message: "Fertig",
            })
          : nextInfo.label}
        {nextInfo.keyParts && <Kbd className={styles.key} keys={nextInfo.keyParts} />}
      </Button>
    </div>
  );
}
