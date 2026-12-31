// @vitest-environment happy-dom
/**
 * The keys that play and skip (`apps/desktop/src/shared/playback-keys.ts`) in the rooms without anything to play:
 * they do nothing there, also nothing of the browser's. What they do in the other rooms is tested with each room.
 */
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { PROJECT, SESSION_ID, SESSION_VIEW } from "../src/renderer/gallery/fixtures/session-fixture.ts";
import { playback, resetRoomStores } from "../src/renderer/platform/index.ts";
import { closeApps, fire, openApp } from "./renderer/shell/shell-app.tsx";

afterEach(() => {
  closeApps();
  resetRoomStores();
  vi.restoreAllMocks();
});

describe("a room without anything to play", () => {
  it.each(["material", "export"].flatMap((roomId) => ["F4", "F8", "F3", "F9", "F5"].map((key) => ({ roomId, key }))))(
    "$roomId: $key does nothing, not even open the calendar of a date field",
    async ({ roomId, key }) => {
      // Given: the focus in a date field, whose calendar the browser opens on F4
      const { history } = await openApp(`/session/${SESSION_ID}/${roomId}`, PROJECT, {
        getSession: async () => SESSION_VIEW,
      });
      const roomText = document.querySelector("main")!.textContent;
      const address = history.location.href;
      const dateField = document.createElement("input");
      dateField.type = "date";
      document.querySelector("main")!.append(dateField);
      dateField.focus();
      const keyDown = new KeyboardEvent("keydown", { key, code: key, bubbles: true, cancelable: true });

      // When
      await fire(dateField, keyDown);

      // Then
      expect(keyDown.defaultPrevented).toBe(true);
      expect(playback.get().playing).toBe(false);
      expect(document.querySelector("main")!.textContent).toBe(roomText);
      expect(document.querySelector("dialog[open]")).toBeNull();
      expect(history.location.href).toBe(address);
      dateField.remove();
    },
  );
});
