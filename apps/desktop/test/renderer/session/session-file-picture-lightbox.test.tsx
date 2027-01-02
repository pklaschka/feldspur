// @vitest-environment happy-dom
/**
 * The picture of a file in the lightbox (`session/scan/FilePictureLightbox.tsx`): what it keeps for one opening of one
 * file, and what it tells its caller when there is nothing to show.
 */
import { QueryClientProvider } from "@tanstack/react-query";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import type { SessionView, SourceView } from "../../../src/shared/api/index.ts";
import { createSourceView } from "../../../src/renderer/gallery/fixtures/material-fixture.ts";
import { createMockPlatform, createQueryClient, PlatformProvider } from "../../../src/renderer/platform/index.ts";
import { FilePictureLightbox } from "../../../src/renderer/session/index.ts";
import fileLightboxStyles from "../../../src/renderer/session/FileLightbox.module.css";
import lightboxStyles from "../../../src/renderer/ui/lightbox/Lightbox.module.css";
import { createSessionView } from "../shell/shell-app.tsx";
import { interact, mount } from "../ui/ui-render.tsx";

/** A stack of two photos: the one on top and a further one below it. */
const TOP_PHOTO = createSourceView({ id: "f1", label: "F-01", sourceKind: "photo", fileName: "aushang.jpg" });
const FURTHER_PHOTO = createSourceView({
  id: "f2",
  label: "F-02",
  sourceKind: "photo",
  fileName: "aushang-nah.jpg",
  mainImageId: "f1",
});
/** A file without a picture to show in the lightbox. */
const SOUND_RECORDING = createSourceView({ id: "a1", label: "A-01", sourceKind: "audio", fileName: "ZOOM0001.WAV" });
const SESSION_VIEW = createSessionView("s1", { sources: [TOP_PHOTO, FURTHER_PHOTO, SOUND_RECORDING] });

let unmount = () => {};
afterEach(() => unmount());

describe("a picture of a file in the lightbox", () => {
  it("opens on the file again after its caller closed it on another picture of the stack", async () => {
    // Given: the stack open on its top photo, the second picture chosen in the thumbnail pager
    const lightbox = await mountFilePictureLightbox({ open: true, source: TOP_PHOTO });
    await interact(() => lightbox.getPictureButton("Bild 2 von 2").click());
    expect(lightbox.getPicturePositionText()).toBe("Bild 2 von 2");

    // When: the caller closes it without the person having done so, and opens it again
    await lightbox.update({ open: false, source: TOP_PHOTO });
    await lightbox.update({ open: true, source: TOP_PHOTO });

    // Then: it shows the file it was opened for
    expect(lightbox.getPicturePositionText()).toBe("Bild 1 von 2");
  });

  it("carries the class of the file's lightbox on the dialog itself, beside the lightbox's own", async () => {
    const lightbox = await mountFilePictureLightbox({ open: true, source: TOP_PHOTO });
    const dialogClasses = lightbox.getDialog().classList;
    expect(dialogClasses.contains(lightboxStyles.lightbox!)).toBe(true);
    expect(dialogClasses.contains(fileLightboxStyles.fileLightbox!)).toBe(true);
  });

  it("tells its caller that it is closed when the file has no picture to show", async () => {
    const lightbox = await mountFilePictureLightbox({ open: true, source: SOUND_RECORDING });
    expect(lightbox.onClose).toHaveBeenCalledOnce();
  });

  it("tells its caller nothing while it shows a picture, or is closed", async () => {
    const lightbox = await mountFilePictureLightbox({ open: true, source: TOP_PHOTO });
    await lightbox.update({ open: false, source: undefined });
    expect(lightbox.onClose).not.toHaveBeenCalled();
  });
});

/** Mounts the lightbox as a room holds it: always there, opened and closed by `open`. */
async function mountFilePictureLightbox(given: { open: boolean; source: SourceView | undefined }) {
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
    this.open = true;
  };
  const queryClient = createQueryClient();
  const platform = createMockPlatform({});
  const onClose = vi.fn();
  const createLightbox = (props: { open: boolean; source: SourceView | undefined }, sessionView: SessionView) => (
    <QueryClientProvider client={queryClient}>
      <PlatformProvider platform={platform} queryClient={queryClient}>
        <FilePictureLightbox {...props} sessionView={sessionView} onClose={onClose} />
      </PlatformProvider>
    </QueryClientProvider>
  );
  const mounted = await mount(createLightbox(given, SESSION_VIEW));
  unmount = mounted.unmount;
  return {
    onClose,
    update: (props: { open: boolean; source: SourceView | undefined }) =>
      mounted.update(createLightbox(props, SESSION_VIEW)),
    getDialog: () => mounted.host.querySelector("dialog")!,
    getPictureButton: (pictureName: string) =>
      mounted.host.querySelector<HTMLButtonElement>(`button[aria-label="${pictureName}"]`)!,
    getPicturePositionText: () => mounted.host.querySelector("output")!.textContent,
  };
}
