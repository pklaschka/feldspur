// @vitest-environment happy-dom
/**
 * Room “Zeitachse”, the picture in the sidebar of a file (`rooms/timeline/fileInspector/FilePreview.tsx`) and what “Groß ansehen”
 * or the key F opens from it: a video in `TimelineVideoLightbox` (in step with the playhead, its seek bar, the keys that play
 * and skip, “Ton hören von”, a video that cannot be played and “Erneut laden”), a photo or scan in the
 * `FilePictureLightbox` (magnifier, paging through a stack or the pages of a PDF, a missing original).
 */
import { formatDuration, toPlainTimeString } from "@feldspur/core/time";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import {
  PROJECT,
  SESSION_ID,
  VIEW_WITH_PHOTO_STACK,
} from "../../../../src/renderer/gallery/fixtures/session-fixture.ts";
import { DIARY_VIEW, PDF_SCAN_ID } from "../../../../src/renderer/gallery/fixtures/timeline-diary-fixture.ts";
import { VIEW_WITH_EVIDENCE } from "../../../../src/renderer/gallery/timeline/timeline-inspector.tsx";
import { playback } from "../../../../src/renderer/platform/playback.ts";
import { resetRoomStores } from "../../../../src/renderer/platform/roomStore.ts";
import { timeline } from "../../../../src/renderer/rooms/timeline/store.ts";
import { getAudioSourceCandidatesOfSession } from "../../../../src/renderer/model/playback/audioSources.ts";
import type { SessionView, SourceView } from "../../../../src/shared/api/index.ts";
import { click, closeApps, openApp, press, settleAfter, type } from "../../shell/shell-app.tsx";
import { standInForPlayersAndWebAudio } from "../../../stand-in-players.ts";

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
/** The other recordings that run at some moment the video runs too. */
const OVERLAPPING_RECORDINGS = getAudioSourceCandidatesOfSession(VIEW_WITH_EVIDENCE, VIDEO).map((recording) =>
  VIEW_WITH_EVIDENCE.sources.find((source) => source.id === recording.sourceId)!,
);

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
  `("opens the $sourceKind in the lightbox behind “Groß ansehen”, closed again by the cross", async ({ sourceId }) => {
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

  it("lays the magnifier over a photo in the lightbox, by “Lupe” and by the key L, but offers none for a video", async () => {
    // Given
    await openSidebarOf(PHOTO.id);
    await click(getEnlargeButton());
    const lightbox = [...document.querySelectorAll("dialog")].find((dialog) => dialog.open)!;
    const magnifierButton = getMagnifierButton(lightbox)!;
    expect(magnifierButton.textContent).toBe("LupeL");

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

    // When: a video in the lightbox
    await click(lightbox.querySelector('button[aria-label="Schließen"]'));
    closeApps();
    await openSidebarOf(VIDEO.id);
    await click(getEnlargeButton());

    // Then
    const videoLightbox = [...document.querySelectorAll("dialog")].find((dialog) => dialog.open)!;
    expect(getMagnifierButton(videoLightbox)).toBeNull();
  });

  it("plays and stops with the space bar and with “Abspielen” while a video is in the lightbox", async () => {
    // Given: a video in the lightbox; the focus starts on the heading, and the commands' keys wait behind the dialog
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

    // When: the main button below the video
    const getPlaybackButton = () =>
      [...lightbox.querySelectorAll("button")].find((button) => /Abspielen|Anhalten/.test(button.textContent))!;
    await click(getPlaybackButton());
    // Then
    expect(playback.get().playing).toBe(true);
    expect(getPlaybackButton().textContent).toContain("Anhalten");

    // When: Space on that button: the lightbox leaves it to the button, which the browser presses itself
    await pressSpaceOn(getPlaybackButton());
    // Then: the lightbox has not stopped it a second time
    expect(playback.get().playing).toBe(true);
    await click(getPlaybackButton());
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
    "$key moves the playhead by $movedSeconds s and F4 plays while a $sourceKind is in the lightbox",
    async ({ sourceId, key, movedSeconds }) => {
      // Given: the playhead a minute into the video, and the file in the lightbox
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

  it("shows the first scan page of a PDF scan, drawn by pdf.js, and in the lightbox with “Lupe”", async () => {
    // Given
    await openApp(`${ROOM}?source=${PDF_SCAN_ID}`, PROJECT, { getSession: async () => DIARY_VIEW });

    // Then: the first page is drawn into the sidebar, in its proportions
    const sidebarCanvas = getSidebar().querySelector("canvas")!;
    expect(pdfPageRender).toHaveBeenCalled();
    expect(sidebarCanvas.width / sidebarCanvas.height).toBeCloseTo(600 / 800);

    // When
    await click(getEnlargeButton());

    // Then: in the lightbox, with “Lupe”
    const lightbox = [...document.querySelectorAll("dialog")].find((dialog) => dialog.open)!;
    expect(lightbox.querySelector('canvas[role="img"]')).not.toBeNull();
    expect(getMagnifierButton(lightbox)).not.toBeNull();
  });

  it("ends the magnifier with the first Esc, and leaves the second one to close the lightbox", async () => {
    // Given: a photo in the lightbox under the magnifier
    await openSidebarOf(PHOTO.id);
    await click(getEnlargeButton());
    const lightbox = getOpenLightbox();
    await click(getMagnifierButton(lightbox));
    expect(lightbox.textContent).toContain("Lupe beenden");
    const pressEscape = async () => {
      const keydown = new KeyboardEvent("keydown", { key: "Escape", code: "Escape", bubbles: true, cancelable: true });
      await settleAfter(() => lightbox.querySelector("h1")!.dispatchEvent(keydown));
      return keydown;
    };

    // When: Esc
    const firstKeydown = await pressEscape();

    // Then: the magnifier is off, and the key is taken, so the browser does not close the lightbox
    expect(firstKeydown.defaultPrevented).toBe(true);
    expect(getMagnifierButton(lightbox)!.getAttribute("aria-pressed")).toBe("false");
    expect(lightbox.open).toBe(true);
    expect(lightbox.textContent).not.toContain("Lupe beenden");

    // When: Esc once more
    const secondKeydown = await pressEscape();

    // Then: the key is left to the browser, which closes the dialog
    expect(secondKeydown.defaultPrevented).toBe(false);
  });

  it("ends the magnifier first when the lightbox is asked to close in another way than by the key", async () => {
    // Given
    await openSidebarOf(PHOTO.id);
    await click(getEnlargeButton());
    const lightbox = getOpenLightbox();
    await click(getMagnifierButton(lightbox));

    // When
    const cancel = new Event("cancel", { cancelable: true });
    await settleAfter(() => lightbox.dispatchEvent(cancel));

    // Then
    expect(cancel.defaultPrevented).toBe(true);
    expect(getMagnifierButton(lightbox)!.getAttribute("aria-pressed")).toBe("false");
  });

  it("goes five seconds back and on with F8 and F9 and with their buttons while a video is in the lightbox", async () => {
    // Given: a video in the lightbox, the playhead 90 s into it
    await openSidebarOf(VIDEO.id);
    await settleAfter(() => playback.seek(VIDEO.startPlainDateTimeMs! + 90_000));
    await click(getEnlargeButton());
    const lightbox = getOpenLightbox();
    const getPositionMediaMs = () => playback.get().positionPlainDateTimeMs! - VIDEO.startPlainDateTimeMs!;
    const pressKey = (key: string) =>
      settleAfter(() =>
        lightbox.querySelector("h1")!.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true })),
      );

    // When / Then
    await pressKey("F9");
    expect(getPositionMediaMs()).toBe(95_000);
    await pressKey("F8");
    await pressKey("F8");
    expect(getPositionMediaMs()).toBe(85_000);
    await click(findButton(lightbox, "+ 5 s"));
    expect(getPositionMediaMs()).toBe(90_000);
    await click(findButton(lightbox, "− 5 s"));
    expect(getPositionMediaMs()).toBe(85_000);
  });

  it("leaves playing and skipping to a flow of the task panel that has players of its own", async () => {
    // Given: an anchor is being set, the playhead stands 90 s into the video, and the video is in the lightbox
    await openSidebarOf(VIDEO.id);
    const startPlainDateTimeMs = VIDEO.startPlainDateTimeMs! + 90_000;
    await settleAfter(() => playback.seek(startPlainDateTimeMs));
    await settleAfter(() => timeline.send({ type: "startFlow", flow: { kind: "anchor", deviceId: VIDEO.deviceId! } }));
    await click(getEnlargeButton());
    const lightbox = getOpenLightbox();

    // When: the keys that play and skip in the video lightbox
    for (const key of ["F4", " ", "F8", "F9", "ArrowLeft", "ArrowRight"]) await pressInLightbox(key);

    // Then: the playhead stays, nothing plays, and the buttons rest
    expect(playback.get()).toMatchObject({ positionPlainDateTimeMs: startPlainDateTimeMs, playing: false });
    for (const buttonText of ["Abspielen", "− 5 s", "+ 5 s"])
      expect(findButton(lightbox, buttonText)!.disabled).toBe(true);

    // When: the flow ends
    await settleAfter(() => timeline.send({ type: "endFlow" }));
    await pressInLightbox("F9");

    // Then: the video lightbox skips again
    expect(playback.get().positionPlainDateTimeMs).toBe(startPlainDateTimeMs + 5000);
  });

  it("skips with F3 and F5 too and plays and pauses with F4 while a video is in the lightbox", async () => {
    // Given: a video in the lightbox, the playhead 90 s into it
    await openSidebarOf(VIDEO.id);
    await settleAfter(() => playback.seek(VIDEO.startPlainDateTimeMs! + 90_000));
    await click(getEnlargeButton());
    const lightbox = getOpenLightbox();
    const getPositionMediaMs = () => playback.get().positionPlainDateTimeMs! - VIDEO.startPlainDateTimeMs!;
    const pressKey = (key: string) =>
      settleAfter(() =>
        lightbox.querySelector("h1")!.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true })),
      );

    // When / Then
    await pressKey("F5");
    expect(getPositionMediaMs()).toBe(95_000);
    await pressKey("F3");
    await pressKey("F3");
    expect(getPositionMediaMs()).toBe(85_000);
    await pressKey("F4");
    expect(playback.get().playing).toBe(true);
    await pressKey("F4");
    expect(playback.get().playing).toBe(false);
  });

  it("stays inside the recording when F8 is pressed at its start", async () => {
    // Given
    await openSidebarOf(VIDEO.id);
    await settleAfter(() => playback.seek(VIDEO.startPlainDateTimeMs! + 2000));
    await click(getEnlargeButton());
    const lightbox = getOpenLightbox();

    // When
    await settleAfter(() =>
      lightbox.querySelector("h1")!.dispatchEvent(new KeyboardEvent("keydown", { key: "F8", bubbles: true })),
    );

    // Then
    expect(playback.get().positionPlainDateTimeMs).toBe(VIDEO.startPlainDateTimeMs);
  });

  it.each`
    way             | skip
    ${"F9"}         | ${() => pressInLightbox("F9")}
    ${"the button"} | ${() => click(findButton(getOpenLightbox(), "+ 5 s"))}
  `("goes on from the start of the recording with $way while the playhead is before it", async ({ skip }) => {
    // Given: a video in the lightbox, the playhead an hour before it
    await openSidebarOf(VIDEO.id);
    await settleAfter(() => playback.seek(VIDEO.startPlainDateTimeMs! - 3_600_000));
    await click(getEnlargeButton());
    // When
    await skip();
    // Then
    expect(playback.get().positionPlainDateTimeMs).toBe(VIDEO.startPlainDateTimeMs! + 5000);
  });

  it.each`
    where                 | offsetFromStartMs
    ${"before its start"} | ${-3_600_000}
    ${"past its end"}     | ${VIDEO.endPlainDateTimeMs! - VIDEO.startPlainDateTimeMs! + 60_000}
  `("plays a video in the lightbox from its start while the playhead is $where", async ({ offsetFromStartMs }) => {
    // Given: a video in the lightbox, the playhead outside it, so the seek bar stands at one of its ends
    await openSidebarOf(VIDEO.id);
    await settleAfter(() => playback.seek(VIDEO.startPlainDateTimeMs! + offsetFromStartMs));
    await click(getEnlargeButton());
    // When
    await pressInLightbox("F4");
    // Then: picture and seek bar run along from the first moment
    expect(playback.get().playing).toBe(true);
    const movedMs = playback.get().positionPlainDateTimeMs! - VIDEO.startPlainDateTimeMs!;
    expect(movedMs).toBeGreaterThanOrEqual(0);
    expect(movedMs).toBeLessThan(1000);
  });

  it("plays a video in the lightbox from the playhead while that is inside it, and pauses where it stands", async () => {
    // Given
    const insidePlainDateTimeMs = VIDEO.startPlainDateTimeMs! + 60_000;
    await openSidebarOf(VIDEO.id);
    await settleAfter(() => playback.seek(insidePlainDateTimeMs));
    await click(getEnlargeButton());
    // When
    await click(findButton(getOpenLightbox(), "Abspielen")!);
    // Then
    expect(playback.get().playing).toBe(true);
    expect(playback.get().positionPlainDateTimeMs).toBeGreaterThanOrEqual(insidePlainDateTimeMs);
    // When
    await pressInLightbox("F4");
    // Then
    expect(playback.get().playing).toBe(false);
    expect(playback.get().positionPlainDateTimeMs).toBeGreaterThanOrEqual(insidePlainDateTimeMs);
  });

  it("plays from the playhead again, also before the video, once the video lightbox is closed", async () => {
    // Given: a video in the lightbox and closed again, the playhead an hour before it
    const beforePlainDateTimeMs = VIDEO.startPlainDateTimeMs! - 3_600_000;
    await openSidebarOf(VIDEO.id);
    await click(getEnlargeButton());
    await settleAfter(() => getOpenLightbox().close());
    await settleAfter(() => playback.seek(beforePlainDateTimeMs));
    // When
    await settleAfter(() => document.body.dispatchEvent(new KeyboardEvent("keydown", { key: "F4", bubbles: true })));
    // Then
    expect(playback.get().playing).toBe(true);
    expect(playback.get().positionPlainDateTimeMs).toBeLessThan(VIDEO.startPlainDateTimeMs!);
  });

  it("says in the place of a video in the sidebar that it cannot be shown, as for a photo", async () => {
    // Given
    await openSidebarOf(VIDEO.id);
    // When: its original cannot be read
    await settleAfter(() => getSidebar().querySelector("video")!.dispatchEvent(new Event("error")));
    // Then
    expect(getSidebar().querySelector("video")).toBeNull();
    expect(getSidebar().textContent).toContain(`${VIDEO.fileName} lässt sich nicht anzeigen.`);
    // And: “Groß ansehen” stays, where the reason and “Erneut laden” are
    expect(getEnlargeButton()).toBeTruthy();
  });

  it("says on the picture of a photo how many photos lie in its stack, and nothing on one that stands for itself", async () => {
    // Given: the photo F-002 with F-003 stacked below it
    await openApp(`${ROOM}?source=f2`, PROJECT, { getSession: async () => VIEW_WITH_PHOTO_STACK });
    // Then
    expect(getSidebar().textContent).toContain("2 Fotos im Stapel");

    // Given: a photo that stands for itself
    closeApps();
    await openSidebarOf(PHOTO.id);
    // Then
    expect(getSidebar().textContent).not.toContain("im Stapel");
  });

  it("keeps the whole file name in the heading of the sidebar", async () => {
    // Given
    await openSidebarOf(VIDEO.id);
    // Then: its pieces read as one name
    expect(getSidebar().querySelector("h2")!.textContent).toBe(VIDEO.fileName);
  });

  it("leaves the skips to the whole axis again once the video lightbox is closed", async () => {
    // Given: a video in the lightbox and closed again, the playhead at its start
    await openSidebarOf(VIDEO.id);
    await click(getEnlargeButton());
    await settleAfter(() => getOpenLightbox().close());
    await settleAfter(() => playback.seek(VIDEO.startPlainDateTimeMs! + 2000));
    // When
    await settleAfter(() => document.body.dispatchEvent(new KeyboardEvent("keydown", { key: "F8", bubbles: true })));
    // Then
    expect(playback.get().positionPlainDateTimeMs).toBe(VIDEO.startPlainDateTimeMs! - 3000);
  });

  it("moves the playhead to where the seek bar of a video in the lightbox is pressed, dragged, or stepped by key", async () => {
    // Given: a video in the lightbox; its seek bar is 1000 px wide
    await openSidebarOf(VIDEO.id);
    await click(getEnlargeButton());
    const seekBar = getOpenLightbox().querySelector<HTMLElement>('[role="slider"]')!;
    vi.spyOn(seekBar, "getBoundingClientRect").mockReturnValue(new DOMRect(100, 0, 1000, 40));
    const recordingDurationMs = VIDEO.endPlainDateTimeMs! - VIDEO.startPlainDateTimeMs!;
    const getPositionMediaMs = () => playback.get().positionPlainDateTimeMs! - VIDEO.startPlainDateTimeMs!;
    const firePointer = (eventType: string, clientX: number) =>
      settleAfter(() => seekBar.dispatchEvent(new MouseEvent(eventType, { clientX, button: 0, bubbles: true })));

    // When: pressed a quarter into the seek bar
    await firePointer("pointerdown", 350);
    // Then
    expect(getPositionMediaMs()).toBeCloseTo(recordingDurationMs / 4, 0);
    expect(seekBar.getAttribute("aria-label")).toBe("Stelle in der Aufnahme");
    expect(seekBar.getAttribute("aria-valuetext")).toMatch(/^\d\d:\d\d:\d\d Uhr, Stelle [\d:]+ von [\d:]+$/);

    // When: dragged past the end, then released and moved back without a press
    await firePointer("pointermove", 5000);
    expect(getPositionMediaMs()).toBe(recordingDurationMs);
    await firePointer("pointerup", 5000);
    await firePointer("pointermove", 350);
    // Then: a move without a press does nothing
    expect(getPositionMediaMs()).toBe(recordingDurationMs);

    // When: the keys of the slider
    const pressKey = (key: string, shiftKey = false) =>
      settleAfter(() => seekBar.dispatchEvent(new KeyboardEvent("keydown", { key, shiftKey, bubbles: true })));
    await pressKey("Home");
    expect(getPositionMediaMs()).toBe(0);
    await pressKey("ArrowRight");
    expect(getPositionMediaMs()).toBe(1000);
    await pressKey("ArrowRight", true);
    expect(getPositionMediaMs()).toBe(6000);
    await pressKey("ArrowLeft");
    expect(getPositionMediaMs()).toBe(5000);
    await pressKey("End");
    expect(getPositionMediaMs()).toBe(recordingDurationMs);
  });

  it("names the point under the pointer above the seek bar of a video in the lightbox, and on a stroke the start of its transcript line", async () => {
    // Given: a video in the lightbox with a transcript line at 6:50; its seek bar is 1000 px wide
    await openSidebarOf(VIDEO.id);
    await click(getEnlargeButton());
    const lightbox = getOpenLightbox();
    const seekBar = lightbox.querySelector<HTMLElement>('[role="slider"]')!;
    vi.spyOn(seekBar, "getBoundingClientRect").mockReturnValue(new DOMRect(100, 0, 1000, 40));
    const getMarkText = () => seekBar.parentElement!.querySelector("[popover]")!.textContent;
    const movePointerTo = (clientX: number) =>
      settleAfter(() => seekBar.dispatchEvent(new MouseEvent("pointermove", { clientX, bubbles: true })));
    const recordingDurationMs = VIDEO.endPlainDateTimeMs! - VIDEO.startPlainDateTimeMs!;
    const getPointText = (mediaMs: number) =>
      `${toPlainTimeString(VIDEO.startPlainDateTimeMs! + mediaMs)} Uhr · Stelle ${formatDuration(mediaMs)}`;
    expect(lightbox.textContent).toContain("Striche im Balken: Zeilen im Transkript");
    expect(getMarkText()).toBe("");

    // When: the pointer is a quarter into the seek bar, where no stroke stands
    await movePointerTo(350);
    // Then
    expect(getMarkText()).toBe(getPointText(recordingDurationMs / 4));
    expect(getMarkText()).toMatch(/^\d\d:\d\d:\d\d Uhr · Stelle \d+:\d\d$/);

    // When: on the stroke of the line, two pixels beside it
    const strokeClientX = 100 + (410_000 / recordingDurationMs) * 1000;
    await movePointerTo(strokeClientX + 2);
    // Then
    expect(getMarkText()).toBe(
      `${getPointText(Math.round(410_000 + (2 / 1000) * recordingDurationMs))}\nB2: Drei Meter. Wegen der Feuerwehrzufahrt, ja.`,
    );

    // When: ten pixels beside the stroke
    await movePointerTo(strokeClientX + 10);
    // Then: the point alone
    expect(getMarkText()).not.toContain("B2");
    expect(seekBar.hasAttribute("title")).toBe(false);

    // When: the pointer leaves the seek bar
    const lastMarkText = getMarkText();
    await settleAfter(() =>
      seekBar.dispatchEvent(new MouseEvent("pointerout", { bubbles: true, relatedTarget: document.body })),
    );
    // Then: while the mark fades out it keeps its words
    expect(getMarkText()).toBe(lastMarkText);

    // When: → on the seek bar
    await settleAfter(() => seekBar.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true })));
    // Then: the mark stands at the playhead
    expect(getMarkText()).toBe(getPointText(1000));
  });

  it("keeps “Tempo” below a video in the lightbox, resting, and says that only the room “Transkription” offers another", async () => {
    // Given
    await openSidebarOf(VIDEO.id);
    await click(getEnlargeButton());
    const lightbox = getOpenLightbox();

    // Then: it stands there, cannot be operated, and says why
    const tempoButton = findButton(lightbox, "Tempo 1,0×")!;
    expect(tempoButton.disabled).toBe(false);
    expect(tempoButton.getAttribute("aria-disabled")).toBe("true");
    expect(document.getElementById(tempoButton.getAttribute("aria-describedby")!)!.textContent).toBe(
      "Ein anderes Tempo gibt es nur im Raum „Transkription“.",
    );

    // When: pressed
    await click(tempoButton);
    // Then: nothing opens
    expect(lightbox.querySelector('[role="menu"]')).toBeNull();
  });

  describe("“Ton hören von” below a video in the lightbox", () => {
    it("offers all recordings first, then the video itself and each recording that runs at the same time", async () => {
      // Given
      await openSidebarOf(VIDEO.id);
      await click(getEnlargeButton());
      const select = getAudioSourceSelect();

      // Then: named by its label, on “allen Aufnahmen”, and it says what it is for
      expect(select.labels[0]!.textContent).toBe("Ton hören von");
      expect(select.disabled).toBe(false);
      expect(select.selectedOptions[0]!.textContent).toBe("allen Aufnahmen");
      expect([...select.options].map((option) => option.textContent)).toEqual([
        "allen Aufnahmen",
        "dieser Aufnahme",
        ...OVERLAPPING_RECORDINGS.map((recording) => `${recording.label} ${recording.fileName.replace(/\.\w+$/, "")}`),
      ]);
      expect(document.getElementById(select.getAttribute("aria-describedby")!)!.textContent).toBe(
        "Zum Prüfen kannst du eine Aufnahme allein hören. Nach dem Schließen spielt die Zeitachse wieder alle Aufnahmen.",
      );
      expect(timeline.get().onlyAudibleSourceId).toBeNull();
    });

    it("lets the chosen recording sound alone while the axis plays, and all of them again once the video is closed", async () => {
      // Given: the axis plays inside the video, in the lightbox; every recording under the playhead sounds
      const players = standInForPlayersAndWebAudio();
      const getSoundingSourceIds = () =>
        VIEW_WITH_EVIDENCE.sources
          .filter((source) =>
            players.play.mock.contexts.some(
              (player) =>
                player instanceof HTMLAudioElement && player.src.includes(source.id) && players.isPlaying(player),
            ),
          )
          .map((source) => source.id);
      await openSidebarOf(VIDEO.id);
      await settleAfter(() => playback.seek(VIDEO.startPlainDateTimeMs! + 90_000));
      await click(getEnlargeButton());
      await pressInLightbox("F4");
      // Several recordings start together; until they have, the axis takes up no other choice.
      while (playback.get().isWarmingUp) await waitForFrame();
      const allSourceIds = [VIDEO.id, ...OVERLAPPING_RECORDINGS.map((recording) => recording.id)].toSorted();
      expect(getSoundingSourceIds().toSorted()).toEqual(allSourceIds);

      // When: “dieser Aufnahme”
      await type(getAudioSourceSelect(), VIDEO.id);
      await waitForFrame();
      // Then: the video alone, and the choice is read out
      expect(getSoundingSourceIds()).toEqual([VIDEO.id]);
      expect(document.body.textContent).toContain(`Ton von ${VIDEO.label}`);

      // When: another recording
      await type(getAudioSourceSelect(), OVERLAPPING_RECORDINGS[0]!.id);
      await waitForFrame();
      // Then
      expect(getSoundingSourceIds()).toEqual([OVERLAPPING_RECORDINGS[0]!.id]);

      // When: closed with Esc
      await settleAfter(() => getOpenLightbox().close());
      await waitForFrame();
      // Then: the axis plays all of them again, and the next video lightbox starts with all as well
      expect(timeline.get().onlyAudibleSourceId).toBeNull();
      expect(getSoundingSourceIds().toSorted()).toEqual(allSourceIds);
      await click(getEnlargeButton());
      expect(getAudioSourceSelect().selectedOptions[0]!.textContent).toBe("allen Aufnahmen");
    });

    it.each`
      situation                           | getSourcesLater
      ${"its original turns out missing"} | ${(sources: SourceView[], lostId: string) => sources.map((source) => (source.id === lostId ? { ...source, file: "missing" } : source))}
      ${"it is no longer in the session"} | ${(sources: SourceView[], lostId: string) => sources.filter((source) => source.id !== lostId)}
    `(
      "goes back to all recordings when the chosen one can no longer be heard: $situation",
      async ({ getSourcesLater }: { getSourcesLater: (sources: SourceView[], lostId: string) => SourceView[] }) => {
        // Given: a video in the lightbox while the session is read anew, one recording chosen meanwhile
        const lostId = OVERLAPPING_RECORDINGS[0]!.id;
        let answerWithSessionView: (sessionView: SessionView) => void = () => {};
        const laterSessionView = new Promise<SessionView>((resolve) => (answerWithSessionView = resolve));
        let isInLightbox = false;
        await openApp(`${ROOM}?source=${VIDEO.id}`, PROJECT, {
          getSession: async () => (isInLightbox ? laterSessionView : VIEW_WITH_EVIDENCE),
        });
        isInLightbox = true;
        await click(getEnlargeButton());
        await type(getAudioSourceSelect(), lostId);
        expect(timeline.get().onlyAudibleSourceId).toBe(lostId);

        // When
        const sources = getSourcesLater(VIEW_WITH_EVIDENCE.sources, lostId);
        await settleAfter(() => answerWithSessionView({ ...VIEW_WITH_EVIDENCE, sources }));

        // Then: the field and the axis agree
        expect([...getAudioSourceSelect().options].map((option) => option.value)).not.toContain(lostId);
        expect(getAudioSourceSelect().selectedOptions[0]!.textContent).toBe("allen Aufnahmen");
        expect(timeline.get().onlyAudibleSourceId).toBeNull();
      },
    );

    it("says below the choice while the chosen recording does not run where the playhead stands", async () => {
      // Given: a video in the lightbox, another recording chosen, the playhead inside both
      await openSidebarOf(VIDEO.id);
      const otherRecording = OVERLAPPING_RECORDINGS[0]!;
      await settleAfter(() =>
        playback.seek(Math.max(VIDEO.startPlainDateTimeMs!, otherRecording.startPlainDateTimeMs!) + 1000),
      );
      await click(getEnlargeButton());
      await type(getAudioSourceSelect(), otherRecording.id);
      const status = getOpenLightbox().querySelector('[role="status"]')!;
      expect(status.textContent).toBe("");

      // When: the playhead leaves the chosen recording
      await settleAfter(() => playback.seek(otherRecording.endPlainDateTimeMs! + 1000));
      // Then: the same live region says so
      expect(getOpenLightbox().querySelector('[role="status"]')).toBe(status);
      expect(status.textContent).toBe(`${otherRecording.label} läuft hier nicht. Du hörst nichts.`);

      // When: all recordings again
      await type(getAudioSourceSelect(), "");
      // Then
      expect(status.textContent).toBe("");
    });

    it("is greyed out for a video that runs alone", async () => {
      // Given: the session with the video as its only recording
      const sources = VIEW_WITH_EVIDENCE.sources.filter(
        (source) => source.id === VIDEO.id || (source.sourceKind !== "audio" && source.sourceKind !== "video"),
      );
      await openApp(`${ROOM}?source=${VIDEO.id}`, PROJECT, {
        getSession: async () => ({ ...VIEW_WITH_EVIDENCE, sources }),
      });
      await click(getEnlargeButton());

      // Then
      expect(getAudioSourceSelect().disabled).toBe(true);
      expect(getAudioSourceSelect().selectedOptions[0]!.textContent).toBe("allen Aufnahmen");
      expect(document.getElementById(getAudioSourceSelect().getAttribute("aria-describedby")!)!.textContent).toBe(
        "Keine andere Aufnahme läuft zur selben Zeit.",
      );
    });
  });

  it("says in the place of the picture that a video cannot be played, without seek bar and playback buttons", async () => {
    // Given: a video in the lightbox
    await openSidebarOf(VIDEO.id);
    await click(getEnlargeButton());
    const lightbox = getOpenLightbox();

    // When: the browser cannot play it
    await settleAfter(() => lightbox.querySelector("video")!.dispatchEvent(new Event("error")));

    // Then
    expect(lightbox.querySelector('[role="alert"]')!.textContent).toContain(
      `${VIDEO.label} lässt sich nicht abspielen.`,
    );
    expect(lightbox.querySelector("video")).toBeNull();
    expect(lightbox.querySelector('[role="slider"]')).toBeNull();
    expect(findButton(lightbox, "Abspielen")).toBeUndefined();

    // When: a key that would play
    await pressInLightbox("F4");
    // Then
    expect(playback.get().playing).toBe(false);

    // And: no way to the originals, since this one is there
    expect(findButton(lightbox, "Originale suchen…")).toBeUndefined();
  });

  it("keeps the sentence in the place of a video until “Erneut laden” has brought the video back", async () => {
    // Given: a video in the lightbox that could not be loaded
    await openSidebarOf(VIDEO.id);
    await click(getEnlargeButton());
    const lightbox = getOpenLightbox();
    const failedMediaAddress = lightbox.querySelector("video")!.src;
    await settleAfter(() => lightbox.querySelector("video")!.dispatchEvent(new Event("error")));
    const trouble = lightbox.querySelector('[role="alert"]')!;
    const troubleText = trouble.textContent;
    const retryButton = findButton(lightbox, "Erneut laden")!;

    // When: “Erneut laden”
    await click(retryButton);

    // Then: the file is read under another address, behind the sentence, which stands there as before
    expect(lightbox.querySelector("video")!.src).not.toBe(failedMediaAddress);
    expect(lightbox.querySelector('[role="alert"]')).toBe(trouble);
    expect(trouble.textContent).toBe(troubleText);
    expect(lightbox.querySelector('[role="slider"]')).toBeNull();
    expect(findButton(lightbox, "Abspielen")).toBeUndefined();

    // When: it fails again, then nothing has moved, not even the button
    await settleAfter(() => lightbox.querySelector("video")!.dispatchEvent(new Event("error")));
    expect(lightbox.querySelector('[role="alert"]')).toBe(trouble);
    expect(findButton(lightbox, "Erneut laden")).toBe(retryButton);

    // When: the next try finds the file
    await click(retryButton);
    await settleAfter(() => lightbox.querySelector("video")!.dispatchEvent(new Event("loadedmetadata")));

    // Then: the video, its seek bar and its buttons
    expect(lightbox.querySelector('[role="alert"]')).toBeNull();
    expect(lightbox.querySelector('[role="slider"]')).not.toBeNull();
    expect(findButton(lightbox, "Abspielen")).toBeDefined();
  });

  it("keeps the sentence in the place of a picture until “Erneut laden” has brought the picture back", async () => {
    // Given: a photo in the lightbox that could not be loaded
    await openSidebarOf(PHOTO.id);
    await click(getEnlargeButton());
    const lightbox = getOpenLightbox();
    await settleAfter(() => lightbox.querySelector("img")!.dispatchEvent(new Event("error")));
    const trouble = lightbox.querySelector('[role="alert"]')!;

    // When: “Erneut laden” fails
    await click(findButton(lightbox, "Erneut laden"));
    expect(lightbox.querySelector('[role="alert"]')).toBe(trouble);
    await settleAfter(() => lightbox.querySelector("img")!.dispatchEvent(new Event("error")));
    // Then
    expect(lightbox.querySelector('[role="alert"]')).toBe(trouble);

    // When: the next try finds the file
    await click(findButton(lightbox, "Erneut laden"));
    const image = lightbox.querySelector("img")!;
    Object.defineProperties(image, { naturalWidth: { value: 400 }, naturalHeight: { value: 300 } });
    await settleAfter(() => image.dispatchEvent(new Event("load")));
    // Then
    expect(lightbox.querySelector('[role="alert"]')).toBeNull();
    // And: it is the very picture that was loaded behind the sentence, not one that loads a second time
    expect(lightbox.querySelector("img")).toBe(image);
  });

  it("looks at the originals again when a video cannot be played, and then leads to where a vanished folder is looked for", async () => {
    // Given: the session was read while the video's folder was still there; it has been renamed since
    let isFolderGone = false;
    const { history } = await openApp(`${ROOM}?source=${VIDEO.id}`, PROJECT, {
      getSession: async () => ({
        ...VIEW_WITH_EVIDENCE,
        sources: VIEW_WITH_EVIDENCE.sources.map((source) =>
          source.id === VIDEO.id && isFolderGone ? { ...source, file: "missing" as const } : source,
        ),
      }),
    });
    await click(getEnlargeButton());
    const lightbox = getOpenLightbox();
    isFolderGone = true;

    // When: the video cannot be loaded, and the session has been read anew
    await settleAfter(() => lightbox.querySelector("video")!.dispatchEvent(new Event("error")));
    await settleAfter(() => undefined);

    // Then: the stage says why and offers both ways on
    const trouble = lightbox.querySelector('[role="alert"]')!;
    expect(trouble.textContent).toContain(`${VIDEO.label} lässt sich nicht abspielen.`);
    expect(trouble.textContent).toContain("Feldspur findet das Original nicht.");
    expect(findButton(lightbox, "Erneut laden")).toBeDefined();

    // When
    await click(findButton(lightbox, "Originale suchen…"));

    // Then
    expect(history.location.pathname).toBe("/project/originals");
  });

  it("looks at the originals once per event: when a video is in the lightbox, when it fails and on “Erneut laden”", async () => {
    // Given: a video in the sidebar, the session read once
    const getSession = vi.fn(async () => VIEW_WITH_EVIDENCE);
    await openApp(`${ROOM}?source=${VIDEO.id}`, PROJECT, { getSession });
    getSession.mockClear();

    // When: in the lightbox, then
    await click(getEnlargeButton());
    expect(getSession).toHaveBeenCalledTimes(1);

    // When: it fails, then
    const lightbox = getOpenLightbox();
    await settleAfter(() => lightbox.querySelector("video")!.dispatchEvent(new Event("error")));
    expect(getSession).toHaveBeenCalledTimes(2);

    // When: “Erneut laden”, then
    await click(findButton(lightbox, "Erneut laden"));
    expect(getSession).toHaveBeenCalledTimes(3);
  });

  it("tries a video that could not be played once more when it is in the lightbox again", async () => {
    // Given: a video in the lightbox that cannot be played, closed again
    await openSidebarOf(VIDEO.id);
    await click(getEnlargeButton());
    await settleAfter(() => getOpenLightbox().querySelector("video")!.dispatchEvent(new Event("error")));
    await settleAfter(() => getOpenLightbox().close());

    // When
    await click(getEnlargeButton());

    // Then
    expect(getOpenLightbox().querySelector("video")).not.toBeNull();
    expect(getOpenLightbox().querySelector('[role="alert"]')).toBeNull();
  });

  it("shows the last frame of a video in the lightbox while the playhead is at or past its end", async () => {
    // Given
    await openSidebarOf(VIDEO.id);
    await click(getEnlargeButton());
    const video = getOpenLightbox().querySelector("video")!;

    // When: past the end
    await settleAfter(() => playback.seek(VIDEO.endPlainDateTimeMs! + 1000));

    // Then: the picture is where the playhead in the seek bar stands
    expect(video.currentTime).toBe((VIDEO.endPlainDateTimeMs! - VIDEO.startPlainDateTimeMs!) / 1000);

    // When: before its start
    await settleAfter(() => playback.seek(VIDEO.startPlainDateTimeMs! - 1000));

    // Then
    expect(video.currentTime).toBe(0);
  });

  it("leaves the playhead where it is for a video in the lightbox that has no place on the time axis", async () => {
    // Given: a video without a place, in the lightbox
    const sources = VIEW_WITH_EVIDENCE.sources.map((source) =>
      source.id === VIDEO.id ? { ...source, startPlainDateTimeMs: null, endPlainDateTimeMs: null } : source,
    );
    await openApp(`${ROOM}?source=${VIDEO.id}`, PROJECT, {
      getSession: async () => ({ ...VIEW_WITH_EVIDENCE, sources }),
    });
    await click(getEnlargeButton());
    const seekBar = getOpenLightbox().querySelector<HTMLElement>('[role="slider"]')!;
    vi.spyOn(seekBar, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, 1000, 40));
    const { positionPlainDateTimeMs } = playback.get();

    // When: the seek bar is pressed, and stepped by key
    await settleAfter(() =>
      seekBar.dispatchEvent(new MouseEvent("pointerdown", { clientX: 500, button: 0, bubbles: true })),
    );
    await settleAfter(() => seekBar.dispatchEvent(new KeyboardEvent("keydown", { key: "End", bubbles: true })));
    // And: the keys of the buttons, which rest as well
    await pressInLightbox("F9");
    await pressInLightbox("F4");

    // Then
    expect(findButton(getOpenLightbox(), "Abspielen")!.disabled).toBe(true);
    expect(playback.get().playing).toBe(false);
    expect(playback.get().positionPlainDateTimeMs).toBe(positionPlainDateTimeMs);
    expect(seekBar.getAttribute("aria-disabled")).toBe("true");
  });

  it("plays once while F4 is held down", async () => {
    // Given: a video in the lightbox
    await openSidebarOf(VIDEO.id);
    await settleAfter(() => playback.seek(VIDEO.startPlainDateTimeMs! + 90_000));
    await click(getEnlargeButton());
    const pressF4 = (repeat: boolean) =>
      settleAfter(() =>
        getOpenLightbox().dispatchEvent(new KeyboardEvent("keydown", { key: "F4", repeat, bubbles: true })),
      );

    // When
    await pressF4(false);
    await pressF4(true);

    // Then
    expect(playback.get().playing).toBe(true);
  });

  it("pages through the scan pages of a PDF scan by the small pictures of the thumbnail pager, each named as “Scanseite”", async () => {
    // Given: a PDF scan with several pages, in the lightbox
    await openApp(`${ROOM}?source=${PDF_SCAN_ID}`, PROJECT, { getSession: async () => DIARY_VIEW });
    await click(getEnlargeButton());
    const lightbox = getOpenLightbox();
    const pdfScanPages = DIARY_VIEW.scanPages.filter((scanPage) => scanPage.sourceId === PDF_SCAN_ID);
    // The raw page of the scan and, where the notebook's page number is known, that as well.
    const getPositionText = (numberInScan: number) => {
      const { diaryPageLabel } = pdfScanPages[numberInScan - 1]!;
      const scanPagePosition = `Scanseite ${numberInScan} von ${pdfScanPages.length}`;
      return diaryPageLabel === null ? scanPagePosition : `${scanPagePosition} · S. ${diaryPageLabel}`;
    };
    expect(pdfScanPages.some((scanPage) => scanPage.diaryPageLabel !== null)).toBe(true);

    // Then: it opens on the first page, which the thumbnail pager marks
    expect(lightbox.querySelector("output")!.textContent).toBe(getPositionText(1));
    expect(lightbox.querySelector("nav")!.getAttribute("aria-label")).toBe("Scanseiten");
    expect(lightbox.querySelector('nav button[aria-current="true"]')!.getAttribute("aria-label")).toBe(
      getPositionText(1),
    );
    expect(lightbox.querySelector('button[aria-label="Vorige Scanseite"]')!.getAttribute("aria-disabled")).toBe("true");

    // When: the small picture of the second page
    await click(lightbox.querySelector(`nav button[aria-label="${getPositionText(2)}"]`));

    // Then
    expect(lightbox.querySelector("output")!.textContent).toBe(getPositionText(2));
    expect(lightbox.querySelector('nav button[aria-current="true"]')!.getAttribute("aria-label")).toBe(
      getPositionText(2),
    );

    // When: ›
    await click(lightbox.querySelector('button[aria-label="Nächste Scanseite"]'));

    // Then
    expect(lightbox.querySelector("output")!.textContent).toBe(getPositionText(3));
    expect(lightbox.textContent).not.toMatch(/(?<!Scan)Seite \d+ von/);
  });

  it("says why a picture whose original is missing cannot be shown, and leads to where originals are looked for", async () => {
    // Given: a photo whose original is not at its place, in the lightbox
    const sources = VIEW_WITH_EVIDENCE.sources.map((source) =>
      source.id === PHOTO.id ? { ...source, file: "missing" as const } : source,
    );
    const { history } = await openApp(`${ROOM}?source=${PHOTO.id}`, PROJECT, {
      getSession: async () => ({ ...VIEW_WITH_EVIDENCE, sources }),
    });
    await click(getEnlargeButton());
    const lightbox = getOpenLightbox();

    // When: the picture cannot be loaded
    await settleAfter(() => lightbox.querySelector("img")!.dispatchEvent(new Event("error")));

    // Then: the stage says so, and “Lupe” keeps its place but rests
    const trouble = lightbox.querySelector('[role="alert"]')!;
    expect(trouble.textContent).toContain(`${PHOTO.fileName} lässt sich nicht anzeigen.`);
    expect(trouble.textContent).toContain("Feldspur findet das Original nicht.");
    expect(getMagnifierButton(lightbox)!.getAttribute("aria-disabled")).toBe("true");
    expect(findButton(lightbox, "Erneut laden")).toBeDefined();

    // When
    await click(findButton(lightbox, "Originale suchen…"));

    // Then
    expect(history.location.pathname).toBe("/project/originals");
  });

  it("looks at the originals again when a picture fails, and then leads to where a vanished folder is looked for", async () => {
    // Given: the session was read while the photo's folder was still there; it has been renamed since
    let isFolderGone = false;
    const getSessionView = () => ({
      ...VIEW_WITH_EVIDENCE,
      sources: VIEW_WITH_EVIDENCE.sources.map((source) =>
        source.id === PHOTO.id && isFolderGone ? { ...source, file: "missing" as const } : source,
      ),
    });
    const { history } = await openApp(`${ROOM}?source=${PHOTO.id}`, PROJECT, {
      getSession: async () => getSessionView(),
    });
    await click(getEnlargeButton());
    const lightbox = getOpenLightbox();
    isFolderGone = true;

    // When: the picture cannot be loaded
    await settleAfter(() => lightbox.querySelector("img")!.dispatchEvent(new Event("error")));

    // Then: the project has looked again, and the stage offers both ways on
    expect(lightbox.querySelector('[role="alert"]')!.textContent).toContain("Feldspur findet das Original nicht.");
    expect(findButton(lightbox, "Erneut laden")).toBeDefined();

    // When
    await click(findButton(lightbox, "Originale suchen…"));

    // Then
    expect(history.location.pathname).toBe("/project/originals");
  });

  it("keeps the top line and the stage calm while paging through a stack whose originals are gone", async () => {
    // Given: a stack of two photos, the first in the lightbox, whose folder has been renamed since the session was read
    let isFolderGone = false;
    const getSessionView = () => ({
      ...VIEW_WITH_PHOTO_STACK,
      sources: VIEW_WITH_PHOTO_STACK.sources.map((source) => ({
        ...source,
        previewable: true,
        file: isFolderGone && source.sourceKind === "photo" ? ("missing" as const) : source.file,
      })),
    });
    await openApp(`${ROOM}?source=f2`, PROJECT, { getSession: async () => getSessionView() });
    await click(getEnlargeButton());
    const lightbox = getOpenLightbox();
    isFolderGone = true;
    const failShownPicture = () => settleAfter(() => lightbox.querySelector("img")!.dispatchEvent(new Event("error")));
    await failShownPicture();
    expect(getMagnifierButton(lightbox)!.getAttribute("aria-disabled")).toBe("true");

    // When: › to the second photo, which is still to load
    await click(lightbox.querySelector('button[aria-label="Nächstes Bild"]'));

    // Then: “Lupe” rests from the start instead of coming and going, and the page shows no sheet of its own
    expect(lightbox.querySelector("h1")!.textContent).toMatch(/^F-003/);
    expect(getMagnifierButton(lightbox)!.getAttribute("aria-disabled")).toBe("true");
    expect(lightbox.querySelector("[data-transparent-background]")).not.toBeNull();
    expect(lightbox.querySelector('[role="alert"]')).toBeNull();

    // When: it fails as well, and ‹ leads back to the first
    await failShownPicture();
    await click(lightbox.querySelector('button[aria-label="Voriges Bild"]'));

    // Then: the first says at once that it cannot be shown, without being loaded again
    expect(lightbox.querySelector("h1")!.textContent).toMatch(/^F-002/);
    expect([...lightbox.querySelectorAll("img")].filter((image) => !image.closest("nav"))).toEqual([]);
    expect(lightbox.querySelector('[role="alert"]')!.textContent).toContain("lässt sich nicht anzeigen.");
    expect(findButton(lightbox, "Originale suchen…")).toBeDefined();
  });

  it("keeps “Lupe” in the top line while paging between pictures that can be shown", async () => {
    // Given
    const sources = VIEW_WITH_PHOTO_STACK.sources.map((source) => ({ ...source, previewable: true }));
    await openApp(`${ROOM}?source=f2`, PROJECT, { getSession: async () => ({ ...VIEW_WITH_PHOTO_STACK, sources }) });
    await click(getEnlargeButton());
    const lightbox = getOpenLightbox();
    const magnifierButton = getMagnifierButton(lightbox)!;

    // When
    await click(lightbox.querySelector('button[aria-label="Nächstes Bild"]'));

    // Then: the same button, not resting
    expect(getMagnifierButton(lightbox)).toBe(magnifierButton);
    expect(magnifierButton.hasAttribute("aria-disabled")).toBe(false);
  });

  it("offers no way to the originals for a picture that cannot be shown though its original is there", async () => {
    await openSidebarOf(PHOTO.id);
    await click(getEnlargeButton());
    const lightbox = getOpenLightbox();
    await settleAfter(() => lightbox.querySelector("img")!.dispatchEvent(new Event("error")));
    expect(lightbox.querySelector('[role="alert"]')!.textContent).not.toContain("Feldspur findet das Original nicht.");
    expect(findButton(lightbox, "Originale suchen…")).toBeUndefined();
    expect(findButton(lightbox, "Erneut laden")).toBeDefined();
  });

  it("opens a single picture in the lightbox without thumbnail pager and count", async () => {
    await openSidebarOf(PHOTO.id);
    await click(getEnlargeButton());
    const lightbox = getOpenLightbox();
    expect(lightbox.querySelector("nav")).toBeNull();
    expect(lightbox.querySelector("output")).toBeNull();
    expect(lightbox.textContent).not.toContain("Blättern");
  });

  it("opens the selected file in the lightbox with the key F, but not while a text field has the focus", async () => {
    // Given: a photo selected; its button names the key
    await openSidebarOf(PHOTO.id);
    expect(getEnlargeButton()!.getAttribute("aria-keyshortcuts")).toBe("F");

    // When: F is typed in a text field
    const field = document.createElement("input");
    document.querySelector("main")!.append(field);
    field.focus();
    await settleAfter(() =>
      field.dispatchEvent(new KeyboardEvent("keydown", { key: "f", code: "KeyF", bubbles: true, cancelable: true })),
    );
    // Then
    expect(getOpenLightbox()).toBeUndefined();
    field.remove();

    // When: F outside one
    await press({ key: "f", code: "KeyF" });
    // Then
    expect(getOpenLightbox().querySelector("h1")!.textContent).toContain(PHOTO.label);
  });

  it("opens a selected video in the lightbox with the key F", async () => {
    await openSidebarOf(VIDEO.id);
    await press({ key: "f", code: "KeyF" });
    expect(getOpenLightbox().querySelector('[role="slider"]')).not.toBeNull();
  });

  it("has no key F for a sound recording, which has no lightbox", async () => {
    await openSidebarOf("a1");
    await press({ key: "f", code: "KeyF" });
    expect(getOpenLightbox()).toBeUndefined();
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

/** Presses a key in the open lightbox, on its heading, where the focus starts. */
function pressInLightbox(key: string) {
  const keydown = new KeyboardEvent("keydown", { key, code: key, bubbles: true, cancelable: true });
  return settleAfter(() => getOpenLightbox().querySelector("h1")!.dispatchEvent(keydown));
}

/** The choice “Ton hören von” of the open lightbox. */
function getAudioSourceSelect() {
  return getOpenLightbox().querySelector<HTMLSelectElement>("select")!;
}

/** Lets the axis come to its next frame, where it brings its sounds in step with the playhead. */
function waitForFrame() {
  return settleAfter(() => undefined);
}

function getOpenLightbox() {
  return [...document.querySelectorAll("dialog")].find((dialog) => dialog.open)!;
}

/** “Lupe” in the top line of a picture in the lightbox; `null` where there is none (a video). */
function getMagnifierButton(lightbox: HTMLElement) {
  return lightbox.querySelector<HTMLButtonElement>("header button[aria-pressed]");
}

function findButton(lightbox: HTMLElement, text: string) {
  return [...lightbox.querySelectorAll("button")].find((button) => button.textContent.includes(text));
}
