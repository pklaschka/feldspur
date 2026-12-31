// @vitest-environment happy-dom
/**
 * The color of the window behind the page (`apps/desktop/src/renderer/shell/WindowBackgroundColor.tsx`): it follows
 * the page's ground, the stage of a file in the lightbox, and the color scheme.
 */
import { act } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vite-plus/test";
import { PROJECT, SESSION_ID, SESSION_VIEW } from "../../../src/renderer/gallery/fixtures/session-fixture.ts";
import { resetRoomStores } from "../../../src/renderer/platform/index.ts";
import { material } from "../../../src/renderer/rooms/material/store.ts";
import { closeApps, openApp, settle } from "./shell-app.tsx";

const LIGHT_PAGE = "#e8ebe3";
const LIGHT_STAGE = "#27241f";
const DARK_PAGE = "#1a1815";
const DARK_STAGE = "#0a0907";

let colorSchemeQuery: MediaQueryList;

beforeEach(() => {
  setTokens(LIGHT_PAGE, LIGHT_STAGE);
  colorSchemeQuery = Object.assign(new EventTarget(), { matches: false }) as MediaQueryList;
  vi.spyOn(window, "matchMedia").mockReturnValue(colorSchemeQuery);
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(function (this: HTMLCanvasElement) {
    // The canvases in the page (the seek bar of a recording) stay unpainted, as in the other tests.
    return (this.isConnected ? null : createOnePixelContext()) as never;
  });
});
afterEach(() => {
  closeApps();
  resetRoomStores();
  document.documentElement.removeAttribute("style");
  vi.restoreAllMocks();
});

it("is the page's ground, the stage's while a file is in the lightbox, and the page's again after closing", async () => {
  // Given
  const sentHexColors = await openMaterial();
  expect(sentHexColors).toEqual([LIGHT_PAGE]);
  // When
  await openFileLightbox("f14");
  // Then
  expect(sentHexColors).toEqual([LIGHT_PAGE, LIGHT_STAGE]);
  // When
  await closeLightbox();
  // Then
  expect(sentHexColors).toEqual([LIGHT_PAGE, LIGHT_STAGE, LIGHT_PAGE]);
});

it("is the stage's for a video as well", async () => {
  const sentHexColors = await openMaterial();
  await openFileLightbox("v2");
  expect(sentHexColors.at(-1)).toBe(LIGHT_STAGE);
});

it("changes with the color scheme, on the page and on the stage", async () => {
  // Given
  const sentHexColors = await openMaterial();
  // When
  await changeColorScheme(DARK_PAGE, DARK_STAGE);
  // Then
  expect(sentHexColors.at(-1)).toBe(DARK_PAGE);
  // When: a file is in the lightbox, and the window turns light meanwhile
  await openFileLightbox("f14");
  expect(sentHexColors.at(-1)).toBe(DARK_STAGE);
  await changeColorScheme(LIGHT_PAGE, LIGHT_STAGE);
  // Then
  expect(sentHexColors.at(-1)).toBe(LIGHT_STAGE);
});

it("is the page's when the app was closed with a file in the lightbox and is opened again", async () => {
  await openMaterial();
  await openFileLightbox("v2");
  await act(async () => closeApps());
  resetRoomStores();
  expect(await openMaterial()).toEqual([LIGHT_PAGE]);
});

/** Opens the room “Material”; the returned list goes on collecting the colors the main process is sent. */
async function openMaterial() {
  const sentHexColors: string[] = [];
  await openApp(`/session/${SESSION_ID}/material`, PROJECT, {
    getSession: async () => SESSION_VIEW,
    setWindowBackgroundColor: async (hexColor) => void sentHexColors.push(hexColor),
  });
  return sentHexColors;
}

function openFileLightbox(sourceId: "f14" | "v2") {
  const kind = sourceId === "v2" ? "videoLightboxDialog" : "pictureLightboxDialog";
  return act(async () => {
    material.send({ type: "openFileDialog", dialog: { kind, sourceIds: [sourceId] } });
    await settle();
  });
}

function closeLightbox() {
  return act(async () => {
    document.querySelector<HTMLDialogElement>("dialog[open]")!.close();
    await settle();
  });
}

function changeColorScheme(pageGround: string, stageGround: string) {
  setTokens(pageGround, stageGround);
  return act(async () => void colorSchemeQuery.dispatchEvent(new Event("change")));
}

/** The two grounds as `styles/tokens.css` declares them; the tests load no style sheet. */
function setTokens(pageGround: string, stageGround: string) {
  document.documentElement.style.setProperty("--background", pageGround);
  document.documentElement.style.setProperty("--picture-ground", stageGround);
}

/** A canvas of one pixel, which has the color it was last filled with; happy-dom cannot paint. */
function createOnePixelContext() {
  const context = {
    fillStyle: "#000000",
    fillRect: () => {},
    getImageData: () => ({
      data: [1, 3, 5].map((start) => Number.parseInt(context.fillStyle.slice(start, start + 2), 16)),
    }),
  };
  return context;
}
