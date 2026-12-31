// @vitest-environment happy-dom
/**
 * Keys pressed inside the embedded viewer (`rooms/preview/embeddedViewer/page/keyForwarding.ts`): which presses are
 * forwarded to the app's commands, and what happens to a press the app took.
 */
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import {
  forwardKeysToApp,
  shouldForwardKeyToApp,
  leaveFullscreenOnEscape,
  forwardKeyDownToApp,
} from "../../../../src/renderer/rooms/preview/embeddedViewer/page/keyForwarding.ts";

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

afterEach(() => {
  document.body.innerHTML = "";
  delete document.documentElement.dataset.focusOrigin;
});

describe("keys inside the embedded viewer: what is forwarded to the app", () => {
  it.each`
    focusPlace          | key             | modifiers                            | forwarded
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
    ${"searchField"}    | ${"F4"}         | ${{}}                                | ${true}
    ${"searchField"}    | ${"F5"}         | ${{}}                                | ${true}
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
  `("$key at $focusPlace with $modifiers: forwarded $forwarded", ({ focusPlace, key, modifiers, forwarded }) => {
    expect(isForwarded(focusPlace, key, modifiers)).toBe(forwarded);
  });

  it.each`
    focusPlace        | key        | forwarded
    ${"button"}       | ${" "}     | ${true}
    ${"switchButton"} | ${" "}     | ${true}
    ${"checkbox"}     | ${" "}     | ${true}
    ${"button"}       | ${"Enter"} | ${false}
    ${"searchField"}  | ${" "}     | ${false}
  `("$key at $focusPlace after a mouse click: forwarded $forwarded", ({ focusPlace, key, forwarded }) => {
    document.documentElement.dataset.focusOrigin = "pointer";
    expect(isForwarded(focusPlace, key)).toBe(forwarded);
  });

  it("forwards nothing while text is being composed (dead key, input method)", () => {
    expect(isForwarded("line", "e", { isComposing: true })).toBe(false);
  });

  it.each`
    key         | forwarded
    ${"Escape"} | ${false}
    ${" "}      | ${false}
    ${"F1"}     | ${false}
    ${"F4"}     | ${true}
    ${"F3"}     | ${true}
    ${"F9"}     | ${true}
  `("$key while a dialog of the frame is open (Esc closes it there): forwarded $forwarded", ({ key, forwarded }) => {
    const { target, event } = pressAt("line", key);
    document.body.insertAdjacentHTML("beforeend", "<dialog open></dialog>");
    let isForwardedToApp = true;
    target.addEventListener("keydown", (dispatchedEvent) => {
      isForwardedToApp = shouldForwardKeyToApp(dispatchedEvent as KeyboardEvent);
    });
    target.dispatchEvent(event);
    expect(isForwardedToApp).toBe(forwarded);
  });
});

describe("keys inside the embedded viewer: a press the app took", () => {
  it("is spent: nothing else in the frame gets it, and the browser does nothing with it", () => {
    // Given: the app has a command on E
    const { appWindow, receivedEvents } = createAppWindow(["e"]);
    const { target, event } = pressAt("line", "e", { code: "KeyE", shiftKey: true });
    let wasTaken = false;
    let isReceivedInFrame = false;
    document.addEventListener(
      "keydown",
      (dispatchedEvent) => {
        wasTaken = forwardKeyDownToApp(dispatchedEvent, appWindow);
      },
      { capture: true, once: true },
    );
    target.addEventListener("keydown", () => (isReceivedInFrame = true));
    // When: E goes down inside the frame
    target.dispatchEvent(event);
    // Then: the app was told the same key, position and modifiers, and took it
    expect(wasTaken).toBe(true);
    expect(receivedEvents).toHaveLength(1);
    expect(receivedEvents[0]).toMatchObject({ key: "e", code: "KeyE", shiftKey: true, ctrlKey: false });
    // And: the frame is done with it
    expect(event.defaultPrevented).toBe(true);
    expect(isReceivedInFrame).toBe(false);
  });

  it("stays with the frame when no command of the app takes it", () => {
    const { appWindow, receivedEvents } = createAppWindow([]);
    const { target, event } = pressAt("line", "Tab");
    let isReceivedInFrame = false;
    document.addEventListener("keydown", (dispatchedEvent) => forwardKeyDownToApp(dispatchedEvent, appWindow), {
      capture: true,
      once: true,
    });
    target.addEventListener("keydown", () => (isReceivedInFrame = true));
    target.dispatchEvent(event);
    expect(receivedEvents).toHaveLength(1);
    expect(event.defaultPrevented).toBe(false);
    expect(isReceivedInFrame).toBe(true);
  });

  it("tells the app when an forwarded key goes up again, and only then", () => {
    // Given: the frame's keys are forwarded
    const { appWindow, receivedEvents } = createAppWindow([]);
    forwardKeysToApp(window, appWindow);
    const pressAndRelease = (focusPlace: keyof typeof FOCUS_PLACES, key: string) => {
      const { target, event } = pressAt(focusPlace, key);
      target.dispatchEvent(event);
      target.dispatchEvent(new KeyboardEvent("keyup", { key, code: key, bubbles: true }));
    };
    // When: a letter goes down and up on a line, then in the search field
    pressAndRelease("line", "s");
    pressAndRelease("searchField", "s");
    // Then: the app was told the first press and its release, nothing of the second
    expect(receivedEvents.map((event) => event.type)).toEqual(["keydown", "keyup"]);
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
    expect(isForwarded("line", "Escape")).toBe(false);
    // Then: the full screen is over, and the next Esc is the app's again
    expect(fullscreenElement).toBeNull();
    expect(isForwarded("line", "Escape")).toBe(true);
  });
});

/** Dispatches the press and asks, while it is under way, whether it would be forwarded. */
function isForwarded(focusPlace: keyof typeof FOCUS_PLACES, key: string, modifiers: KeyboardEventInit = {}): boolean {
  const { target, event } = pressAt(focusPlace, key, modifiers);
  let isForwardedToApp = false;
  target.addEventListener("keydown", (dispatchedEvent) => {
    isForwardedToApp = shouldForwardKeyToApp(dispatchedEvent as KeyboardEvent);
  });
  target.dispatchEvent(event);
  return isForwardedToApp;
}

/** A key press at one of the places; the event is not dispatched yet. */
function pressAt(focusPlace: keyof typeof FOCUS_PLACES, key: string, modifiers: KeyboardEventInit = {}) {
  document.body.innerHTML = FOCUS_PLACES[focusPlace];
  const target = document.body.firstElementChild!;
  const event = new KeyboardEvent("keydown", { key, code: key, bubbles: true, cancelable: true, ...modifiers });
  return { target, event };
}

/**
 * A stand-in for the window of the app whose commands take the keys in `takenKeys`. Its body is an element outside
 * the test's document, so what is dispatched there does not come back to the frame's own listeners.
 */
function createAppWindow(takenKeys: string[]) {
  const appBody = document.createElement("body");
  const receivedEvents: KeyboardEvent[] = [];
  for (const eventType of ["keydown", "keyup"] as const)
    appBody.addEventListener(eventType, (event) => {
      receivedEvents.push(event);
      if (eventType === "keydown" && takenKeys.includes(event.key)) event.preventDefault();
    });
  return { appWindow: { document: { body: appBody }, KeyboardEvent }, receivedEvents };
}
