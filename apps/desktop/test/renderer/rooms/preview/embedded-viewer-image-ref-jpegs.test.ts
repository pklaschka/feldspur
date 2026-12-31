// @vitest-environment happy-dom
/**
 * The pictures of the page inside the frame (`rooms/preview/embeddedViewer/page/imageRefJPEGs.ts`): which ones it asks
 * the room for and when, and where a picture that comes is shown. What is in sight, the test says.
 */
import { toMilliseconds } from "@feldspur/core/time";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import type { EmbeddedViewerToRoomMessage } from "../../../../src/renderer/rooms/preview/embeddedViewer/messages.ts";
import { requestImageRefJPEGsInSight } from "../../../../src/renderer/rooms/preview/embeddedViewer/page/imageRefJPEGs.ts";

let reportSight: (sightEntries: { target: Element; isIntersecting: boolean }[]) => void;

/** Takes the place of the browser's observer: the test reports what is in sight (`moveIntoSight`, `moveOutOfSight`). */
class StandInIntersectionObserver {
  #observed = new Set<Element>();
  constructor(callback: (sightEntries: { target: Element; isIntersecting: boolean }[]) => void) {
    reportSight = (sightEntries) => callback(sightEntries.filter(({ target }) => this.#observed.has(target)));
  }
  observe = (target: Element) => this.#observed.add(target);
  unobserve = (target: Element) => this.#observed.delete(target);
  disconnect = () => this.#observed.clear();
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("IntersectionObserver", StandInIntersectionObserver);
  vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:picture");
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  document.body.innerHTML = "";
});

describe("page of the embedded viewer: the pictures", () => {
  it("asks for a picture in sight once, and says when it was scrolled past before it came", () => {
    const { messages } = startPage();
    moveOutOfSight(1);
    moveIntoSight(0);
    moveIntoSight(0);
    expect(messages).toEqual([needed(0)]);
    // When: it leaves the sight, then comes back
    moveOutOfSight(0);
    moveIntoSight(0);
    expect(messages.slice(1)).toEqual([{ type: "imageRefJPEGNoLongerNeeded", imageRefIndex: 0 }, needed(0)]);
  });

  it("asks no more for a picture that is there", () => {
    const { messages, showImageRefJPEG } = startPage();
    moveIntoSight(0);
    showImageRefJPEG(0, new ArrayBuffer(1));
    expect(getImage(0)!.src).toBe("blob:picture");
    moveOutOfSight(0);
    moveIntoSight(0);
    vi.advanceTimersByTime(toMilliseconds({ minutes: 10 }));
    expect(messages).toEqual([needed(0)]);
  });

  it("asks again for a picture that does not come, twice at most", () => {
    const { messages } = startPage();
    moveIntoSight(0);
    vi.advanceTimersByTime(toMilliseconds({ minutes: 10 }));
    expect(messages).toEqual([needed(0), needed(0, true), needed(0, true)]);
  });

  it("shows a picture that comes late also in the dialog opened meanwhile, although its line was scrolled away", () => {
    const { messages, showImageRefJPEG } = startPage();
    moveIntoSight(1);
    enlargeImage(1);
    moveOutOfSight(1);
    expect(messages).toEqual([needed(1)]);
    showImageRefJPEG(1, new ArrayBuffer(1));
    expect([...document.querySelectorAll<HTMLImageElement>("[data-img='1']")].map(({ src }) => src)).toEqual([
      "blob:picture",
      "blob:picture",
    ]);
  });

  it("says at the line and in the dialog when a picture cannot be shown", () => {
    const { showImageRefJPEG } = startPage();
    moveIntoSight(1);
    enlargeImage(1);
    showImageRefJPEG(1, null);
    expect(document.querySelectorAll(".no-image")).toHaveLength(2);
    expect(document.querySelectorAll("[data-img='1']")).toHaveLength(0);
    // And: whoever has the dialog read out is told, after being told before that the picture is still loading
    expect(document.getElementById("lightbox-status")!.textContent).toBe(
      "[Bild lässt sich hier nicht zeigen, siehe Originaldatei]",
    );
  });

  it.each`
    enlargedImageRefIndex | circumstance
    ${null}               | ${"no picture is enlarged"}
    ${1}                  | ${"another picture is enlarged"}
  `("announces nothing in the dialog for a picture that fails while $circumstance", ({ enlargedImageRefIndex }) => {
    const { showImageRefJPEG } = startPage();
    moveIntoSight(0);
    if (enlargedImageRefIndex !== null) enlargeImage(enlargedImageRefIndex as number);
    showImageRefJPEG(0, null);
    expect(document.querySelectorAll(".no-image")).toHaveLength(1);
    expect(document.getElementById("lightbox-status")!.textContent).toBe("");
  });

  it("asks for nothing any more once the page goes away", () => {
    const { messages, releaseImageRefJPEGs } = startPage();
    moveIntoSight(0);
    releaseImageRefJPEGs();
    vi.advanceTimersByTime(toMilliseconds({ minutes: 10 }));
    expect(messages).toEqual([needed(0)]);
  });
});

function moveIntoSight(imageRefIndex: number) {
  return reportImageSight(imageRefIndex, true);
}

function reportImageSight(imageRefIndex: number, isIntersecting: boolean) {
  return reportSight([{ target: getImage(imageRefIndex)!, isIntersecting }]);
}

function getImage(imageRefIndex: number) {
  return document.querySelector<HTMLImageElement>(`#transcript img[data-img="${imageRefIndex}"]`);
}

function moveOutOfSight(imageRefIndex: number) {
  return reportImageSight(imageRefIndex, false);
}

/** A page with two pictures and the dialog that enlarges one, and what it told the room. */
function startPage() {
  document.body.innerHTML = `<div id="transcript">${[0, 1]
    .map((index) => `<button class="image"><img data-img="${index}"></button>`)
    .join(
      "",
    )}</div><dialog id="lightbox"><div id="lightbox-image"></div><p id="lightbox-status" role="status"></p></dialog>`;
  const messages: EmbeddedViewerToRoomMessage[] = [];
  return { messages, ...requestImageRefJPEGsInSight(document, (message) => messages.push(message)) };
}

/** Opens the dialog with a copy of the picture, as the viewer's script does on a click. */
function enlargeImage(imageRefIndex: number): void {
  document.getElementById("lightbox-image")!.replaceChildren(getImage(imageRefIndex)!.cloneNode());
  document.querySelector("dialog")!.setAttribute("open", "");
}

function needed(imageRefIndex: number, isOverdue = false) {
  return { type: "imageRefJPEGNeeded", imageRefIndex, isOverdue };
}
