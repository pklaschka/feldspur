/**
 * The one place through which the UI tells screen readers what changed without their doing: an operation finished, an
 * error, “Rückgängig” (undo), the result of a search. Building blocks and rooms call `announce`; nobody sets up
 * live regions of their own, so two messages never talk over each other in different corners of the page.
 *
 * Uses `ariaNotify` of the platform (Modern Web Guidance, “persistent-toast-notifications”). Where it is missing (tests
 * in happy-dom), one visually hidden live region at the end of the page is used instead.
 */

type Notifying = Document & { ariaNotify?: (text: string, options?: { priority: AnnouncePriority }) => void };

/** How urgent a message can be, each with the value of `aria-live` the stand-in region takes for it. */
const ARIA_LIVE = {
  /** Waits its turn behind what is being read. */
  normal: "polite",
  /** Interrupts what is being read; for errors. */
  high: "assertive",
} as const satisfies Record<string, string>;

/** How urgent a message is: `high` interrupts what is being read (errors), the default waits its turn. */
export type AnnouncePriority = keyof typeof ARIA_LIVE;

let region: HTMLElement | undefined;

/** Tells screen readers a sentence that is also visible somewhere; shows nothing itself. */
export function announce(text: string, priority: AnnouncePriority = "normal"): void {
  if (!text) return;
  const page = document as Notifying;
  if (typeof page.ariaNotify === "function") {
    page.ariaNotify(text, { priority });
    return;
  }
  const target = getFallbackRegion();
  target.setAttribute("aria-live", ARIA_LIVE[priority]);
  // Cleared first so the same sentence twice in a row is read twice.
  target.textContent = "";
  target.textContent = text;
}

/** The stand-in live region, created on first use. */
function getFallbackRegion(): HTMLElement {
  if (region?.isConnected) return region;
  region = document.createElement("div");
  region.toggleAttribute("data-visually-hidden", true);
  region.toggleAttribute("data-announcer", true);
  region.setAttribute("role", "status");
  document.body.append(region);
  return region;
}
