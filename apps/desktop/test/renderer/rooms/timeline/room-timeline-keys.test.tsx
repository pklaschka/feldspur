// @vitest-environment happy-dom
/**
 * Room “Zeitachse” (`apps/desktop/src/renderer/rooms/timeline`), the keys of the design's sheet “Alle Tasten”: the
 * arrow keys, the function keys and `G` for the playhead, `+` and `−` for the zoom, and Enter, `H` and `A` in the task
 * “Uhren”.
 */
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import type { SessionView } from "../../../../src/shared/api/index.ts";
import { PROJECT, SESSION_ID, SESSION_VIEW } from "../../../../src/renderer/gallery/fixtures/session-fixture.ts";
import { getSessionPlainDateTimeMs } from "../../../../src/renderer/gallery/fixtures/material-fixture.ts";
import { playback, resetRoomStores } from "../../../../src/renderer/platform/index.ts";
import { closeApps, fire, openApp, press, settleAfter, type } from "../../shell/shell-app.tsx";
import { standInForPlayersAndWebAudio } from "../../../stand-in-players.ts";
import { getContentRange } from "../../../../src/renderer/model/axisRange.ts";

const ROOM = `/session/${SESSION_ID}/timeline`;
const CLEAR_PROPOSAL = SESSION_VIEW.proposals[0]!;
/** The session after the phone's suggestion was accepted. */
const AFTER_ACCEPTING: SessionView = {
  ...SESSION_VIEW,
  devices: SESSION_VIEW.devices.map((device) =>
    device.id === CLEAR_PROPOSAL.deviceId ? { ...device, offsetMs: 12_000, offsetBasis: "anchor" } : device,
  ),
  anchors: [
    ...SESSION_VIEW.anchors,
    { ...SESSION_VIEW.anchors[0]!, id: CLEAR_PROPOSAL.anchorId, a: CLEAR_PROPOSAL.a, b: CLEAR_PROPOSAL.b },
  ],
  proposals: [],
};

