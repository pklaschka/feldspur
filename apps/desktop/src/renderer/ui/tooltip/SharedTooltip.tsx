/**
 * One tooltip for all the pieces of text and marks whose words do not fit or are not shown there: a file name that is
 * cut, a mark in a waveform, a row of a long list. Each only carries its words (`getSharedTooltipProps`); the one
 * tooltip of the window (`SharedTooltip`) shows them. So thousands of rows cost no element of their own, and it looks
 * and behaves like every other `Tooltip`, also for the keyboard, which the browser's `title` leaves out.
 *
 * Which of the two a control takes: `Tooltip` with `getTooltipProps` where a component draws a tooltip element of its
 * own (a `Button` with only an icon, `TranscriptLineTooltips`), as the browser does the work there;
 * `getSharedTooltipProps` for everything that would otherwise carry a `title`, single buttons and links included.
 */
import { useEffect, useId, useRef } from "react";
import { getTooltipDelayMs, INTEREST_DELAY_TOKEN, LEAVE_DELAY_TOKEN, showTooltipAt } from "./fieldTooltip.ts";
import { Tooltip } from "./Tooltip.tsx";

/** The attribute that carries an element's words for the shared tooltip. */
const TOOLTIP_TEXT_ATTRIBUTE = "data-tooltip";

/** The attribute that says the words are the element's own, so they are worth showing only while they are cut. */
const ONLY_WHEN_CUT_ATTRIBUTE = "data-tooltip-only-when-cut";

/** Finds the element whose words an event is about. */
const TOOLTIP_CARRIER_SELECTOR = `[${TOOLTIP_TEXT_ATTRIBUTE}]`;

/**
 * Controls that show the tooltip of a text inside them when the keyboard reaches them: the text itself takes no focus.
 */
const CONTROL_AROUND_TEXT_SELECTOR = "a, button, summary";

/** The tooltip all elements with `getSharedTooltipProps` share. Mount it exactly once, at the root of the window. */
export function SharedTooltip() {
  const tooltipRef = useRef<HTMLSpanElement>(null);
  // Syncs the tooltip with the pointer and the focus anywhere in the window.
  useEffect(() => followInterest(tooltipRef.current!), []);
  return <Tooltip ref={tooltipRef} id={useId()} />;
}

/**
 * The attributes that give an element its words in the shared tooltip: `<i {...getSharedTooltipProps(text)} />`. They
 * are for the eye only: whatever a screen reader should read out belongs in the element's name or in its description
 * (`getDescriptionProps`).
 *
 * @param text The words; a line break in them is kept. Without, the element has no tooltip.
 */
export function getSharedTooltipProps(text: string | undefined): Record<string, string | undefined> {
  return { [TOOLTIP_TEXT_ATTRIBUTE]: text };
}

/**
 * The attribute that has a screen reader read a sentence after an element's name, often the words of its tooltip:
 * `<button {...getDescriptionProps(hint)} {...getSharedTooltipProps(hint)}>`. Spread, not written out as
 * `aria-description`: that is a global attribute (ARIA 1.3), allowed on every role, but the table of the lint rule
 * `jsx-a11y/role-supports-aria-props` does not know it yet.
 *
 * @param description The sentence. Without, the element has no description.
 */
export function getDescriptionProps(description: string | undefined): { "aria-description": string | undefined } {
  return { "aria-description": description };
}

/**
 * The same as `getSharedTooltipProps` for a text that is cut where its place is too narrow: the tooltip shows the whole
 * text, and only while the element really cuts it.
 *
 * @param wholeText The text the element holds.
 */
export function getCutTextTooltipProps(wholeText: string): Record<string, string | undefined> {
  return { [TOOLTIP_TEXT_ATTRIBUTE]: wholeText, [ONLY_WHEN_CUT_ATTRIBUTE]: "" };
}

/**
 * Shows the tooltip at the element the pointer rests on or the keyboard brings the focus to, and takes it away again.
 *
 * @returns Ends it.
 */
