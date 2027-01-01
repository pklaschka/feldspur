// @vitest-environment happy-dom
/**
 * The viewer's own tooltips (`packages/media/src/viewer/tooltips.ts`): which text appears, when it goes, and that the
 * browser never shows a second one. Where they are placed is checked in the real app (`preview.e2e.ts`).
 */
import { attachTooltips } from "@feldspur/media/viewer-tooltips";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

const INTEREST_DELAY_MS = 500;
const LEAVE_DELAY_MS = 100;

/** The DOM stand-in knows no popovers: whether one is open is kept here. */
let isTooltipOpen = false;

// The script listens on document and window and never lets go: it is attached once for the whole file, as in a page.
let isAttached = false;
beforeEach(() => {
  vi.useFakeTimers();
  const { matches } = HTMLElement.prototype;
  Object.assign(HTMLElement.prototype, {
    showPopover: () => (isTooltipOpen = true),
    hidePopover: () => (isTooltipOpen = false),
    matches(this: HTMLElement, selector: string) {
      return selector === ":popover-open" ? isTooltipOpen : matches.call(this, selector);
    },
  });
  if (!isAttached) attachTooltips();
  isAttached = true;
  document.body.innerHTML = `<button id="play" aria-label="Abspielen" title="Abspielen (Leertaste)"></button>
    <button id="context" aria-label="Kontext ausblenden" title="Kontext ausblenden"></button>
    <p id="line" title="Tagebuch T-01"><span id="source" title="Seite 1">T-01</span></p><p id="plain">Text</p>`;
});
afterEach(() => {
  rest(getElement("plain"));
  vi.useRealTimers();
});

describe("Viewer: tooltips", () => {
  it("shows the title after a moment and closes when the pointer has left", () => {
    movePointerTo(getElement("play"));
    vi.advanceTimersByTime(INTEREST_DELAY_MS - 1);
    expect(getShownTooltip()).toBe(null);
    vi.advanceTimersByTime(1);
    expect(getShownTooltip()).toBe("Abspielen (Leertaste)");
    movePointerTo(getElement("plain"));
    vi.advanceTimersByTime(LEAVE_DELAY_MS);
    expect(getShownTooltip()).toBe(null);
  });

  it("stays open while the pointer is on the tooltip itself", () => {
    rest(getElement("play"));
    movePointerTo(getElement("plain"));
    movePointerTo(document.querySelector(".title-tooltip")!);
    vi.advanceTimersByTime(LEAVE_DELAY_MS);
    expect(getShownTooltip()).toBe("Abspielen (Leertaste)");
  });

  it("takes the title from the browser, also from the elements around, and keeps it as description", () => {
    rest(getElement("source"));
    expect(getShownTooltip()).toBe("Seite 1");
    expect(document.querySelectorAll("#line[title], #source[title]")).toHaveLength(0);
    expect(getElement("source").getAttribute("aria-description")).toBe("Seite 1");
    // A title that only repeats the name is not read twice.
    rest(getElement("context"));
    expect(getElement("context").getAttribute("aria-description")).toBe("");
  });

  it("shows a title that was changed after it had been shown", () => {
    rest(getElement("play"));
    rest(getElement("plain"));
    getElement("play").title = "Play (Space)";
    rest(getElement("play"));
    expect(getShownTooltip()).toBe("Play (Space)");
    expect(getElement("play").getAttribute("aria-description")).toBe("Play (Space)");
  });

  it.each`
    how          | dismiss
    ${"a click"} | ${() => getElement("play").dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }))}
    ${"a key"}   | ${() => window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }))}
  `("goes with $how and comes back only once the pointer was elsewhere", ({ dismiss }) => {
    rest(getElement("play"));
    (dismiss as () => void)();
    expect(getShownTooltip()).toBe(null);
    rest(getElement("play"));
    expect(getShownTooltip()).toBe(null);
    movePointerTo(getElement("plain"));
    rest(getElement("play"));
    expect(getShownTooltip()).toBe("Abspielen (Leertaste)");
  });

  it("draws the keys an explanation names as keys, and those pressed together in one", () => {
    getElement("play").title = "Tempo (F7 langsamer, Umschalt+F7 schneller)";
    getElement("play").dataset.tooltipParts = '["Tempo: ",["F7"]," langsamer, ",["Umschalt","F7"]," schneller"]';
    rest(getElement("play"));
    expect(document.querySelector(".title-tooltip")!.innerHTML).toBe(
      'Tempo: <kbd>F7</kbd> langsamer, <kbd class="key-combination"><kbd>Umschalt</kbd><kbd>F7</kbd></kbd> schneller',
    );
    // Screen readers hear the plain sentence.
    expect(getElement("play").getAttribute("aria-description")).toBe("Tempo (F7 langsamer, Umschalt+F7 schneller)");
  });

  it("stays away for a finger", () => {
    rest(getElement("play"), "touch");
    expect(getShownTooltip()).toBe(null);
  });
});

function getShownTooltip() {
  return isTooltipOpen ? document.querySelector(".title-tooltip")!.textContent : null;
}
function getElement(id: string) {
  return document.getElementById(id)!;
}

/** Moves the pointer there and waits until a tooltip would have appeared. */
function rest(element: Element, pointerType?: string) {
  movePointerTo(element, pointerType);
  vi.advanceTimersByTime(INTEREST_DELAY_MS);
}

function movePointerTo(element: Element, pointerType = "mouse") {
  element.dispatchEvent(new PointerEvent("pointerover", { bubbles: true, pointerType }));
}
