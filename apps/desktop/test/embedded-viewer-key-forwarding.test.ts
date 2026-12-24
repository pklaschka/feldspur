// @vitest-environment happy-dom
/**
 * Keys pressed inside the embedded viewer (`rooms/preview/embeddedViewer/page/keyForwarding.ts`): which presses are
 * offered to the app's commands, and what happens to a press the app took.
 */
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import {
  forwardKeysToApp,
  isKeyOfferedToApp,
  leaveFullscreenOnEscape,
  offerKeyDownToApp,
} from "../src/renderer/rooms/preview/embeddedViewer/page/keyForwarding.ts";

/** Where the focus is when the key goes down, each with the element the test puts into the frame's document. */
const FOCUS_PLACES = {
  line: '<li tabindex="-1">Zeile</li>',
  searchField: '<input type="search">',
  plainTimeField: '<input type="text">',
  button: '<button type="button">Abspielen</button>',
  switchButton: '<button type="button" role="switch">läuft mit</button>',
  checkbox: '<input type="checkbox">',
  slider: '<input type="range">',
} as const satisfies Record<string, string>;

/** A key press at one of the places; the event is not dispatched yet. */
function pressAt(focusPlace: keyof typeof FOCUS_PLACES, key: string, modifiers: KeyboardEventInit = {}) {
  document.body.innerHTML = FOCUS_PLACES[focusPlace];
  const target = document.body.firstElementChild!;
  const event = new KeyboardEvent("keydown", { key, code: key, bubbles: true, cancelable: true, ...modifiers });
  return { target, event };
}

/** Dispatches the press and asks, while it is under way, whether it would be offered. */
function isOffered(focusPlace: keyof typeof FOCUS_PLACES, key: string, modifiers: KeyboardEventInit = {}): boolean {
  const { target, event } = pressAt(focusPlace, key, modifiers);
  let isOfferedToApp = false;
  target.addEventListener("keydown", (dispatchedEvent) => {
    isOfferedToApp = isKeyOfferedToApp(dispatchedEvent as KeyboardEvent);
  });
  target.dispatchEvent(event);
  return isOfferedToApp;
}

afterEach(() => {
  document.body.innerHTML = "";
  delete document.documentElement.dataset.focusOrigin;
});

describe("keys inside the embedded viewer: what is offered to the app", () => {
  it.each`
    focusPlace          | key             | modifiers                            | offered
    ${"line"}           | ${"e"}          | ${{}}                                | ${true}
    ${"line"}           | ${" "}          | ${{}}                                | ${true}
    ${"line"}           | ${"ArrowDown"}  | ${{}}                                | ${true}
    ${"line"}           | ${"Escape"}     | ${{}}                                | ${true}
    ${"line"}           | ${"z"}          | ${{ ctrlKey: true }}                 | ${true}
    ${"line"}           | ${"F1"}         | ${{}}                                | ${true}
    ${"searchField"}    | ${"e"}          | ${{}}                                | ${false}
    ${"searchField"}    | ${" "}          | ${{}}                                | ${false}
    ${"searchField"}    | ${"Escape"}     | ${{}}                                | ${false}
    ${"searchField"}    | ${"Enter"}      | ${{}}                                | ${false}
    ${"searchField"}    | ${"F1"}         | ${{}}                                | ${true}
    ${"searchField"}    | ${"F6"}         | ${{}}                                | ${true}
    ${"searchField"}    | ${"F7"}         | ${{ shiftKey: true }}                | ${true}
    ${"searchField"}    | ${"z"}          | ${{ ctrlKey: true }}                 | ${false}
    ${"searchField"}    | ${"Z"}          | ${{ metaKey: true, shiftKey: true }} | ${false}
    ${"searchField"}    | ${"a"}          | ${{ ctrlKey: true }}                 | ${false}
    ${"searchField"}    | ${"v"}          | ${{ metaKey: true }}                 | ${false}
    ${"searchField"}    | ${"k"}          | ${{ ctrlKey: true }}                 | ${true}
    ${"searchField"}    | ${"f"}          | ${{ ctrlKey: true }}                 | ${true}
    ${"searchField"}    | ${"4"}          | ${{ ctrlKey: true }}                 | ${true}
    ${"plainTimeField"} | ${"1"}          | ${{}}                                | ${false}
    ${"plainTimeField"} | ${"g"}          | ${{}}                                | ${false}
    ${"button"}         | ${" "}          | ${{}}                                | ${false}
    ${"button"}         | ${"Enter"}      | ${{}}                                | ${false}
    ${"button"}         | ${"e"}          | ${{}}                                | ${true}
    ${"button"}         | ${"ArrowRight"} | ${{}}                                | ${true}
    ${"switchButton"}   | ${" "}          | ${{}}                                | ${false}
    ${"checkbox"}       | ${" "}          | ${{}}                                | ${false}
    ${"slider"}         | ${"ArrowRight"} | ${{}}                                | ${false}
    ${"slider"}         | ${"ArrowUp"}    | ${{}}                                | ${false}
    ${"slider"}         | ${"m"}          | ${{}}                                | ${true}
  `("$key at $focusPlace with $modifiers: offered $offered", ({ focusPlace, key, modifiers, offered }) => {
    expect(isOffered(focusPlace, key, modifiers)).toBe(offered);
  });

  it.each`
    focusPlace        | key        | offered
    ${"button"}       | ${" "}     | ${true}
    ${"switchButton"} | ${" "}     | ${true}
    ${"checkbox"}     | ${" "}     | ${true}
    ${"button"}       | ${"Enter"} | ${false}
    ${"searchField"}  | ${" "}     | ${false}
  `("$key at $focusPlace after a mouse click: offered $offered", ({ focusPlace, key, offered }) => {
    document.documentElement.dataset.focusOrigin = "pointer";
    expect(isOffered(focusPlace, key)).toBe(offered);
  });

  it("offers nothing while text is being composed (dead key, input method)", () => {
    expect(isOffered("line", "e", { isComposing: true })).toBe(false);
  });

  it("offers nothing while a dialog of the frame is open, so Esc closes it there", () => {
    const { target, event } = pressAt("line", "Escape");
    document.body.insertAdjacentHTML("beforeend", "<dialog open></dialog>");
    let isOfferedToApp = true;
    target.addEventListener("keydown", (dispatchedEvent) => {
      isOfferedToApp = isKeyOfferedToApp(dispatchedEvent as KeyboardEvent);
    });
    target.dispatchEvent(event);
    expect(isOfferedToApp).toBe(false);
  });
});

