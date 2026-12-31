import { useEffect, useRef, type ToggleEvent } from "react";

/**
 * The sheet “Seitenzählung von …” as a popover below its link: it opens as soon as it is mounted, with the focus in its
 * first field, and gives the focus back to the link on closing. The caller is told exactly once, whichever way it
 * closes.
 *
 * @param link The link “Seitenzählung…” that opened the sheet.
 * @param onClose Called once when the sheet closes, by the sheet itself (`close`) or by Esc and a click elsewhere.
 * @returns `sheetRef` for the `<dialog popover>`, `close`, the function that closes it from inside, and
 *   `closeOnToggle`, the handler of its `toggle` event.
 */
export function usePageNumberingSheetPopover(link: HTMLElement, onClose: () => void) {
  const sheetRef = useRef<HTMLDialogElement>(null);
  // Syncs the popover's open state with the sheet being shown: opening is a step outside React; `source` hangs the
  // sheet at the link and gives the focus back to it on closing.
  useEffect(() => {
    const element = sheetRef.current!;
    element.showPopover({ source: link });
    element.querySelector("input")?.focus();
    // Closing a closed popover would throw; `togglePopover(false)` does nothing then. When the sheet leaves the
    // page, React has taken the element out before this runs: the browser closed it with that, and a call on an
    // element outside the page throws.
    return () => {
      if (element.isConnected) element.togglePopover(false);
    };
  }, [link]);
  // Whether the sheet itself closed (“Abbrechen”, “Übernehmen”, “In den folgenden Scans weiterzählen”) and already
  // said so: the `toggle` that follows then reports nothing a second time; Esc and a click elsewhere report through it.
  const isClosedBySheetRef = useRef(false);
  const close = () => {
    isClosedBySheetRef.current = true;
    sheetRef.current?.togglePopover(false);
    onClose();
  };
  const closeOnToggle = (event: ToggleEvent<HTMLDialogElement>) => {
    if (event.newState === "closed" && !isClosedBySheetRef.current) onClose();
  };
  return { sheetRef, close, closeOnToggle };
}
