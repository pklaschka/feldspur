import { useLingui } from "@lingui/react/macro";
import { FieldGroup, Segmented } from "../../../../../ui/index.ts";
import type { ObservedTimeSense } from "../../../anchorPoints.ts";
import styles from "./ObservedTimeSenseChoice.module.css";

/**
 * The choice for a video whether the time is seen at the point (a clock in the picture) or heard (said aloud): the
 * main process records the one as read off a clock, the other as announced.
 */
export function ObservedTimeSenseChoice(props: {
  chosenObservedTimeSense: ObservedTimeSense;
  onChange: (chosenObservedTimeSense: ObservedTimeSense) => void;
}) {
  const { t } = useLingui();
  const question = t({
    comment:
      "Question in “Anker setzen” below the field for the time at the point of a video; the answers are “Zu sehen” (a clock in the picture) and “Zu hören” (said aloud)",
    message: "Zu sehen oder zu hören?",
  });
  return (
    <FieldGroup label={question} className={styles.observedTimeSenseChoice}>
      <Segmented
        size="sm"
        className={styles.choice}
        label={question}
        value={props.chosenObservedTimeSense}
        onChange={props.onChange}
        choices={
          [
            /* lingui-set comment="Choice in “Anker setzen” for a video: the time is seen (a clock in the picture) or heard (said aloud) at the point" */
            { value: "seen", label: t`Zu sehen` },
            { value: "heard", label: t`Zu hören` },
            /* lingui-reset */
          ] satisfies { value: ObservedTimeSense; label: string }[]
        }
      />
    </FieldGroup>
  );
}
