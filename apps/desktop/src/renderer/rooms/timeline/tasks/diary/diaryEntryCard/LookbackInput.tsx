/**
 * The number field of “Bezieht sich auf” on the card of a diary entry (`DiaryEntryTimeFields`), with what it counts.
 */
import { Trans } from "@lingui/react/macro";
import { TextInput } from "../../../../../ui/index.ts";
import styles from "./LookbackInput.module.css";

/** Properties of `LookbackInput`. */
export interface LookbackInputProps {
  /** The minutes as typed (`useLookbackDraft`). */
  lookbackDraft: string;
  onLookbackDraftChange: (lookbackDraft: string) => void;
  /** Leaving the field or Enter: saves what was typed. */
  onSave: () => void;
  /** When the stretch the entry looks back on begins, such as “10:41”; `null` while the entry has no noted time. */
  lookbackStartPlainTimeString: string | null;
}

/**
 * “[15] Min. davor, ab 10:41”: a short number field for the minutes before the noted time, then what they count and
 * from when (without a noted time only “Min. davor”). Saves when it is left or on Enter, not while a character is
 * being composed. Goes inside its `Field`, which names it.
 */
export function LookbackInput(props: LookbackInputProps) {
  const lookbackStart = props.lookbackStartPlainTimeString;
  return (
    <span className={styles.lookbackInput}>
      <TextInput
        className={styles.minutesInput}
        inputMode="numeric"
        autoComplete="off"
        value={props.lookbackDraft}
        onChange={(event) => props.onLookbackDraftChange(event.target.value)}
        onBlur={props.onSave}
        onKeyDown={(event) => {
          if (event.key === "Enter" && !event.nativeEvent.isComposing) props.onSave();
        }}
      />
      <span className={styles.lookbackNote}>
        {lookbackStart ? (
          <Trans comment="After the number field “Bezieht sich auf” on the card of a diary entry: the number counts minutes before the noted time; {lookbackStart} is the time of day at which that stretch begins, such as “10:41”">
            Min. davor, ab <time dateTime={lookbackStart}>{lookbackStart}</time>
          </Trans>
        ) : (
          <Trans comment="After the number field “Bezieht sich auf” on the card of a diary entry without a noted time: the number counts minutes before the noted time">
            Min. davor
          </Trans>
        )}
      </span>
    </span>
  );
}
