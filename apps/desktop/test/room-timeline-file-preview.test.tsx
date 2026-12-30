// @vitest-environment happy-dom
/**
 * Room “Zeitachse”, the picture in the sidebar of a file (`rooms/timeline/FilePreview.tsx`, findings 12 and 13 of the
 * test on 20.12.2026): a video shows the frame under the playhead, and “Groß ansehen” shows a picture or video large
 * (`ui/Lightbox`).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { PROJECT, SESSION_ID } from "../src/renderer/gallery/fixtures.ts";
import { DIARY_VIEW, PDF_SCAN_ID } from "../src/renderer/gallery/timeline-diary-fixture.ts";
import { VIEW_WITH_EVIDENCE } from "../src/renderer/gallery/timeline-inspector.tsx";
import { playback, resetRoomStores } from "../src/renderer/platform/index.ts";
import { click, closeApps, openApp, settleAfter } from "./shell-app.tsx";
import { standInForPlayersAndWebAudio } from "./stand-in-players.ts";

// happy-dom cannot run pdf.js: a stand-in opens every PDF as one page of 600 × 800 points and draws nothing.
const pdfPageRender = vi.hoisted(() => vi.fn(() => ({ promise: Promise.resolve(), cancel: () => undefined })));

const ROOM = `/session/${SESSION_ID}/timeline/clocks`;

vi.mock("pdfjs-dist", () => ({
  GlobalWorkerOptions: {},
  getDocument: () => ({
    promise: Promise.resolve({
      getPage: async () => ({
        getViewport: ({ scale }: { scale: number }) => ({ width: 600 * scale, height: 800 * scale }),
        render: pdfPageRender,
      }),
    }),
  }),
}));

const VIDEO = VIEW_WITH_EVIDENCE.sources.find((source) => source.id === "v2")!;
const PHOTO = VIEW_WITH_EVIDENCE.sources.find((source) => source.sourceKind === "photo" && source.previewable)!;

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

  it("keeps a video that ended before the end of its place on its last frame, instead of starting it over", async () => {
    // Given: the axis plays inside the video, whose file has just ended (it is a little shorter than its place)
    await openSidebarOf(VIDEO.id);
    const video = getSidebar().querySelector("video")!;
    // The axis's own players share the stand-in `play`; only the calls on this video count.
    const play = vi.spyOn(video, "play").mockResolvedValue();
    vi.spyOn(video, "paused", "get").mockReturnValue(true);
    vi.spyOn(video, "ended", "get").mockReturnValue(true);

    // When
    await settleAfter(() => playback.seek(VIDEO.endPlainDateTimeMs! - 500));
    await settleAfter(() => playback.play());

    // Then
    expect(play.mock.contexts).not.toContain(video);
  });

  it.each`
    sourceKind | sourceId
    ${"video"} | ${VIDEO.id}
    ${"photo"} | ${PHOTO.id}
  `("shows the $sourceKind large behind “Groß ansehen”, closed again by the cross", async ({ sourceId }) => {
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

  it("plays and stops with the space bar and with “Abspielen” while a video is shown large", async () => {
    // Given: a video shown large; the focus starts on the heading, and the commands' keys wait behind the dialog
    await openSidebarOf(VIDEO.id);
    await click(getEnlargeButton());
    const lightbox = [...document.querySelectorAll("dialog")].find((dialog) => dialog.open)!;
    const pressSpaceOn = (target: Element) =>
      settleAfter(() => target.dispatchEvent(new KeyboardEvent("keydown", { key: " ", code: "Space", bubbles: true })));

    // When: Space on the heading, then again
    await pressSpaceOn(lightbox.querySelector("h1")!);
    // Then
    expect(playback.get().playing).toBe(true);
    await pressSpaceOn(lightbox.querySelector("h1")!);
    expect(playback.get().playing).toBe(false);

    // When: the button in the heading of the lightbox
    const getPlaybackButton = () =>
      [...lightbox.querySelectorAll("button")].find((button) => /Abspielen|Anhalten/.test(button.textContent))!;
    await click(getPlaybackButton());
    // Then
    expect(playback.get().playing).toBe(true);
    expect(getPlaybackButton().textContent).toContain("Anhalten");

    // When: Space on that button stops once (the room plays there, the lightbox does not play again)
    await pressSpaceOn(getPlaybackButton());
    // Then
    expect(playback.get().playing).toBe(false);

    // When: Space on the cross
    await pressSpaceOn(lightbox.querySelector('button[aria-label="Schließen"]')!);
    // Then: it stays with the button
    expect(playback.get().playing).toBe(false);
  });

  it.each`
    sourceKind | sourceId    | key             | movedSeconds
    ${"video"} | ${VIDEO.id} | ${"F9"}         | ${5}
    ${"video"} | ${VIDEO.id} | ${"F3"}         | ${-5}
    ${"video"} | ${VIDEO.id} | ${"ArrowRight"} | ${1}
    ${"photo"} | ${PHOTO.id} | ${"F8"}         | ${-5}
    ${"photo"} | ${PHOTO.id} | ${"F5"}         | ${5}
    ${"photo"} | ${PHOTO.id} | ${"ArrowRight"} | ${0}
  `(
    "$key moves the playhead by $movedSeconds s and F4 plays while a $sourceKind is shown large",
    async ({ sourceId, key, movedSeconds }) => {
      // Given: the playhead a minute into the video, and the file shown large
      const startPlainDateTimeMs = VIDEO.startPlainDateTimeMs! + 60_000;
      await openSidebarOf(sourceId);
      await settleAfter(() => playback.seek(startPlainDateTimeMs));
      await click(getEnlargeButton());
      const heading = document.querySelector("dialog[open] h1")!;
      const pressOnHeading = (pressedKey: string) =>
        settleAfter(() =>
          heading.dispatchEvent(
            new KeyboardEvent("keydown", { key: pressedKey, code: pressedKey, bubbles: true, cancelable: true }),
          ),
        );
      // When
      await pressOnHeading(key);
      // Then
      expect(playback.get().positionPlainDateTimeMs).toBe(startPlainDateTimeMs + movedSeconds * 1000);
      // When, Then
      await pressOnHeading("F4");
      expect(playback.get().playing).toBe(true);
      await pressOnHeading("F4");
      expect(playback.get().playing).toBe(false);
    },
  );

  it("shows the first scan page of a PDF scan, drawn by pdf.js, and large with “Lupe”", async () => {
    // Given
    await openApp(`${ROOM}?source=${PDF_SCAN_ID}`, PROJECT, { getSession: async () => DIARY_VIEW });

    // Then: the first page is drawn into the sidebar, in its proportions
    const sidebarCanvas = getSidebar().querySelector("canvas")!;
    expect(pdfPageRender).toHaveBeenCalled();
    expect(sidebarCanvas.width / sidebarCanvas.height).toBeCloseTo(600 / 800);

    // When
    await click(getEnlargeButton());

    // Then: shown large, with “Lupe”
    const lightbox = [...document.querySelectorAll("dialog")].find((dialog) => dialog.open)!;
    expect(lightbox.querySelector('canvas[role="img"]')).not.toBeNull();
    expect([...lightbox.querySelectorAll("button")].some((button) => button.textContent === "Lupe")).toBe(true);
  });

  it("offers no “Groß ansehen” for a sound recording", async () => {
    await openSidebarOf(VIEW_WITH_EVIDENCE.sources.find((source) => source.sourceKind === "audio")!.id);
    expect(getEnlargeButton()).toBeNull();
  });
});

function getEnlargeButton() {
  return getSidebar().querySelector<HTMLButtonElement>('button[aria-label="Groß ansehen"]');
}

function getSidebar() {
  return document.querySelector('aside[aria-label="Ausgewählte Datei"]')!;
}

function openSidebarOf(sourceId: string) {
  return openApp(`${ROOM}?source=${sourceId}`, PROJECT, { getSession: async () => VIEW_WITH_EVIDENCE });
}