afterEach(() => {
  closeApps();
  resetRoomStores();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("keys for the playhead", () => {
  it.each`
    key             | shiftKey | movedSeconds
    ${"ArrowRight"} | ${false} | ${1}
    ${"ArrowLeft"}  | ${false} | ${-1}
    ${"ArrowRight"} | ${true}  | ${10}
    ${"ArrowLeft"}  | ${true}  | ${-10}
    ${"F8"}         | ${false} | ${-5}
    ${"F9"}         | ${false} | ${5}
    ${"F3"}         | ${false} | ${-5}
    ${"F5"}         | ${false} | ${5}
    ${"F5"}         | ${true}  | ${0}
  `("$key (Shift: $shiftKey) moves the playhead by $movedSeconds s", async ({ key, shiftKey, movedSeconds }) => {
    // Given
    await openApp(ROOM, PROJECT, { getSession: async () => SESSION_VIEW });
    await settleAfter(() => playback.seek(getSessionPlainDateTimeMs(11, 0, 30)));

    // When
    await press({ key, code: key, shiftKey });

    // Then
    expect(playback.get().positionPlainDateTimeMs).toBe(getSessionPlainDateTimeMs(11, 0, 30 + movedSeconds));
  });

  it("plays and stops with F4, also while typing in a field, where Space is typed and F9 still skips", async () => {
    // Given: the focus in the field with the time
    standInForPlayersAndWebAudio();
    await openApp(ROOM, PROJECT, { getSession: async () => SESSION_VIEW });
    await settleAfter(() => playback.seek(getSessionPlainDateTimeMs(11, 0, 30)));
    await settleAfter(() => getTimeField().focus());

    // When, Then
    await pressInTimeField({ key: " ", code: "Space" });
    expect(playback.get().playing).toBe(false);
    await pressInTimeField({ key: "F9", code: "F9" });
    expect(playback.get().positionPlainDateTimeMs).toBe(getSessionPlainDateTimeMs(11, 0, 35));
    await pressInTimeField({ key: "F4", code: "F4" });
    expect(playback.get().playing).toBe(true);
    await pressInTimeField({ key: "F4", code: "F4", repeat: true });
    expect(playback.get().playing).toBe(true);
    await pressInTimeField({ key: "F4", code: "F4" });
    expect(playback.get().playing).toBe(false);

    // When: Alt F4, which closes the window
    const altKeyDown = await pressInTimeField({ key: "F4", code: "F4", altKey: true });

    // Then
    expect(altKeyDown.defaultPrevented).toBe(false);
    expect(playback.get().playing).toBe(false);
  });

  it("stops at the start of what the session holds", async () => {
    // Given: the playhead half a second after the start
    await openApp(ROOM, PROJECT, { getSession: async () => SESSION_VIEW });
    const { startPlainDateTimeMs } = getContentRange(SESSION_VIEW)!;
    await settleAfter(() => playback.seek(startPlainDateTimeMs + 500));

    // When
    await press({ key: "ArrowLeft", code: "ArrowLeft" });

    // Then
    expect(playback.get().positionPlainDateTimeMs).toBe(startPlainDateTimeMs);
  });

  it("leaves the arrow keys to an item on the tracks that has the focus", async () => {
    // Given: the focus on a file on the tracks
    await openApp(ROOM, PROJECT, { getSession: async () => SESSION_VIEW });
    await settleAfter(() => playback.seek(getSessionPlainDateTimeMs(11, 0, 30)));
    const item = document.querySelector<HTMLElement>("main [data-item-id]")!;
    await settleAfter(() => item.focus());

    // When
    await press({ key: "ArrowRight", code: "ArrowRight" });

    // Then: the playhead stays
    expect(playback.get().positionPlainDateTimeMs).toBe(getSessionPlainDateTimeMs(11, 0, 30));
  });

  it("leaves the arrow keys to the handle that resizes the rail", async () => {
    // Given
    await openApp(ROOM, PROJECT, { getSession: async () => SESSION_VIEW });
    await settleAfter(() => playback.seek(getSessionPlainDateTimeMs(11, 0, 30)));
    const resizeHandle = document.querySelector<HTMLElement>("[role='separator'][tabindex='0']")!;
    await settleAfter(() => resizeHandle.focus());

    // When
    await press({ key: "ArrowLeft", code: "ArrowLeft" });

    // Then: the playhead stays
    expect(playback.get().positionPlainDateTimeMs).toBe(getSessionPlainDateTimeMs(11, 0, 30));
  });

  it("G leads to the field for the time with what it shows selected, and a typed time moves the playhead", async () => {
    // Given
    await openApp(ROOM, PROJECT, { getSession: async () => SESSION_VIEW });
    await settleAfter(() => playback.seek(getSessionPlainDateTimeMs(11, 0, 30)));

    // When
    await press({ key: "g", code: "KeyG" });

    // Then
    expect(document.activeElement).toBe(getTimeField());
    expect(getTimeField().selectionEnd! - getTimeField().selectionStart!).toBe("11:00:30".length);

    // When: a time as digits, then Enter
    await type(getTimeField(), "1103");
    await settleAfter(() =>
      getTimeField().dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true })),
    );

    // Then
    expect(playback.get().positionPlainDateTimeMs).toBe(getSessionPlainDateTimeMs(11, 3));
  });

  it("G, digits and Enter lead to the time again and again, although the focus stays in the field", async () => {
    // Given: the playhead was sent to 11:03 and moved on from there; the focus is still in the field
    await openApp(ROOM, PROJECT, { getSession: async () => SESSION_VIEW });
    await press({ key: "g", code: "KeyG" });
    await type(getTimeField(), "1103");
    await pressInTimeField({ key: "Enter" });
    await settleAfter(() => playback.seek(getSessionPlainDateTimeMs(11, 20)));
    getTimeField().setSelectionRange(8, 8);

    // When
    const keyDown = await pressInTimeField({ key: "g", code: "KeyG" });

    // Then: the letter is not typed, and the whole time is selected
    expect(keyDown.defaultPrevented).toBe(true);
    expect(getTimeField().selectionEnd! - getTimeField().selectionStart!).toBe("11:20:00".length);

    // When
    await type(getTimeField(), "1103");
    await pressInTimeField({ key: "Enter" });

    // Then
    expect(playback.get().positionPlainDateTimeMs).toBe(getSessionPlainDateTimeMs(11, 3));
  });

  it.each`
    typedDigits
    ${null}
    ${"1103"}
  `(
    "Esc leaves the field for the time and drops what was not confirmed (typed: $typedDigits), and the keys apply at once",
    async ({ typedDigits }) => {
      // Given: the sidebar of a file is open, and G led into the field
      standInForPlayersAndWebAudio();
      const { history } = await openApp(`${ROOM}?source=a1`, PROJECT, { getSession: async () => SESSION_VIEW });
      await settleAfter(() => playback.seek(getSessionPlainDateTimeMs(11, 0, 30)));
      await press({ key: "g", code: "KeyG" });
      if (typedDigits) await type(getTimeField(), typedDigits);

      // When
      await pressInTimeField({ key: "Escape" });

      // Then: the time of the playhead is shown there again, the focus is beside it, and the sidebar is still open
      expect(getTimeField().value).toBe("11:00:30");
      expect(playback.get().positionPlainDateTimeMs).toBe(getSessionPlainDateTimeMs(11, 0, 30));
      expect(document.activeElement!.textContent).toMatch(/^Abspielen/);
      expect(history.location.search).toContain("source=a1");

      // When, Then: arrow, function key and Space work from there
      await pressOnFocus({ key: "ArrowRight", code: "ArrowRight" });
      await pressOnFocus({ key: "F9", code: "F9" });
      expect(playback.get().positionPlainDateTimeMs).toBe(getSessionPlainDateTimeMs(11, 0, 36));
      await pressOnFocus({ key: " ", code: "Space" });
      expect(playback.get().playing).toBe(true);
    },
  );

  it("G works from the zoom's slider, but stays with another text field", async () => {
    // Given
    await openApp(ROOM, PROJECT, { getSession: async () => SESSION_VIEW });
    const otherTextField = document.createElement("input");
    getRoom().append(otherTextField);
    await settleAfter(() => otherTextField.focus());

    // When
    await fire(otherTextField, new KeyboardEvent("keydown", { key: "g", code: "KeyG", bubbles: true }));

    // Then
    expect(document.activeElement).toBe(otherTextField);

    // When
    otherTextField.remove();
    await settleAfter(() => getZoomSlider().focus());
    await fire(getZoomSlider(), new KeyboardEvent("keydown", { key: "g", code: "KeyG", bubbles: true }));

    // Then
    expect(document.activeElement).toBe(getTimeField());
  });
});

