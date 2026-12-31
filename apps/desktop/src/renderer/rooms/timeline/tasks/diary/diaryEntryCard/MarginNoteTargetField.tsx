/**
 * “Hängt an” on the card of a margin note in the diary (`DiaryEntryKindChoice`).
 */
import { Trans } from "@lingui/react/macro";
import type { DiaryEntryView } from "../../../../../../shared/api/index.ts";
import { Field, Select } from "../../../../../ui/index.ts";
import type { SessionChange } from "../../../useSessionChangeMutation.ts";
import styles from "./MarginNoteTargetField.module.css";

/** Properties of `MarginNoteTargetField`. */
export interface MarginNoteTargetFieldProps {
  /** The margin note. */
  diaryEntry: DiaryEntryView;
  /** The entries it may hang on (`getMarginNoteTargets`), the nearest first. */
  marginNoteTargets: readonly DiaryEntryView[];
  onChange: (change: SessionChange) => void;
}

/**
 * The choice “Hängt an” of a margin note: every entry it may hang on, by its label and noted time (“T-02 · 1 · 10:23”).
 * A change is saved at once.
 */
export function MarginNoteTargetField({ diaryEntry, marginNoteTargets, onChange }: MarginNoteTargetFieldProps) {
  return (
    <Field
      layout="row"
      className={styles.marginNoteTargetField}
      label={
        <Trans comment="Label of the choice on the card of a margin note in the diary: the entry the note belongs to">
          Hängt an
        </Trans>
      }
    >
      <Select
        value={diaryEntry.marginNoteOfDiaryEntryId ?? ""}
        onChange={(event) => {
          const targetId = event.target.value;
          onChange((platform) => platform.setDiaryEntryKind(diaryEntry.id, "marginNote", targetId));
        }}
      >
        {marginNoteTargets.map((target) => (
          <option key={target.id} value={target.id}>
            {target.notedAtPlainTimeString === null
              ? target.label
              : `${target.label} · ${target.notedAtPlainTimeString}`}
          </option>
        ))}
      </Select>
    </Field>
  );
}
