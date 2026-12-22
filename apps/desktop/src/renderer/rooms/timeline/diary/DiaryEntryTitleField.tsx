/**
 * The field “Titel” of a diary entry of the kind “Kontext” on its card.
 */
import { Trans } from "@lingui/react/macro";
import type { DiaryEntryView } from "../../../../shared/api.ts";
import { Field, TextInput } from "../../../ui/index.ts";
import { useDraft } from "../../../session/index.ts";
import type { SessionChange } from "../useSessionChangeMutation.ts";
import styles from "./DiaryEntryTitleField.module.css";

/** Properties of `DiaryEntryTitleField`. */
export interface DiaryEntryTitleFieldProps {
  diaryEntry: DiaryEntryView;
  /** Saves a change; the promise is rejected when that fails. */
  onChange: (change: SessionChange) => Promise<unknown>;
}

/**
 * “Titel” of a context entry (“Lageplan”), as it heads the entry in the session transcript. Saves when it is left or on
 * Enter, and only what changed; Esc puts back what is saved and stays with the field (no command of the room hears it).
 */
export function DiaryEntryTitleField(props: DiaryEntryTitleFieldProps) {
  const { diaryEntry, onChange } = props;
  const [titleDraft, setTitleDraft, discardTitleDraft, saveTitleOnce] = useDraft(diaryEntry.title);
  const saveTitle = () => {
    const title = titleDraft.trim();
    if (title !== diaryEntry.title)
      saveTitleOnce(title, () => onChange((platform) => platform.patchDiaryEntry(diaryEntry.id, { title })));
    else discardTitleDraft();
  };
  return (
    <Field
      layout="row"
      className={styles.diaryEntryTitleField}
      label={
        <Trans comment="Label of the field on the card of a diary entry of the kind “Kontext”: its title in the session transcript">
          Titel
        </Trans>
      }
    >
      <TextInput
        value={titleDraft}
        onChange={(event) => setTitleDraft(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter" && !event.nativeEvent.isComposing) saveTitle();
          if (event.key !== "Escape") return;
          event.stopPropagation();
          discardTitleDraft();
        }}
        onBlur={saveTitle}
      />
    </Field>
  );
}