/**
 * A stand-in for the window of the app whose commands take the keys in `takenKeys`. Its body is an element outside
 * the test's document, so what is dispatched there does not come back to the frame's own listeners.
 */
function createAppWindow(takenKeys: string[]) {
  const appBody = document.createElement("body");
  const heardEvents: KeyboardEvent[] = [];
  for (const eventType of ["keydown", "keyup"] as const)
    appBody.addEventListener(eventType, (event) => {
      heardEvents.push(event);
      if (eventType === "keydown" && takenKeys.includes(event.key)) event.preventDefault();
    });
  return { appWindow: { document: { body: appBody }, KeyboardEvent }, heardEvents };
}

describe("keys inside the embedded viewer: a press the app took", () => {
  it("is spent: nothing else in the frame hears it, and the browser does nothing with it", () => {
    // Given: the app has a command on E
    const { appWindow, heardEvents } = createAppWindow(["e"]);
    const { target, event } = pressAt("line", "e", { code: "KeyE", shiftKey: true });
    let wasTaken = false;
    let heardInFrame = false;
    document.addEventListener(
      "keydown",
      (dispatchedEvent) => {
        wasTaken = offerKeyDownToApp(dispatchedEvent, appWindow);
      },
      { capture: true, once: true },
    );
    target.addEventListener("keydown", () => (heardInFrame = true));
    // When: E goes down inside the frame
    target.dispatchEvent(event);
    // Then: the app heard the same key, position and modifiers, and took it
    expect(wasTaken).toBe(true);
    expect(heardEvents).toHaveLength(1);
    expect(heardEvents[0]).toMatchObject({ key: "e", code: "KeyE", shiftKey: true, ctrlKey: false });
    // And: the frame is done with it
    expect(event.defaultPrevented).toBe(true);
    expect(heardInFrame).toBe(false);
  });

  it("stays with the frame when no command of the app takes it", () => {
    const { appWindow, heardEvents } = createAppWindow([]);
    const { target, event } = pressAt("line", "Tab");
    let heardInFrame = false;
    document.addEventListener("keydown", (dispatchedEvent) => offerKeyDownToApp(dispatchedEvent, appWindow), {
      capture: true,
      once: true,
    });
    target.addEventListener("keydown", () => (heardInFrame = true));
    target.dispatchEvent(event);
    expect(heardEvents).toHaveLength(1);
    expect(event.defaultPrevented).toBe(false);
    expect(heardInFrame).toBe(true);
  });

  it("tells the app when an offered key goes up again, and only then", () => {
    // Given: the frame's keys are forwarded
    const { appWindow, heardEvents } = createAppWindow([]);
    forwardKeysToApp(window, appWindow);
    const pressAndRelease = (focusPlace: keyof typeof FOCUS_PLACES, key: string) => {
      const { target, event } = pressAt(focusPlace, key);
      target.dispatchEvent(event);
      target.dispatchEvent(new KeyboardEvent("keyup", { key, code: key, bubbles: true }));
    };
    // When: a letter goes down and up on a line, then in the search field
    pressAndRelease("line", "s");
    pressAndRelease("searchField", "s");
    // Then: the app heard the first press and its release, nothing of the second
    expect(heardEvents.map((event) => event.type)).toEqual(["keydown", "keyup"]);
  });
});

describe("Esc in the full screen of the montage", () => {
  it("leaves the full screen instead of reaching the app, also when the command came from the app", () => {
    // Given: the montage fills the screen; happy-dom has no full screen of its own
    let fullscreenElement: Element | null = document.body;
    Object.defineProperty(document, "fullscreenElement", { configurable: true, get: () => fullscreenElement });
    Object.defineProperty(document, "exitFullscreen", {
      configurable: true,
      value: async () => (fullscreenElement = null),
    });
    const focus = vi.spyOn(window, "focus");
    leaveFullscreenOnEscape(window);
    document.dispatchEvent(new Event("fullscreenchange"));
    expect(focus).toHaveBeenCalledOnce();
    // When: Esc
    expect(isOffered("line", "Escape")).toBe(false);
    // Then: the full screen is over, and the next Esc is the app's again
    expect(fullscreenElement).toBeNull();
    expect(isOffered("line", "Escape")).toBe(true);
  });
});
