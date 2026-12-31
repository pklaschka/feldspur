// @vitest-environment happy-dom
/**
 * Room “Zeitachse”, dragging the view with the middle mouse button
 * (`apps/desktop/src/renderer/rooms/timeline/axis/middleButtonPan.ts`).
 */
import { afterEach, describe, expect, it } from "vite-plus/test";
import { attachMiddleButtonPan } from "../../../../src/renderer/rooms/timeline/axis/middleButtonPan.ts";

afterEach(() => document.body.replaceChildren());

describe("dragging with the middle mouse button", () => {
  it("moves the view with the pointer, sideways and up and down, until the button is let go", () => {
    // Given: the track area can be dragged
    const { page, tracks } = createScrollingTracks();
    const detach = attachMiddleButtonPan(tracks);
    // When: the middle button is pressed and the pointer moves 50 px to the right and 20 px down
    const press = pointer("pointerdown", 1, 500, 300);
    tracks.dispatchEvent(press);
    tracks.dispatchEvent(pointer("pointermove", -1, 550, 320));
    // Then: the view follows the pointer, so earlier times and what lies above come into view
    expect(press.defaultPrevented).toBe(true);
    expect(tracks.scrollLeft).toBe(350);
    expect(page.scrollTop).toBe(280);
    expect(tracks.hasAttribute("data-panning")).toBe(true);
    // When: the button is let go and the pointer moves on
    tracks.dispatchEvent(pointer("pointerup", 1, 550, 320, 0));
    tracks.dispatchEvent(pointer("pointermove", -1, 600, 400, 0));
    // Then: nothing moves any more
    expect(tracks.scrollLeft).toBe(350);
    expect(tracks.hasAttribute("data-panning")).toBe(false);
    detach();
  });

  it("stops once the middle button is let go while another one is held", () => {
    // Given: dragging, then the left button joins
    const { tracks } = createScrollingTracks();
    const detach = attachMiddleButtonPan(tracks);
    tracks.dispatchEvent(pointer("pointerdown", 1, 500, 300));
    // When: the middle button is let go first (a move, as another button is still held), then the left one
    tracks.dispatchEvent(pointer("pointermove", -1, 500, 300, 1));
    tracks.dispatchEvent(pointer("pointerup", 0, 500, 300, 0));
    tracks.dispatchEvent(pointer("pointermove", -1, 600, 300, 0));
    // Then: the view stays where it was
    expect(tracks.scrollLeft).toBe(400);
    expect(tracks.hasAttribute("data-panning")).toBe(false);
    detach();
  });

  it.each`
    button | buttonName
    ${0}   | ${"left"}
    ${2}   | ${"right"}
  `("leaves the $buttonName button alone", ({ button }) => {
    const { tracks } = createScrollingTracks();
    const detach = attachMiddleButtonPan(tracks);
    tracks.dispatchEvent(pointer("pointerdown", button, 500, 300, 0));
    tracks.dispatchEvent(pointer("pointermove", -1, 550, 320, 0));
    expect(tracks.scrollLeft).toBe(400);
    detach();
  });
});

/** A page that scrolls up and down around a track area that scrolls sideways, both scrolled a bit already. */
function createScrollingTracks() {
  const page = document.createElement("div");
  page.style.overflowY = "auto";
  Object.defineProperty(page, "scrollHeight", { value: 2000 });
  Object.defineProperty(page, "clientHeight", { value: 500 });
  const tracks = document.createElement("div");
  page.append(tracks);
  document.body.append(page);
  page.scrollTop = 300;
  tracks.scrollLeft = 400;
  return { page, tracks };
}

/** A pointer event; `buttons` is what is held during it (4: the middle button). */
function pointer(type: string, button: number, clientX: number, clientY: number, buttons = 4) {
  return new PointerEvent(type, { button, buttons, clientX, clientY, pointerId: 1, bubbles: true, cancelable: true });
}
