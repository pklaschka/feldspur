import { useRef, useState } from "react";

/** What a field last handed to `save`: the value, and the text that stood in the field at that moment. */
interface SentText {
  text: string;
  draft: string;
}

/**
 * The text of a field that saves when it is left or on Enter: what is typed stays a draft until then, and a new saved
 * value (after undo, a change elsewhere) takes the draft's place. The field's own save coming back leaves alone what
 * was typed on meanwhile.
 *
 * @param savedText The value as the project holds it, as the field shows it.
 * @returns The draft, the function that sets it, `discardDraft`, which puts the saved value back (Esc), and
 *   `saveOnce`: runs `save` for a value unless that very value is already on its way. Enter and then leaving the field
 *   save once, one step in the history, even while the saved value has not come back yet. `save` returns the promise
 *   of the save; if it fails, the draft stays and the same value can be saved again. Whoever makes the call shows the
 *   error.
 */
export function useDraft(savedText: string) {
  const [draft, setDraft] = useState(savedText);
  const [lastSavedText, setLastSavedText] = useState(savedText);
  const [sentText, setSentText] = useState<SentText | null>(null);
  // The value handed to `save` that the project does not show yet; `null` when none is on its way.
  const pendingTextRef = useRef<string | null>(null);
  if (lastSavedText !== savedText) {
    setLastSavedText(savedText);
    setSentText(null);
    const isTypedOnMeanwhile = sentText !== null && sentText.text === savedText && sentText.draft !== draft;
    if (!isTypedOnMeanwhile) setDraft(savedText);
  }
  const changeDraft = (text: string) => {
    pendingTextRef.current = null;
    setDraft(text);
  };
  const discardDraft = () => {
    pendingTextRef.current = null;
    setDraft(savedText);
  };
  const saveOnce = (text: string, save: () => Promise<unknown>) => {
    if (text === pendingTextRef.current) return;
    pendingTextRef.current = text;
    setSentText({ text, draft });
    save().catch(() => {
      if (pendingTextRef.current === text) pendingTextRef.current = null;
    });
  };
  return [draft, changeDraft, discardDraft, saveOnce] as const;
}
