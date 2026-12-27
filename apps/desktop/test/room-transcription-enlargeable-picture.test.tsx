// @vitest-environment happy-dom
/**
 * Room “Transkription”: a picture that can be shown large
 * (`apps/desktop/src/renderer/rooms/transcription/EnlargeablePicture.tsx`): what a click on it does, and that the
 * buttons lying on it keep their own click.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { createSourceView } from "../src/renderer/gallery/material-fixture.ts";
import { setLocale } from "../src/renderer/i18n/index.ts";
import { EnlargeablePicture } from "../src/renderer/rooms/transcription/EnlargeablePicture.tsx";
import { interact, mount } from "./ui-render.tsx";

/** The file the picture is of. */
const SCAN = createSourceView({ id: "scan", label: "T-01", sourceKind: "diary", fileName: "Heft.jpg" });

let mounted: Awaited<ReturnType<typeof mount>> | undefined;

beforeEach(() => setLocale("de"));
afterEach(() => {
  mounted?.unmount();
  mounted = undefined;
});

describe("a picture that can be shown large", () => {
  it("opens large with a click on it, and with “Groß ansehen”", async () => {
    for (const selector of ["img[alt=klein]", "button[aria-label='Groß ansehen']"]) {
      const host = await showPicture(() => {});
      expect(isShownLarge()).toBe(false);
      await interact(() => host.querySelector<HTMLElement>(selector)!.click());
      expect(isShownLarge()).toBe(true);
      mounted?.unmount();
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
    <EnlargeablePicture source={SCAN} title="T-01" largePicture={<img alt="groß" />}>
      <img alt="klein" />
      <button type="button" onClick={onReload}>
        Erneut laden
      </button>
    </EnlargeablePicture>,
  );
  return mounted.host;
}

function isShownLarge() {
  return document.querySelector("dialog[open]") !== null;
}
