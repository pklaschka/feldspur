/**
 * A one-line detail of a file kept as context (“Titel”, “Entstanden”) in its sheet.
 */
import { useEffect, useEffectEvent, type ReactNode } from "react";
import { useDraft } from "../../../session/index.ts";
import { Field, TextInput } from "../../../ui/index.ts";

/** Properties of `ContextDetailField`. */
export interface ContextDetailFieldProps {
  label: ReactNode;
  /** One sentence below the field on what belongs into it. */
  hint?: ReactNode;
  /** The value as the project holds it. */
  savedText: string;
  /** Called with the trimmed text once it differs from the saved one; the promise is rejected when saving fails. */
  onSave: (text: string) => Promise<unknown>;
}

/**
 * A text field that saves when it is left or on Enter, and only what changed; Esc puts back what is saved and stays
 * with the field. An IME composition finishes before Enter counts. What stands in it when the sheet goes away by a
 * key (another room, another item) is saved too.
 */
export function ContextDetailField(props: ContextDetailFieldProps) {
  const { savedText } = props;
  const [draft, setDraft, discardDraft, saveOnce] = useDraft(savedText);
  const save = () => {
    const text = draft.trim();
    if (text !== savedText) saveOnce(text, () => props.onSave(text));
    else discardDraft();
  };
  const saveOnLeaving = useEffectEvent(save);
  // Syncs the project with the field as its sheet goes away: a field that is taken out of the page tells of no blur.
  useEffect(() => () => saveOnLeaving(), []);
  return (
    <Field label={props.label} hint={props.hint}>
      <TextInput
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={save}
        onKeyDown={(event) => {
          if (event.key === "Enter" && !event.nativeEvent.isComposing) save();
          if (event.key !== "Escape") return;
          // The field keeps Esc: nothing else in the room reacts to it while a draft is discarded.
          event.stopPropagation();
          discardDraft();
        }}
      />
    </Field>
  );
}
