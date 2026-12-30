import { useEffect } from "react";
import { saveEditedTranscriptLineChangesSoFar } from "./transcriptLineEdit.ts";

/**
 * Stores what the edited line holds as soon as the window goes to the background: it loses the focus to another
 * window or is hidden (minimised, another desktop). The line stays in work and keeps the focus, so one goes on typing
 * after coming back (Zuri, 26.12.2026); only its text is in the project meanwhile. For the editor of the line in work.
 */
export function useSavingEditedTranscriptLineWhenWindowLeaves(): void {
  // Syncs the project with the fields of the edited line whenever the window loses the focus or is hidden.
  useEffect(() => {
    const saveWhenHidden = () => {
      if (document.visibilityState === "hidden") saveEditedTranscriptLineChangesSoFar();
    };
    window.addEventListener("blur", saveEditedTranscriptLineChangesSoFar);
    document.addEventListener("visibilitychange", saveWhenHidden);
    return () => {
      window.removeEventListener("blur", saveEditedTranscriptLineChangesSoFar);
      document.removeEventListener("visibilitychange", saveWhenHidden);
    };
  }, []);
}
