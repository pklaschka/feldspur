// @vitest-environment happy-dom
/**
 * Room “Zeitachse” (`apps/desktop/src/renderer/rooms/timeline`), the keys of the design's sheet “Alle Tasten”: the
 * arrow keys and `G` for the playhead, `+` and `−` for the zoom, and Enter, `H` and `A` in the task “Uhren”.
 */
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import type { SessionView } from "../src/shared/api.ts";
import { PROJECT, SESSION_ID, SESSION_VIEW } from "../src/renderer/gallery/fixtures.ts";
import { getSessionPlainDateTimeMs } from "../src/renderer/gallery/material-fixture.ts";
import { playback, resetRoomStores } from "../src/renderer/platform/index.ts";
import { getContentRange } from "../src/renderer/session/axisRange.ts";
import { closeApps, openApp, press, settleAfter, type } from "./shell-app.tsx";
import { standInForPlayersAndWebAudio } from "./stand-in-players.ts";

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
  `("$key (Shift: $shiftKey) moves the playhead by $movedSeconds s", async ({ key, shiftKey, movedSeconds }) => {
    // Given
    await openApp(ROOM, PROJECT, { getSession: async () => SESSION_VIEW });
    await settleAfter(() => playback.seek(getSessionPlainDateTimeMs(11, 0, 30)));

    // When
    await press({ key, code: key, shiftKey });

    // Then
    expect(playback.get().positionPlainDateTimeMs).toBe(getSessionPlainDateTimeMs(11, 0, 30 + movedSeconds));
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
});

describe("keys for the zoom of the axis", () => {
  it("+ and − move the zoom by a tenth of the slider, and not past its ends", async () => {
    // Given: the whole axis fits; the signs lie where a German keyboard and the number pad have them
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
function getTimeField() {
  return document.querySelector<HTMLInputElement>('main input[inputmode="numeric"]')!;
}
function getZoomSlider() {
  return document.querySelector<HTMLInputElement>('main input[aria-label="Zeitachse vergrößern"]')!;
}