function followInterest(tooltip: HTMLElement): () => void {
  const listening = new AbortController();
  let delayTimer: ReturnType<typeof setTimeout> | undefined;
  /** The element under the pointer that has a tooltip, or whose tooltip a press has closed. */
  let hoveredCarrier: Element | null = null;

  const hideTooltip = () => {
    clearTimeout(delayTimer);
    if (tooltip.matches(":popover-open")) tooltip.hidePopover();
  };
  const showTooltipOf = (carrier: HTMLElement) => {
    if (!carrier.isConnected || !hasSomethingToShow(carrier)) return;
    tooltip.textContent = carrier.getAttribute(TOOLTIP_TEXT_ATTRIBUTE);
    showTooltipAt(tooltip, carrier);
  };

  const followPointer = (event: PointerEvent) => {
    // Whoever marks its text may leave the tooltip with the pointer.
    if (isTooltipPressed()) return;
    const pointedElement = event.target instanceof Element ? event.target : null;
    if (pointedElement === tooltip) {
      // The pointer may move onto the tooltip, to read it or to mark its text.
      clearTimeout(delayTimer);
      hoveredCarrier = null;
      return;
    }
    const carrier = pointedElement && findCarrierAround(pointedElement);
    if (carrier === hoveredCarrier && carrier !== null) return;
    const isLeaving = hoveredCarrier !== null || tooltip.matches(":popover-open");
    hoveredCarrier = carrier;
    if (!carrier && !isLeaving) return;
    clearTimeout(delayTimer);
    if (!carrier) {
      delayTimer = setTimeout(hideTooltip, getTooltipDelayMs(tooltip, LEAVE_DELAY_TOKEN));
      return;
    }
    hideTooltip();
    // While something is dragged, the pointer crosses elements it does not mean.
    if (event.buttons !== 0) return;
    delayTimer = setTimeout(() => showTooltipOf(carrier), getTooltipDelayMs(carrier, INTEREST_DELAY_TOKEN));
  };
  const followFocusLeaving = () => {
    // A press on the tooltip takes the focus from where it was, too.
    if (!isTooltipPressed()) hideTooltip();
  };
  const followFocus = (event: FocusEvent) => {
    const carrier = findCarrierOfFocus(event.target);
    if (!carrier) return;
    hideTooltip();
    showTooltipOf(carrier);
  };

  const options = { signal: listening.signal };
  const isTooltipPressed = followPressOnTooltip(tooltip, {
    onPressElsewhere: hideTooltip,
    onRelease: followPointer,
    abortSignal: listening.signal,
  });
  document.addEventListener("pointerover", followPointer, options);
  document.documentElement.addEventListener("pointerleave", () => isTooltipPressed() || hideTooltip(), options);
  document.addEventListener("focusin", followFocus, options);
  document.addEventListener("focusout", followFocusLeaving, options);
  document.addEventListener("input", hideTooltip, options);
  return () => {
    listening.abort();
    clearTimeout(delayTimer);
  };
}

/**
 * Follows the presses of the pointer: one on the tooltip marks its text and leaves the tooltip open.
 *
 * @param reactions.onRelease Is told where a press that began on the tooltip ended.
 * @returns Whether a press on the tooltip began and is not over.
 */
function followPressOnTooltip(
  tooltip: HTMLElement,
  reactions: { onPressElsewhere: () => void; onRelease: (event: PointerEvent) => void; abortSignal: AbortSignal },
): () => boolean {
  let isPressed = false;
  const options = { signal: reactions.abortSignal };
  const release = (event: PointerEvent) => {
    if (!isPressed) return;
    isPressed = false;
    reactions.onRelease(event);
  };
  document.addEventListener(
    "pointerdown",
    (event) => {
      isPressed = event.target instanceof Node && tooltip.contains(event.target);
      if (!isPressed) reactions.onPressElsewhere();
    },
    options,
  );
  document.addEventListener("pointerup", release, options);
  document.addEventListener("pointercancel", release, options);
  return () => isPressed;
}

/**
 * The element whose tooltip belongs to what has just received the focus; `null` where a press gave it, or without one.
 */
function findCarrierOfFocus(focusTarget: EventTarget | null): HTMLElement | null {
  if (!(focusTarget instanceof Element) || !focusTarget.matches(":focus-visible")) return null;
  // The browser shows this control's own tooltip.
  if (focusTarget.hasAttribute("interestfor")) return null;
  const carrierAround = findCarrierAround(focusTarget);
  if (carrierAround || !focusTarget.matches(CONTROL_AROUND_TEXT_SELECTOR)) return carrierAround;
  return focusTarget.querySelector<HTMLElement>(TOOLTIP_CARRIER_SELECTOR);
}

/**
 * The element whose tooltip belongs to a place in the page: the innermost with one. A text that would only repeat
 * itself gives way to an element around it that has something to say, such as a row that names its file in full.
 */
function findCarrierAround(element: Element): HTMLElement | null {
  const innermostCarrier = element.closest<HTMLElement>(TOOLTIP_CARRIER_SELECTOR);
  if (!innermostCarrier?.hasAttribute(ONLY_WHEN_CUT_ATTRIBUTE)) return innermostCarrier;
  return innermostCarrier.parentElement?.closest<HTMLElement>(TOOLTIP_CARRIER_SELECTOR) ?? innermostCarrier;
}

/** Whether the words are news: always, unless they are the element's own and it shows them whole. */
function hasSomethingToShow(carrier: HTMLElement): boolean {
  return !carrier.hasAttribute(ONLY_WHEN_CUT_ATTRIBUTE) || carrier.scrollWidth > carrier.clientWidth;
}
