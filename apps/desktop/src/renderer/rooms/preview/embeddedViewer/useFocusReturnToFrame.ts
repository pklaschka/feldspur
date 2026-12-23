/**
 * Brings the keyboard focus back into the frame of the embedded viewer after a dialog of the app was opened from there
 * (F1, Ctrl K). A dialog gives the focus back to the element that had it, but Chromium does not do so for a frame:
 * the focus would be lost, and Esc in full screen with it.
 */
import { useEffect, type RefObject } from "react";

/** Returns the focus to the frame when a dialog closes that took it from there. Call it once, beside the `<iframe>`. */
export function useFocusReturnToFrame(frameRef: RefObject<HTMLIFrameElement | null>): void {
  // Syncs the focus (outside React) with the app's dialogs closing: the window of the app loses the focus when the
  // frame gets it, `focusin` says when an element of the app has it again. `close` does not bubble, hence `capture`.
  useEffect(() => {
    let wasFocusInFrame = false;
    const noteFocusInFrame = () => {
      wasFocusInFrame = document.activeElement === frameRef.current;
    };
    const noteFocusInApp = (event: FocusEvent) => {
      if (!(event.target as Element).closest("dialog")) wasFocusInFrame = false;
    };
    const returnFocus = () => {
      const { activeElement } = document;
      // As the dialog closes, the focus still stands in it, on something that is no longer to be seen.
      const isFocusLost =
        !activeElement || activeElement === document.body || activeElement.closest("dialog:not([open])") !== null;
      if (wasFocusInFrame && isFocusLost) frameRef.current?.contentWindow?.focus();
    };
    window.addEventListener("blur", noteFocusInFrame);
    document.addEventListener("focusin", noteFocusInApp);
    document.addEventListener("close", returnFocus, { capture: true });
    return () => {
      window.removeEventListener("blur", noteFocusInFrame);
      document.removeEventListener("focusin", noteFocusInApp);
      document.removeEventListener("close", returnFocus, { capture: true });
    };
  }, [frameRef]);
}
