/**
 * A `Tooltip` for an element that cannot name it with `interestfor`: the platform knows that attribute on buttons and
 * links only (Modern Web Guidance, “tooltip”), so a field or a piece of text shows its tooltip from here. The tooltip
 * itself is the same `popover="hint"`, anchored to the element that showed it; Esc and a press elsewhere close it as
 * the browser does for every hint.
 */
import { SECOND_DURATION_MS } from "@feldspur/core/time";
import { useEffect, useRef, type FocusEvent, type PointerEvent } from "react";

/** The handlers `useFieldTooltipHandlers` gives, to spread on the element the tooltip belongs to. */
export interface FieldTooltipHandlers {
  onPointerEnter: (event: PointerEvent<HTMLElement>) => void;
  onPointerLeave: () => void;
  onPointerDown: () => void;
  onFocus: (event: FocusEvent<HTMLElement>) => void;
  onBlur: () => void;
  onInput: () => void;
}

/** The token that says how long the pointer rests before a tooltip appears. */
export const INTEREST_DELAY_TOKEN = "--delay-interest";
/** The token that says how long after the pointer left a tooltip goes. */
export const LEAVE_DELAY_TOKEN = "--delay-leave";

/**
 * Gives the handlers that show a `Tooltip` at a field or a piece of text: `<TextInput {...fieldTooltipHandlers} />`
 * with the `Tooltip` of this id right after it. The tooltip appears when the pointer rests on the element (after the
 * same delay as every tooltip) and when the keyboard brings the focus to it; it goes when the pointer or the focus
 * leaves, and with the first character typed, so it never covers what one is writing. A press with the pointer shows
 * nothing: whoever clicks into a field has seen it. The pointer may move onto the tooltip itself, which then stays
 * until the pointer leaves it.
 *
 * @param tooltipId The id of the `Tooltip`, which comes right after the element in the page.
 */
export function useFieldTooltipHandlers(tooltipId: string): FieldTooltipHandlers {
  const delayTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const isPointerPressed = useRef(false);
  const hideTooltip = () => {
    clearTimeout(delayTimer.current);
    const tooltip = document.getElementById(tooltipId);
    if (tooltip?.matches(":popover-open")) tooltip.hidePopover();
  };
  const hideTooltipUnlessHovered = () => {
    const tooltip = document.getElementById(tooltipId);
    if (tooltip?.matches(":hover")) tooltip.addEventListener("pointerleave", hideTooltip, { once: true });
    else hideTooltip();
  };
  // Syncs the timer of a tooltip that is about to appear or to go with this component being there: none outlives it.
  useEffect(() => () => clearTimeout(delayTimer.current), []);
  return {
    onPointerEnter: (event) => {
      const field = event.currentTarget;
      clearTimeout(delayTimer.current);
      delayTimer.current = setTimeout(
        () => showTooltipAt(document.getElementById(tooltipId), field),
        getTooltipDelayMs(field, INTEREST_DELAY_TOKEN),
      );
    },
    onPointerLeave: () => {
      clearTimeout(delayTimer.current);
      const tooltip = document.getElementById(tooltipId);
      if (tooltip)
        delayTimer.current = setTimeout(hideTooltipUnlessHovered, getTooltipDelayMs(tooltip, LEAVE_DELAY_TOKEN));
    },
    onPointerDown: () => {
      isPointerPressed.current = true;
      hideTooltip();
    },
    onFocus: (event) => {
      if (!isPointerPressed.current) showTooltipAt(document.getElementById(tooltipId), event.currentTarget);
      isPointerPressed.current = false;
    },
    onBlur: () => {
      isPointerPressed.current = false;
      hideTooltip();
    },
    onInput: hideTooltip,
  };
}

/** Opens the tooltip at the element, which becomes its anchor. Does nothing where it is open or cannot be opened. */
export function showTooltipAt(tooltip: HTMLElement | null, anchorElement: HTMLElement): void {
  // An element that has left the page meanwhile, or a DOM without popovers (the tests' one).
  if (!tooltip?.showPopover || !anchorElement.isConnected || tooltip.matches(":popover-open")) return;
  tooltip.showPopover({ source: anchorElement });
}

/**
 * A delay of the tooltips as the tokens give it, read at an element.
 *
 * @returns The delay in ms; 0 where the token is not set.
 */
export function getTooltipDelayMs(element: HTMLElement, delayTokenName: string): number {
  const delay = getComputedStyle(element).getPropertyValue(delayTokenName).trim();
  const delayNumber = Number.parseFloat(delay);
  if (!Number.isFinite(delayNumber)) return 0;
  // The built stylesheet writes “500ms” as “.5s”, a fraction `Temporal.Duration` does not take.
  return delay.endsWith("ms") ? delayNumber : delayNumber * SECOND_DURATION_MS;
}
