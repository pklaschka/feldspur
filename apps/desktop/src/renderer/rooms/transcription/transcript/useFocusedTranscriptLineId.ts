import { useSyncExternalStore } from "react";
import { TRANSCRIPT_LINE_ROW_ATTRIBUTE } from "../focusTargets.ts";

function subscribeToFocus(listener: () => void): () => void {
  document.addEventListener("focusin", listener);
  document.addEventListener("focusout", listener);
  return () => {
    document.removeEventListener("focusin", listener);
    document.removeEventListener("focusout", listener);
  };
}

/** The id of the own line whose row in the list holds the keyboard focus right now; `null` for none. */
export const getFocusedTranscriptLineId = (): string | null =>
  document.activeElement?.closest(`[${TRANSCRIPT_LINE_ROW_ATTRIBUTE}]`)?.getAttribute(TRANSCRIPT_LINE_ROW_ATTRIBUTE) ??
  null;

/** `getFocusedTranscriptLineId`, drawn anew as the focus moves from line to line. */
export const useFocusedTranscriptLineId = (): string | null =>
  useSyncExternalStore(subscribeToFocus, getFocusedTranscriptLineId);
