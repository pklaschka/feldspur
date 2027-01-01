/**
 * The viewer's own tooltips, in place of the browser's: they look and behave like those of the app (`Tooltip.tsx` in
 * `apps/desktop/src/renderer/ui`), in the exported HTML file as in the room “Vorschau” (preview).
 *
 * The app builds its tooltips on `interestfor`, which only Chromium knows. The exported file must run in every current
 * browser, so the script opens and places them itself. The explanations stay `title` attributes, in the skeleton as in
 * the scripts: without script, or in a browser without popovers, the browser shows them as before. Where an explanation
 * names keys, the attribute `data-tooltip-parts` beside the `title` says which of its words are keys (`TooltipPart`).
 */

/** A piece of an explanation: text, or the keys pressed together, each to be drawn as a key. */
export type TooltipPart = string | readonly string[];

/** An explanation that names keys, both ways it is needed. */
export interface KeyTooltip {
  /** As plain text, for the `title` and screen readers: “Abspielen (Leertaste)”. */
  text: string;
  /** As the tooltip shows it, spaces included: `["Abspielen ", ["Leertaste"]]`. */
  tooltipParts: readonly TooltipPart[];
}

/**
 * Shows every `title` of the page as a tooltip of the page itself, under the pointer and with the keyboard focus. Call
 * it once per document, before anything that takes keys away from the page; what the page contains may change later.
 *
 * The exported file embeds the function by its source text, so it must not know anything from outside.
 */
