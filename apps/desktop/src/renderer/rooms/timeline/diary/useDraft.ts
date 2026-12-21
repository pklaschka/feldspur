import { useRef, useState } from "react";

/**
 * The text of a field that saves when it is left or on Enter: what is typed stays a draft until then, and a new saved
 * value (after saving, undo, a change elsewhere) takes the draft's place.
 *
 * @param savedText The value as the project holds it, as the field shows it.
 * @returns The draft, the function that sets it, `discardDraft`, which puts the saved value back (Esc), and
 *   `saveOnce`: runs `save` for a value unless that very value is already on its way. Enter and then leaving the field
 *   save once, one step in the history, even while the saved value has not come back yet.
 */
export function useDraft(savedText: string) {
  const [draft, setDraft] = useState(savedText);
  const [lastSavedText, setLastSavedText] = useState(savedText);
  // The value handed to `save` that the project does not show yet; `null` when none is on its way.
  const pendingTextRef = useRef<string | null>(null);
  if (lastSavedText !== savedText) {
    setLastSavedText(savedText);
    setDraft(savedText);
  }
  const changeDraft = (text: string) => {
    pendingTextRef.current = null;
    setDraft(text);
  };
  const discardDraft = () => {
    pendingTextRef.current = null;
    setDraft(savedText);
  };
  const saveOnce = (text: string, save: () => void) => {
    if (text === pendingTextRef.current) return;
    pendingTextRef.current = text;
    save();
  };
  return [draft, changeDraft, discardDraft, saveOnce] as const;
}
