/**
 * The two fields of a diary entry “Mit Uhrzeit” on its card: when it was noted, and how far it looks back.
 */
import { toPlainTimeString } from "@feldspur/core/time";
import { Trans } from "@lingui/react/macro";
import type { DiaryEntryView } from "../../../../shared/api.ts";
import { LONGEST_LOOKBACK_DURATION } from "../../../../shared/lookback.ts";
import { Field, PlainTimeInput, TextInput } from "../../../ui/index.ts";
import type { SessionChange } from "../useSessionChangeMutation.ts";
import { useDraft } from "./useDraft.ts";
import styles from "./DiaryEntryTimeFields.module.css";

/** The longest lookback that can be entered, in minutes (`LONGEST_LOOKBACK_DURATION`: a day). */
const MAX_LOOKBACK_MINUTES = LONGEST_LOOKBACK_DURATION.total("minutes");

/** Properties of `DiaryEntryTimeFields`. */
export interface DiaryEntryTimeFieldsProps {
  diaryEntry: DiaryEntryView;
  /** The session's lookback in minutes, which holds while the entry has none of its own. */
  defaultLookbackMinutes: number;
  onChange: (change: SessionChange) => void;
}

/**
 * “Notiert um” (a time of day, typed with or without colon) and “Bezieht sich auf … Min. davor, ab 10:41” (how many
 * minutes before the noted time the entry looks back, and from when that is). Each field saves when it is left or on
 * Enter, and only what changed; what cannot be read is put back. Esc puts back what is saved and stays with the field
 * (no command of the room hears it).
 */
// long-function: two fields with their labels and translator comments; the logic is the few lines at the top
export function DiaryEntryTimeFields(props: DiaryEntryTimeFieldsProps) {
  const { diaryEntry, onChange } = props;
  const savedNotedAt = diaryEntry.notedAtPlainTimeString ?? "";
  const [notedAtDraft, setNotedAtDraft, discardNotedAtDraft] = useDraft(savedNotedAt);
  const savedLookback = String(diaryEntry.lookbackMinutes ?? props.defaultLookbackMinutes);
  const [lookbackDraft, setLookbackDraft, discardLookbackDraft, saveLookbackOnce] = useDraft(savedLookback);
  const saveLookback = () => {
    const lookbackMinutes = /^\d+$/.test(lookbackDraft.trim()) ? Number(lookbackDraft.trim()) : null;
    if (lookbackMinutes === null || lookbackMinutes > MAX_LOOKBACK_MINUTES) return discardLookbackDraft();
    if (String(lookbackMinutes) === savedLookback) return discardLookbackDraft();
    saveLookbackOnce(String(lookbackMinutes), () =>
      onChange((platform) =>
        platform.patchDiaryEntry(diaryEntry.id, {
          // The session's own value again means: no value of its own.
          lookbackMinutes: lookbackMinutes === props.defaultLookbackMinutes ? null : lookbackMinutes,
        }),
      ),
    );
  };
  const lookbackStart =
    diaryEntry.lookbackRange &&
    toPlainTimeString(diaryEntry.lookbackRange.startPlainDateTimeMs, { smallestUnit: "minute" });
  return (
    // eslint-disable-next-line jsx-a11y/no-static-element-interactions -- Esc belongs to the field it is pressed in;
    // the group around the fields only puts back what is saved and keeps the key from the room's commands
    <div
      className={styles.diaryEntryTimeFields}
      onKeyDown={(event) => {
        if (event.key !== "Escape") return;
        event.stopPropagation();
        discardNotedAtDraft();
        discardLookbackDraft();
      }}
    >
      <Field
        layout="row"
        className={styles.field}
        label={
          <Trans comment="Label of the field on the card of a diary entry: the time of day at which the entry was written down">
            Notiert um
          </Trans>
        }
      >
        <PlainTimeInput
          className={styles.notedAtInput}
          value={notedAtDraft}
          onChange={setNotedAtDraft}
          onCommit={(notedAtPlainTimeString) => {
            if (notedAtPlainTimeString === savedNotedAt) return;
            onChange((platform) => platform.patchDiaryEntry(diaryEntry.id, { notedAtPlainTimeString }));
          }}
        />
      </Field>
      <Field
        layout="row"
        className={styles.field}
        label={
          <Trans comment="Label of the field on the card of a diary entry: the stretch of time before the noted time that the entry is about; followed by a number field and “Min. davor”">
            Bezieht sich auf
          </Trans>
        }
      >
        <span className={styles.lookback}>
          <TextInput
            className={styles.lookbackInput}
            inputMode="numeric"
            autoComplete="off"
            value={lookbackDraft}
            onChange={(event) => setLookbackDraft(event.target.value)}
            onBlur={saveLookback}
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.nativeEvent.isComposing) saveLookback();
            }}
          />
          <span className={styles.lookbackNote}>
            {lookbackStart ? (
              <Trans comment="After the number field “Bezieht sich auf” on the card of a diary entry: the number counts minutes before the noted time; {lookbackStart} is the time of day at which that stretch begins, such as “10:41”">
                Min. davor, ab {lookbackStart}
              </Trans>
            ) : (
              <Trans comment="After the number field “Bezieht sich auf” on the card of a diary entry without a noted time: the number counts minutes before the noted time">
                Min. davor
              </Trans>
            )}
          </span>
        </span>
      </Field>
    </div>
  );
}