export function attachTooltips(): void {
  // Without popovers a tooltip could not be shown on top of dialogs and the full screen: the browser keeps showing the
  // titles.
  if (!("showPopover" in HTMLElement.prototype)) return;
  // The same delays as in the app (`--delay-interest` and `--delay-leave` in `styles/tokens.css`).
  const INTEREST_DELAY_MS = 500;
  const LEAVE_DELAY_MS = 100;
  /** Distance between control and tooltip, in px. */
  const GAP_PX = 8;
  /** Distance the tooltip keeps from the edge of the window, in px. */
  const EDGE_PX = 4;
  /** From this width on the tooltip is placed at the pointer: the middle of a long recording may be out of sight. */
  const WIDE_ELEMENT_PX = 240;

  const bubble = document.createElement("div");
  bubble.className = "title-tooltip";
  bubble.setAttribute("popover", "hint");
  // Screen readers get the text from the element itself (`takeTitle`).
  bubble.setAttribute("aria-hidden", "true");

  /** The element whose tooltip is open or about to open. */
  let explainedElement: Element | null = null;
  /** Clicked, or a key was pressed: its tooltip stays away until pointer and focus come to another element. */
  let dismissedElement: Element | null = null;
  let pointerX: number | null = null;
  let showTimer: ReturnType<typeof setTimeout> | undefined;
  let hideTimer: ReturnType<typeof setTimeout> | undefined;
  const descriptionsFromTitle = new WeakMap<Element, string>();

  /** Takes the `title` off an element, so that the browser does not show it too, and keeps it as its description. */
  function takeTitle(element: Element) {
    const text = element.getAttribute("title");
    if (text === null) return;
    element.setAttribute("data-tooltip", text);
    element.removeAttribute("title");
    const description = element.getAttribute("aria-description");
    if (description !== null && description !== descriptionsFromTitle.get(element)) return;
    // A text that only repeats the name would be read twice.
    const ownDescription = text === element.getAttribute("aria-label") ? "" : text;
    element.setAttribute("aria-description", ownDescription);
    descriptionsFromTitle.set(element, ownDescription);
  }

  /** The innermost element with an explanation, from `target` outwards. */
  function findExplainedElement(target: EventTarget | null): Element | null {
    if (!(target instanceof Element)) return null;
    // All of them: with the inner title gone, the browser would show the one of an element around it.
    for (let element = target.closest("[title]"); element; element = element.closest("[title]")) takeTitle(element);
    const element = target.closest("[data-tooltip]");
    return element?.getAttribute("data-tooltip") ? element : null;
  }

  function placeBubble(element: Element) {
    const box = element.getBoundingClientRect();
    const isAtPointer = pointerX !== null && box.width > WIDE_ELEMENT_PX;
    const middleX = isAtPointer ? pointerX! : box.left + box.width / 2;
    const { offsetWidth: width, offsetHeight: height } = bubble;
    const rightmostLeft = document.documentElement.clientWidth - width - EDGE_PX;
    const isRoomBelow = box.bottom + GAP_PX + height + EDGE_PX <= window.innerHeight;
    bubble.style.left = `${Math.max(EDGE_PX, Math.min(rightmostLeft, middleX - width / 2))}px`;
    bubble.style.top = `${isRoomBelow ? box.bottom + GAP_PX : Math.max(EDGE_PX, box.top - GAP_PX - height)}px`;
  }

  /** Writes the explanation of the element into the tooltip, with its keys drawn as keys. */
  function fillBubble(element: Element) {
    const partsJson = element.getAttribute("data-tooltip-parts");
    if (partsJson === null) {
      bubble.textContent = element.getAttribute("data-tooltip");
      return;
    }
    const createKey = (keyLabel: string) => {
      const keyElement = document.createElement("kbd");
      keyElement.textContent = keyLabel;
      return keyElement;
    };
    const nodes = (JSON.parse(partsJson) as TooltipPart[]).map((part) => {
      if (typeof part === "string") return part;
      if (part.length === 1) return createKey(part[0]!);
      // Keys pressed together: one `<kbd>` for the whole, one in it per key, as in the app (`ui/textParts/Kbd.tsx`).
      const combinationElement = document.createElement("kbd");
      combinationElement.className = "key-combination";
      combinationElement.append(...part.map(createKey));
      return combinationElement;
    });
    bubble.replaceChildren(...nodes);
  }

  // A control can change its explanation while its tooltip is open or about to (a language, a mode).
  const titleObserver = new MutationObserver(() => {
    if (!explainedElement?.hasAttribute("title")) return;
    takeTitle(explainedElement);
    fillBubble(explainedElement);
    if (bubble.matches(":popover-open")) placeBubble(explainedElement);
  });

  function show() {
    if (!explainedElement?.isConnected) return;
    // Only now, and again if need be: the app fills the page after this function has run.
    if (!bubble.isConnected) document.body.append(bubble);
    fillBubble(explainedElement);
    // On the timeline the row below is right under the tooltip: there the pointer passes through it, so S and M stay in
    // reach.
    bubble.style.pointerEvents = explainedElement.closest(".timeline") ? "none" : "";
    if (!bubble.matches(":popover-open")) bubble.showPopover();
    placeBubble(explainedElement);
  }
  function hide() {
    clearTimeout(showTimer);
    clearTimeout(hideTimer);
    titleObserver.disconnect();
    explainedElement = null;
    if (bubble.isConnected && bubble.matches(":popover-open")) bubble.hidePopover();
  }
  function dismiss() {
    dismissedElement = explainedElement ?? dismissedElement;
    hide();
  }
  /** Closes in a moment: long enough to reach the tooltip itself, which may be read with the pointer on it. */
  function hideSoon() {
    clearTimeout(showTimer);
    clearTimeout(hideTimer);
    hideTimer = setTimeout(hide, LEAVE_DELAY_MS);
  }
  /** Pointer or focus came to `element` (`null`: to something without explanation). */
  function setInterest(element: Element | null) {
    if (element !== dismissedElement) dismissedElement = null;
    if (!element || element === dismissedElement) return hideSoon();
    if (element === explainedElement) return clearTimeout(hideTimer);
    hide();
    explainedElement = element;
    titleObserver.observe(element, { attributeFilter: ["title"] });
    showTimer = setTimeout(show, INTEREST_DELAY_MS);
  }

  document.addEventListener("pointerover", (event) => {
    if (event.pointerType === "touch") return;
    pointerX = event.clientX;
    if (event.target === bubble) clearTimeout(hideTimer);
    else setInterest(findExplainedElement(event.target));
  });
  document.addEventListener("pointermove", (event) => (pointerX = event.clientX), { passive: true });
  document.documentElement.addEventListener("pointerleave", () => setInterest(null));
  document.addEventListener("focusin", (event) => {
    if (!(event.target instanceof Element) || !event.target.matches(":focus-visible")) return;
    pointerX = null;
    setInterest(findExplainedElement(event.target));
  });
  // Not `setInterest(null)`: a click moves the focus after `pointerdown`, and what was clicked stays dismissed.
  document.addEventListener("focusout", hideSoon);
  document.addEventListener(
    "pointerdown",
    (event) => {
      dismissedElement = findExplainedElement(event.target);
      hide();
    },
    { capture: true },
  );
  // On the window and in the capture phase: the app takes most keys away before they reach the page.
  window.addEventListener("keydown", dismiss, { capture: true });
  window.addEventListener("wheel", dismiss, { capture: true, passive: true });
  window.addEventListener("blur", hide);
  document.addEventListener("fullscreenchange", hide);
  // Text that runs along beside the playback leaves the tooltips of the controls alone.
  document.addEventListener(
    "scroll",
    (event) => {
      if (event.target instanceof Node && event.target.contains(explainedElement)) hide();
    },
    { capture: true, passive: true },
  );
}
