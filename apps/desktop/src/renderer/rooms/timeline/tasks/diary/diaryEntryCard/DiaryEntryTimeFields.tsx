/**
 * The two fields of a diary entry “Mit Uhrzeit” on its card: when it was noted, and how far it looks back.
 */
import { toPlainTimeString } from "@feldspur/core/time";
import { Trans } from "@lingui/react/macro";
import type { DiaryEntryView } from "../../../../../../shared/api/index.ts";
import { Field, PlainTimeInput } from "../../../../../ui/index.ts";
import { useDraft } from "../../../../../session/index.ts";
import type { SessionChange } from "../../../useSessionChangeMutation.ts";
import { LookbackInput } from "./LookbackInput.tsx";
import { useLookbackDraft } from "./useLookbackDraft.ts";
import styles from "./DiaryEntryTimeFields.module.css";

/** Properties of `DiaryEntryTimeFields`. */
export interface DiaryEntryTimeFieldsProps {
  diaryEntry: DiaryEntryView;
  /** The session's lookback in minutes, which holds while the entry has none of its own. */
  defaultLookbackMinutes: number;
  /** Saves a change; the promise is rejected when that fails. */
  onChange: (change: SessionChange) => Promise<unknown>;
}

/**
 * “Notiert um” (a time of day, typed with or without colon) and “Bezieht sich auf … Min. davor, ab 10:41” (how many
 * minutes before the noted time the entry looks back, and from when that is). Each field saves when it is left or on
 * Enter, and only what changed; what cannot be read is put back. Esc puts back what is saved and stays with the field
 * (no command of the room gets it).
 */
export function DiaryEntryTimeFields(props: DiaryEntryTimeFieldsProps) {
  const { diaryEntry, onChange } = props;
  const savedNotedAt = diaryEntry.notedAtPlainTimeString ?? "";
  const [notedAtDraft, setNotedAtDraft, discardNotedAtDraft] = useDraft(savedNotedAt);
  const lookback = useLookbackDraft(diaryEntry, props.defaultLookbackMinutes, onChange);
  const lookbackStart =
    diaryEntry.lookbackRange &&
    toPlainTimeString(diaryEntry.lookbackRange.startPlainDateTimeMs, { smallestUnit: "minute" });
  return (
    // eslint-disable-next-line jsx-a11y/no-static-element-interactions -- Esc belongs to the field it is pressed in; the group around the fields only puts back what is saved and keeps the key from the room's commands
    <div
      className={styles.diaryEntryTimeFields}
      onKeyDown={(event) => {
        if (event.key !== "Escape") return;
        event.stopPropagation();
        discardNotedAtDraft();
        lookback.discardLookbackDraft();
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
            return onChange((platform) => platform.patchDiaryEntry(diaryEntry.id, { notedAtPlainTimeString }));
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
        <LookbackInput
          lookbackDraft={lookback.lookbackDraft}
          onLookbackDraftChange={lookback.setLookbackDraft}
          onSave={lookback.saveLookback}
          lookbackStartPlainTimeString={lookbackStart || null}
        />
      </Field>
    </div>
  );
}
