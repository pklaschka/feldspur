// @vitest-environment happy-dom
/**
 * Room “Zeitachse”, the picture in the sidebar of a file (`rooms/timeline/FilePicture.tsx`, findings 12 and 13 of the
 * test on 20.12.2026): a video shows the frame under the playhead, and “Groß ansehen” shows a picture or video large
 * (`ui/Lightbox`).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { PROJECT, SESSION_ID } from "../src/renderer/gallery/fixtures.ts";
import { VIEW_WITH_EVIDENCE } from "../src/renderer/gallery/timeline-inspector.tsx";
import { playback, resetRoomStores } from "../src/renderer/platform/index.ts";
import { click, closeApps, openApp, settleAfter } from "./shell-app.tsx";
import { standInForPlayersAndWebAudio } from "./stand-in-players.ts";

const ROOM = `/session/${SESSION_ID}/timeline/clocks`;
const VIDEO = VIEW_WITH_EVIDENCE.sources.find((source) => source.id === "v2")!;
const PHOTO = VIEW_WITH_EVIDENCE.sources.find((source) => source.kind === "photo" && source.previewable)!;

const getSidebar = () => document.querySelector('aside[aria-label="Ausgewählte Datei"]')!;
const getEnlargeButton = () => getSidebar().querySelector<HTMLButtonElement>('button[aria-label="Groß ansehen"]');
const openSidebarOf = (sourceId: string) =>
  openApp(`${ROOM}?source=${sourceId}`, PROJECT, { getSession: async () => VIEW_WITH_EVIDENCE });

describe("the picture in a file's sidebar", () => {
  beforeEach(() => {
    standInForPlayersAndWebAudio();
    // happy-dom has no `requestClose` yet; in Chromium it closes the dialog unless its `cancel` is prevented.
    Object.defineProperty(HTMLDialogElement.prototype, "requestClose", {
      configurable: true,
      value(this: HTMLDialogElement) {
        this.close();
      },
    });
  });
  afterEach(() => {
    closeApps();
    resetRoomStores();
    playback.reset();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    Reflect.deleteProperty(HTMLDialogElement.prototype, "requestClose");
  });

  it("shows a video at the frame under the playhead, and its first frame while the playhead is outside it", async () => {
    // Given
    await openSidebarOf(VIDEO.id);
    const video = getSidebar().querySelector("video")!;

    // When: the playhead stands 90 s into the video
    await settleAfter(() => playback.seek(VIDEO.startPlainDateTimeMs! + 90_000));

    // Then
    expect(video.muted).toBe(true);
    expect(video.currentTime).toBe(90);

    // When: the playhead leaves it
    await settleAfter(() => playback.seek(VIDEO.endPlainDateTimeMs! + 1000));

    // Then
    expect(video.currentTime).toBe(0);
  });

  it("runs the video along while the time axis plays", async () => {
    // Given
    const play = vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue();
    await openSidebarOf(VIDEO.id);
    await settleAfter(() => playback.seek(VIDEO.startPlainDateTimeMs! + 1000));

    // When
    await settleAfter(() => playback.play());

    // Then
    expect(play).toHaveBeenCalled();
  });

  it.each`
    kind       | sourceId
    ${"video"} | ${VIDEO.id}
    ${"photo"} | ${PHOTO.id}
  `("shows the $kind large behind “Groß ansehen”, closed again by the cross", async ({ sourceId }) => {
    // Given
    await openSidebarOf(sourceId);

    // When
    await click(getEnlargeButton());

    // Then
    const lightbox = [...document.querySelectorAll("dialog")].find((dialog) => dialog.open)!;
    expect(lightbox.querySelector("h1")!.textContent).toContain(
      VIEW_WITH_EVIDENCE.sources.find((source) => source.id === sourceId)!.fileName,
    );
    expect(lightbox.querySelector("img, video")).not.toBeNull();

    // When
    await click(lightbox.querySelector('button[aria-label="Schließen"]'));

    // Then
    expect(lightbox.open).toBe(false);
  });

  it("lays the magnifier over a photo shown large, by “Lupe” and by the key L, but offers none for a video", async () => {
    // Given
    await openSidebarOf(PHOTO.id);
    await click(getEnlargeButton());
    const lightbox = [...document.querySelectorAll("dialog")].find((dialog) => dialog.open)!;
    const magnifierButton = [...lightbox.querySelectorAll("button")].find((button) => button.textContent === "Lupe")!;

    // When
    await click(magnifierButton);

    // Then
    expect(magnifierButton.getAttribute("aria-pressed")).toBe("true");
    expect(lightbox.querySelector("canvas")).not.toBeNull();

    // When: L inside the lightbox, where the commands' keys wait
    await settleAfter(() =>
      lightbox
        .querySelector("h1")!
        .dispatchEvent(new KeyboardEvent("keydown", { code: "KeyL", key: "l", bubbles: true })),
    );

    // Then
    expect(magnifierButton.getAttribute("aria-pressed")).toBe("false");
    expect(lightbox.querySelector("canvas")).toBeNull();

    // When: a video shown large
    await click(lightbox.querySelector('button[aria-label="Schließen"]'));
    closeApps();
    await openSidebarOf(VIDEO.id);
    await click(getEnlargeButton());

    // Then
    const videoLightbox = [...document.querySelectorAll("dialog")].find((dialog) => dialog.open)!;
    expect([...videoLightbox.querySelectorAll("button")].some((button) => button.textContent === "Lupe")).toBe(false);
  });

  it("offers no “Groß ansehen” for a sound recording", async () => {
    await openSidebarOf(VIEW_WITH_EVIDENCE.sources.find((source) => source.kind === "audio")!.id);
    expect(getEnlargeButton()).toBeNull();
  });
});
