/**
 * A one-line detail of a file kept as context (“Titel”, “Entstanden”) in its sheet.
 */
import type { ReactNode } from "react";
import { useDraft } from "../../../session/index.ts";
import { Field, TextInput } from "../../../ui/index.ts";

/** Properties of `ContextDetailField`. */
export interface ContextDetailFieldProps {
  label: ReactNode;
  /** One sentence below the field on what belongs into it. */
  hint?: ReactNode;
  /** The value as the project holds it. */
  savedText: string;
  /** Called with the trimmed text once it differs from the saved one. */
  onSave: (text: string) => void;
}

/**
 * A text field that saves when it is left or on Enter, and only what changed; Esc puts back what is saved and stays
 * with the field. An IME composition finishes before Enter counts.
 */
export function ContextDetailField(props: ContextDetailFieldProps) {
  const { savedText } = props;
  const [draft, setDraft, discardDraft, saveOnce] = useDraft(savedText);
  const save = () => {
    const text = draft.trim();
    if (text !== savedText) saveOnce(text, () => props.onSave(text));
    else discardDraft();
  };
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
