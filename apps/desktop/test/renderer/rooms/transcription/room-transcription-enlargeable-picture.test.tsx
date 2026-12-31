// @vitest-environment happy-dom
/**
 * Room “Transkription”: a picture that can be shown large
 * (`apps/desktop/src/renderer/rooms/transcription/EnlargeablePicture.tsx`): that a click on it asks the room for its
 * large view (the lightbox itself lies in the room, `Room.tsx`), and that the buttons lying on it keep their own click.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { setLocale } from "../../../../src/renderer/i18n/index.ts";
import { resetRoomStores } from "../../../../src/renderer/platform/index.ts";
import { EnlargeablePicture } from "../../../../src/renderer/rooms/transcription/EnlargeablePicture.tsx";
import { transcription } from "../../../../src/renderer/rooms/transcription/store.ts";
import { interact, mount } from "../../ui/ui-render.tsx";

/** The picture's file and page: the third page of a scan. */
const LARGE_PICTURE = { sourceId: "scan", scanPageIndex: 2 };

let mounted: Awaited<ReturnType<typeof mount>> | undefined;

beforeEach(() => setLocale("de"));
afterEach(() => {
  mounted?.unmount();
  mounted = undefined;
  resetRoomStores();
});

describe("a picture that can be shown large", () => {
  it("asks the room for its large view with a click on it, and with “Groß ansehen”", async () => {
    for (const selector of ["img[alt=klein]", "button[aria-label='Groß ansehen']"]) {
      const host = await showPicture(() => {});
      expect(isShownLarge()).toBe(false);
      await interact(() => host.querySelector<HTMLElement>(selector)!.click());
      expect(isShownLarge()).toBe(true);
      mounted?.unmount();
      resetRoomStores();
    }
  });

  it("leaves a button on the picture its own click", async () => {
    const onReload = vi.fn();
    const host = await showPicture(onReload);
    await interact(() => host.querySelector<HTMLElement>("button:not([aria-label])")!.click());
    expect(onReload).toHaveBeenCalledOnce();
    expect(isShownLarge()).toBe(false);
  });
});

/** Shows a picture with a button on it, as a scan page with “Erneut laden”. */
async function showPicture(onReload: () => void) {
  mounted = await mount(
    <EnlargeablePicture largePicture={LARGE_PICTURE}>
      <img alt="klein" />
      <button type="button" onClick={onReload}>
        Erneut laden
      </button>
    </EnlargeablePicture>,
  );
  return mounted.host;
}

function isShownLarge() {
  const { largePicture } = transcription.get();
  if (largePicture !== null) expect(largePicture).toEqual(LARGE_PICTURE);
  return largePicture !== null;
}
