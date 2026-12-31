/**
 * A one-line detail of a file kept as context (“Titel”, “Entstanden”) in its sheet.
 */
import { useEffect, useEffectEvent, useRef, type ReactNode } from "react";
import { useDraft } from "../../../session/index.ts";
import { Field, TextInput } from "../../../ui/index.ts";
import { useSearchedPlaceSelection } from "../textFields/SearchedText.tsx";
import styles from "./ContextDetailField.module.css";

/** Properties of `ContextDetailField`. */
export interface ContextDetailFieldProps {
  label: ReactNode;
  /** One sentence below the field on what belongs into it. */
  hint?: ReactNode;
  /** The value as the project holds it. */
  savedText: string;
  /**
   * What was typed into the search that found the item: its words are selected in the field if it holds them; `null` or
   * left out: nothing is.
   */
  searchQuery?: string | null;
  /** A jump has just led to this field: it is tinted for a moment. Left out: it never is. */
  isHighlighted?: boolean;
  /** Called with the trimmed text once it differs from the saved one; the promise is rejected when saving fails. */
  onSave: (text: string) => Promise<unknown>;
}

/**
 * A text field that saves when it is left (also with Esc, `leaveTextField`) or on Enter, and only what changed. An IME
 * composition finishes before Enter counts. What stands in it when the sheet goes away by a key (another room, another
 * item) is saved too.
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
  const fieldRef = useRef<HTMLInputElement>(null);
  useSearchedPlaceSelection(fieldRef, props.searchQuery ?? null);
  return (
    <Field label={props.label} hint={props.hint}>
      <TextInput
        ref={fieldRef}
        className={styles.contextDetailField}
        data-highlighted={props.isHighlighted || undefined}
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={save}
        onKeyDown={(event) => {
          if (event.key === "Enter" && !event.nativeEvent.isComposing) save();
        }}
      />
    </Field>
  );
}
