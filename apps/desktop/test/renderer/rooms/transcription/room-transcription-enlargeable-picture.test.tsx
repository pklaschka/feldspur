// @vitest-environment happy-dom
/**
 * Room “Transkription”: a picture that can be shown in the lightbox
 * (`apps/desktop/src/renderer/rooms/transcription/EnlargeablePicture.tsx`): that a click on it asks the room for its
 * lightbox (the lightbox itself belongs to the room, `Room.tsx`), and that the buttons on top of it keep their own
 * click.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { setLocale } from "../../../../src/renderer/i18n/index.ts";
import { resetRoomStores } from "../../../../src/renderer/platform/index.ts";
import { EnlargeablePicture } from "../../../../src/renderer/rooms/transcription/EnlargeablePicture.tsx";
import { transcription } from "../../../../src/renderer/rooms/transcription/store.ts";
import { interact, mount } from "../../ui/ui-render.tsx";

/** The picture's file and page: the third page of a scan. */
const LIGHTBOX_PICTURE = { sourceId: "scan", scanPageIndex: 2 };

let mounted: Awaited<ReturnType<typeof mount>> | undefined;

beforeEach(() => setLocale("de"));
afterEach(() => {
  mounted?.unmount();
  mounted = undefined;
  resetRoomStores();
});

describe("a picture that can be shown in the lightbox", () => {
  it("asks the room for its lightbox with a click on it, and with “Groß ansehen”", async () => {
    for (const selector of ["img[alt=klein]", "button[aria-label='Groß ansehen']"]) {
      const host = await showPicture(() => {});
      expect(isInLightbox()).toBe(false);
      await interact(() => host.querySelector<HTMLElement>(selector)!.click());
      expect(isInLightbox()).toBe(true);
      mounted?.unmount();
      resetRoomStores();
    }
  });

  it("names the key F at “Groß ansehen” only where the picture has it", async () => {
    for (const hasKeyboardShortcut of [true, false]) {
      const host = await showPicture(() => {}, hasKeyboardShortcut);
      const button = host.querySelector("button[aria-label='Groß ansehen']")!;
      expect(button.getAttribute("aria-keyshortcuts")).toBe(hasKeyboardShortcut ? "F" : null);
      mounted?.unmount();
    }
  });

  it("leaves a button on the picture its own click", async () => {
    const onReload = vi.fn();
    const host = await showPicture(onReload);
    await interact(() => host.querySelector<HTMLElement>("button:not([aria-label])")!.click());
    expect(onReload).toHaveBeenCalledOnce();
    expect(isInLightbox()).toBe(false);
  });
});

/** Shows a picture with a button on it, as a scan page with “Erneut laden”. */
async function showPicture(onReload: () => void, hasKeyboardShortcut = true) {
  mounted = await mount(
    <EnlargeablePicture lightboxPicture={LIGHTBOX_PICTURE} hasKeyboardShortcut={hasKeyboardShortcut}>
      <img alt="klein" />
      <button type="button" onClick={onReload}>
        Erneut laden
      </button>
    </EnlargeablePicture>,
  );
  return mounted.host;
}

function isInLightbox() {
  const { lightboxPicture } = transcription.get();
  if (lightboxPicture !== null) expect(lightboxPicture).toEqual(LIGHTBOX_PICTURE);
  return lightboxPicture !== null;
}