describe("keys for the zoom of the axis", () => {
  it("+ and − move the zoom by a tenth of the slider, and not past its ends", async () => {
    // Given: the whole axis fits; the signs are on the keys where a German keyboard and the number pad have them
    await openApp(ROOM, PROJECT, { getSession: async () => SESSION_VIEW });
    expect(getZoomSlider().value).toBe("0");

    // When
    await press({ key: "+", code: "BracketRight" });
    await press({ key: "+", code: "NumpadAdd" });

    // Then
    expect(getZoomSlider().value).toBe("20");

    // When
    await press({ key: "-", code: "Slash" });
    await press({ key: "-", code: "NumpadSubtract" });
    await press({ key: "-", code: "Slash" });

    // Then
    expect(getZoomSlider().value).toBe("0");
  });
});

describe("keys of the task “Uhren”", () => {
  it("Enter accepts the suggestion of the first row that waits and leaves the focus where it is", async () => {
    // Given
    const confirmAnchor = vi.fn(async () => AFTER_ACCEPTING);
    await openApp(ROOM, PROJECT, { getSession: async () => SESSION_VIEW, confirmAnchor });
    const focusedElement = document.activeElement;

    // When
    await press({ key: "Enter", code: "Enter" });

    // Then
    expect(confirmAnchor).toHaveBeenCalledExactlyOnceWith(CLEAR_PROPOSAL.anchorId);
    expect(getRoom().textContent).toContain("eben übernommen");
    expect(document.activeElement).toBe(focusedElement);

    // When: no suggestion waits any more
    await press({ key: "Enter", code: "Enter" });

    // Then
    expect(confirmAnchor).toHaveBeenCalledTimes(1);
  });

  it("H lets the two recordings of the waiting suggestion sound together", async () => {
    // Given
    standInForPlayersAndWebAudio();
    await openApp(ROOM, PROJECT, { getSession: async () => SESSION_VIEW });

    // When
    await press({ key: "h", code: "KeyH" });

    // Then
    expect(getRoom().textContent).toContain("Zur Kontrolle anhören");
    expect(getRoom().textContent).toContain("Vorschlag: Handy Testperson A geht 0:12 vor.");
  });

  it("A opens “Anker setzen” for the first clock without a sync and without a suggestion", async () => {
    // Given: the camera's clock has neither
    await openApp(ROOM, PROJECT, { getSession: async () => SESSION_VIEW });

    // When
    await press({ key: "a", code: "KeyA" });

    // Then: the flow takes the place of the table
    expect(getRoom().querySelector("tbody")).toBeNull();
    expect(getRoom().textContent).toContain("Anker setzen");
    expect(getRoom().textContent).toContain("Fotos Gehege");
  });

  it("leaves the keys alone in another task", async () => {
    // Given: the task “Zu entscheiden”
    const confirmAnchor = vi.fn(async () => AFTER_ACCEPTING);
    await openApp(`${ROOM}/decisions`, PROJECT, { getSession: async () => SESSION_VIEW, confirmAnchor });

    // When
    await press({ key: "Enter", code: "Enter" });
    await press({ key: "a", code: "KeyA" });

    // Then
    expect(confirmAnchor).not.toHaveBeenCalled();
    expect(getRoom().textContent).not.toContain("Anker setzen");
  });
});

function getRoom() {
  return document.querySelector("main")!;
}

async function pressInTimeField(init: KeyboardEventInit) {
  const event = new KeyboardEvent("keydown", { bubbles: true, cancelable: true, ...init });
  await fire(getTimeField(), event);
  return event;
}

function pressOnFocus(init: KeyboardEventInit) {
  return fire(document.activeElement!, new KeyboardEvent("keydown", { bubbles: true, cancelable: true, ...init }));
}

function getTimeField() {
  return document.querySelector<HTMLInputElement>('main input[inputmode="numeric"]')!;
}

function getZoomSlider() {
  return document.querySelector<HTMLInputElement>('main input[aria-label="Zeitachse vergrößern"]')!;
}
