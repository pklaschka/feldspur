import { useState } from "react";

/**
 * The text of a field that saves when it is left: what is typed stays a draft until then, and a new saved value (after
 * saving, undo, a change elsewhere) takes the draft's place.
 *
 * @param savedText The value as the project holds it, as the field shows it.
 * @returns The draft, the function that sets it, and `discardDraft`, which puts the saved value back (Esc).
 */
export function useDraft(savedText: string) {
  const [draft, setDraft] = useState(savedText);
  const [lastSavedText, setLastSavedText] = useState(savedText);
  if (lastSavedText !== savedText) {
    setLastSavedText(savedText);
    setDraft(savedText);
  }
  return [draft, setDraft, () => setDraft(savedText)] as const;
}
