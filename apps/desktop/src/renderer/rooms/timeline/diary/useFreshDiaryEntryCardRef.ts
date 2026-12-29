import { useEffect, useEffectEvent, useRef, useState } from "react";

/**
 * Brings the card of a diary entry that was just created to the researcher: it scrolls into view and its first field
 * takes the focus, once, as the card appears. Later changes of `isFresh` do nothing.
 *
 * @param isFresh Whether the entry was just created.
 * @param onFocusTaken Called once the card has taken the focus: the entry is fresh no longer.
 * @returns The ref for the card's element.
 */
export function useFreshDiaryEntryCardRef(isFresh: boolean, onFocusTaken: () => void) {
  const cardRef = useRef<HTMLElement>(null);
  const reportFocusTaken = useEffectEvent(onFocusTaken);
  // Only an entry that is fresh as its card appears takes the focus; later changes of the prop do not.
  const [isFreshAtFirst] = useState(isFresh);
  // Syncs scroll position and focus with a card that appears for a fresh entry: it scrolls into view, its first field
  // takes the focus, and the caller is told that it did.
  useEffect(() => {
    if (!isFreshAtFirst) return;
    cardRef.current?.scrollIntoView?.({ block: "nearest" });
    cardRef.current?.querySelector("input")?.focus({ preventScroll: true });
    reportFocusTaken();
  }, [isFreshAtFirst]);
  return cardRef;
}
