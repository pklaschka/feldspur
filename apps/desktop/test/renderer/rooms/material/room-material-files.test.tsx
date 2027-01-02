// @vitest-environment happy-dom
/**
 * The menu of a file in the room “Material” (`apps/desktop/src/renderer/rooms/material/fileRows/FileMenu.tsx`): which entries
 * a kind of file gets, the dialogs that ask for a device, a page or a recording, and the entries that act at once.
 */
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import {
  PROJECT,
  SESSION_ID,
  SESSION_VIEW,
  VIEW_WITH_PHOTO_STACK,
} from "../../../../src/renderer/gallery/fixtures/session-fixture.ts";
import { createFailure } from "../../../../src/renderer/gallery/errors.tsx";
import { setLocale } from "../../../../src/renderer/i18n/index.ts";
import { resetRoomStores } from "../../../../src/renderer/platform/index.ts";
import { material } from "../../../../src/renderer/rooms/material/store.ts";
import type { SourceView } from "../../../../src/shared/api/index.ts";
import { click, closeApps, getShowInFolderName, openApp, settle, type } from "../../shell/shell-app.tsx";
import { standInForPlayersAndWebAudio } from "../../../stand-in-players.ts";
import { getContextChoice } from "../../../../src/renderer/model/fileTasks.ts";
import { getPages, getPredecessors } from "../../../../src/renderer/rooms/material/model/fileTasks.ts";

const sessionView = SESSION_VIEW;
const ROOM = `/session/${SESSION_ID}/material`;

beforeEach(() => setLocale("de"));
afterEach(() => {
  closeApps();
  resetRoomStores();
});

describe("what a file can hang on", () => {
  it("offers as pages the diary pages that are not themselves a further image", () => {
    const pages = getPages(getSource("f14"), sessionView).map((page) => page.id);
    expect(pages).toContain("t1");
    expect(pages).not.toContain("t1b");
    expect(pages).not.toContain("f1");
    expect(pages).not.toContain("f14");
    expect(pages).not.toContain("v1");
  });

  it("offers as predecessors the recordings nothing continues yet, those of the same device first", () => {
    // V-04 is already continued by V-05, so nothing else can continue it.
    const before = getPredecessors(getSource("v2"), sessionView).map((recording) => recording.id);
    expect(before).not.toContain("v4");
    expect(before).not.toContain("v2");
    expect(before.slice(0, 2).sort()).toEqual(["v1", "v5"]);
  });

  it("keeps recordings and further images of a page out of the context", () => {
    expect(getContextChoice(getSource("v1"), sessionView)).toBe("recording");
    expect(getContextChoice(getSource("t1b"), sessionView)).toBe("none");
    expect(getContextChoice(getSource("t2"), sessionView)).toBe("back");
    expect(getContextChoice(getSource("f14"), sessionView)).toBe("offer");
  });
});

describe("the menu of a file", () => {
  it("offers a photo what images can do", async () => {
    await openRoom();
    await click(getFileRow("f14").querySelector('button[aria-haspopup="menu"]'));
    expect(getMenuEntryTexts("f14")).toEqual([
      "Groß ansehen",
      "Uhrzeit eintragen…",
      "Details…",
      getShowInFolderName(),
      "Anderes Gerät…",
      "Auf ein anderes Foto stapeln…",
      "Als weiteres Bild zu einer Seite…",
      "Als Tagebuchseite führen",
      "Als Kontext führen",
      "In anderen Einsatz legen…",
      "Aus dem Einsatz nehmen",
    ]);
  });

  it("opens a photo of a stack in the lightbox, and the others of the stack with ‹ ›, → and ←", async () => {
    // Given: F-003 is below F-002
    await openRoom({ getSession: async () => VIEW_WITH_PHOTO_STACK });
    await act(async () => {
      material.send({ type: "openFileDialog", dialog: { kind: "pictureLightboxDialog", sourceIds: ["f3"] } });
      await settle();
    });
    const lightbox = [...document.querySelectorAll("dialog")].find((dialog) => dialog.open)!;
    const getHeading = () => lightbox.querySelector("h1")!.textContent;
    const pressKey = (key: string) =>
      act(async () => {
        lightbox.querySelector("h1")!.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true }));
        await settle();
      });

    // Then: it opens on the photo itself, the last one of its stack
    expect(getHeading()).toMatch(/^F-003/);
    expect(lightbox.querySelector("output")!.textContent).toBe("Bild 2 von 2");
    expect(lightbox.querySelector('button[aria-label="Nächstes Bild"]')!.getAttribute("aria-disabled")).toBe("true");

    // When / Then
    await click(lightbox.querySelector('button[aria-label="Voriges Bild"]'));
    expect(getHeading()).toMatch(/^F-002/);
    await pressKey("ArrowRight");
    expect(getHeading()).toMatch(/^F-003/);
    await pressKey("ArrowRight");
    expect(getHeading()).toMatch(/^F-003/);
    await pressKey("ArrowLeft");
    expect(getHeading()).toMatch(/^F-002/);
  });

  it("shows the description of a stack below each of its photos in the lightbox", async () => {
    // Given: the stack's description is kept at the photo on top, F-002; F-003 below it has none of its own
    const sources = VIEW_WITH_PHOTO_STACK.sources.map((source) =>
      source.id === "f2" ? { ...source, imageDescription: "Der Zaun am Gehege" } : source,
    );
    await openRoom({ getSession: async () => ({ ...VIEW_WITH_PHOTO_STACK, sources }) });

    // When: the photo below is in the lightbox
    await act(async () => {
      material.send({ type: "openFileDialog", dialog: { kind: "pictureLightboxDialog", sourceIds: ["f3"] } });
      await settle();
    });
    const lightbox = [...document.querySelectorAll("dialog")].find((dialog) => dialog.open)!;

    // Then
    expect(lightbox.querySelector("h1")!.textContent).toMatch(/^F-003/);
    expect(lightbox.querySelector("footer")!.textContent).toContain("BeschreibungDer Zaun am Gehege");

    // When / Then: the photo on top says the same
    await click(lightbox.querySelector('button[aria-label="Voriges Bild"]'));
    expect(lightbox.querySelector("h1")!.textContent).toMatch(/^F-002/);
    expect(lightbox.querySelector("footer")!.textContent).toContain("BeschreibungDer Zaun am Gehege");
  });

  it.each`
    file         | sourceId | failedElement | originalState   | trouble                               | buttons
    ${"a photo"} | ${"f14"} | ${"img"}      | ${"missing"}    | ${"lässt sich nicht anzeigen."}       | ${["Originale suchen…", "Erneut laden"]}
    ${"a photo"} | ${"f14"} | ${"img"}      | ${"unreadable"} | ${"lässt sich nicht anzeigen."}       | ${["Erneut laden"]}
    ${"a video"} | ${"v2"}  | ${"video"}    | ${"missing"}    | ${"V-02 lässt sich nicht abspielen."} | ${["Originale suchen…", "Erneut laden"]}
    ${"a video"} | ${"v2"}  | ${"video"}    | ${"unreadable"} | ${"V-02 lässt sich nicht abspielen."} | ${["Erneut laden"]}
  `(
    "opens $file whose original is $originalState with “Groß ansehen”, and says there what is wrong",
    async ({
      sourceId,
      failedElement,
      originalState,
      trouble,
      buttons,
    }: {
      sourceId: string;
      failedElement: "img" | "video";
      originalState: SourceView["file"];
      trouble: string;
      buttons: string[];
    }) => {
      // Given
      const sources = sessionView.sources.map((source) =>
        source.id === sourceId ? { ...source, file: originalState } : source,
      );
      await openRoom({ getSession: async () => ({ ...sessionView, sources }) });

      // When: in the lightbox, and the browser cannot load the file
      await choose(sourceId, "Groß ansehen");
      const lightbox = getOpenDialog();
      await act(async () => void lightbox.querySelector(failedElement)!.dispatchEvent(new Event("error")));

      // Then
      const alert = lightbox.querySelector('[role="alert"]')!;
      expect(alert.textContent).toContain(trouble);
      expect([...alert.querySelectorAll("button")].map((button) => button.textContent)).toEqual(buttons);
    },
  );

  it("opens a video in the lightbox with its own playback: play, skip, the seek bar, and tempo and sound resting", async () => {
    // Given: a video in the lightbox from its menu; the file reports a length of 100 s
    standInForPlayersAndWebAudio();
    vi.spyOn(HTMLMediaElement.prototype, "duration", "get").mockReturnValue(100);
    await openRoom();
    await choose("v2", "Groß ansehen");
    const lightbox = getOpenDialog();
    const video = lightbox.querySelector("video")!;
    const findButton = (text: string) =>
      [...lightbox.querySelectorAll("button")].find((button) => button.textContent.includes(text))!;
    const pressKey = (key: string) =>
      act(async () => {
        const keydown = new KeyboardEvent("keydown", { key, code: key, bubbles: true, cancelable: true });
        lightbox.querySelector("h1")!.dispatchEvent(keydown);
        await settle();
      });
    expect(lightbox.querySelector("h1")!.textContent).toContain("V-02");
    expect(video.muted).toBe(false);

    // Then: until the file is loaded, the buttons rest
    expect(findButton("Abspielen").disabled).toBe(true);

    // When: loaded, and “Abspielen”
    await act(async () => void video.dispatchEvent(new Event("loadedmetadata")));
    await click(findButton("Abspielen"));
    // Then
    expect(video.paused).toBe(false);
    expect(findButton("Anhalten")).toBeDefined();
    expect(lightbox.textContent).toContain("Stelle 0:00 von 1:40");

    // When: F4 pauses, F9 and “+ 5 s” go on, F8 goes back
    await pressKey("F4");
    expect(video.paused).toBe(true);
    await pressKey("F9");
    await click(findButton("+ 5 s"));
    expect(video.currentTime).toBe(10);
    await pressKey("F8");
    expect(video.currentTime).toBe(5);
    await pressKey("F8");
    await pressKey("F8");
    expect(video.currentTime).toBe(0);

    // When: the seek bar is pressed in its middle
    const seekBar = lightbox.querySelector<HTMLElement>('[role="slider"]')!;
    vi.spyOn(seekBar, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, 1000, 40));
    await act(async () => void seekBar.dispatchEvent(new MouseEvent("pointerdown", { clientX: 500, bubbles: true })));
    // Then
    expect(video.currentTime).toBe(50);

    // Then: tempo and sound are shown there, disabled
    expect(findButton("Tempo 1,0×").getAttribute("aria-disabled")).toBe("true");
    expect(findButton("dieser Aufnahme").getAttribute("aria-disabled")).toBe("true");
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("takes the length the project noted for a video whose file reports none", async () => {
    // Given: a file without a length of its own, as a stream has
    vi.spyOn(HTMLMediaElement.prototype, "duration", "get").mockReturnValue(Number.POSITIVE_INFINITY);
    await openRoom();
    await choose("v2", "Groß ansehen");
    const lightbox = getOpenDialog();

    // When
    await act(async () => void lightbox.querySelector("video")!.dispatchEvent(new Event("loadedmetadata")));
    // Then
    expect(lightbox.textContent).toMatch(/Stelle 0:00 von \d+:\d\d/);

    // When: “+ 5 s”
    await click([...lightbox.querySelectorAll("button")].find((button) => button.textContent.includes("+ 5 s")));
    // Then: it goes on instead of back to the start
    expect(lightbox.querySelector("video")!.currentTime).toBe(5);
    vi.restoreAllMocks();
  });

  it("says that a video in the lightbox cannot be played, with “Erneut laden”", async () => {
    // Given
    await openRoom();
    await choose("v2", "Groß ansehen");
    const lightbox = getOpenDialog();

    // When
    await act(async () => void lightbox.querySelector("video")!.dispatchEvent(new Event("error")));
    // Then
    expect(lightbox.querySelector('[role="alert"]')!.textContent).toContain("V-02 lässt sich nicht abspielen.");
    expect(lightbox.querySelector('[role="slider"]')).toBeNull();

    // When
    await click([...lightbox.querySelectorAll("button")].find((button) => button.textContent === "Erneut laden"));
    // Then: the picture is there again
    expect(lightbox.querySelector("video")).not.toBeNull();
  });

  it("offers a sound recording no “Groß ansehen”", async () => {
    await openRoom();
    await click(getFileRow("a1").querySelector('button[aria-haspopup="menu"]'));
    expect(getMenuEntryTexts("a1")).not.toContain("Groß ansehen");
  });

  it("offers a recording that continues another to stop doing so, no context, and its missing original", async () => {
    await openRoom();
    await click(getFileRow("v5").querySelector('button[aria-haspopup="menu"]'));
    expect(getMenuEntryTexts("v5")).toEqual([
      "Groß ansehen",
      "Uhrzeit eintragen…",
      "Details…",
      getShowInFolderName(),
      "Anderes Gerät…",
      "Nicht mehr Fortsetzung von V-04",
      "Originaldatei wählen…",
      "In anderen Einsatz legen…",
      "Aus dem Einsatz nehmen",
    ]);
  });

  it("offers a further image of a page only to leave its page or the session", async () => {
    await openRoom();
    await click(getFileRow("t1b").querySelector('button[aria-haspopup="menu"]'));
    expect(getMenuEntryTexts("t1b")).toEqual([
      "Details…",
      getShowInFolderName(),
      "Von Seite T-01 lösen",
      "Aus dem Einsatz nehmen",
    ]);
  });
});

describe("diary entries of a file that act at once", () => {
  it("takes the file out of the session", async () => {
    const removeSource = vi.fn(async (_id: string) => ({
      ...sessionView,
      sources: sessionView.sources.filter((source) => source.id !== "f14"),
    }));
    await openRoom({ removeSource });
    await choose("f14", "Aus dem Einsatz nehmen");
    await act(settle);
    expect(removeSource).toHaveBeenCalledWith("f14");
    expect(document.querySelector("main #file-f14")).toBeNull();
  });

  it("keeps a photo as context and brings a context page back", async () => {
    const setContext = vi.fn(async (_key: string, _on: boolean) => sessionView);
    await openRoom({ setContext });
    await choose("f14", "Als Kontext führen");
    expect(setContext).toHaveBeenLastCalledWith("source:f14", true);
    await choose("t2", "Zurück in die Chronologie");
    expect(setContext).toHaveBeenLastCalledWith("source:t2", false);
  });

  it("switches an image between photo and diary page, and detaches a recording and a further image", async () => {
    const setSourceKind = vi.fn(async (_id: string, _kind: "diary" | "photo") => sessionView);
    const setFollows = vi.fn(async (_id: string, _prev: string | null) => sessionView);
    const setMainImage = vi.fn(async (_id: string, _main: string | null) => sessionView);
    await openRoom({ setSourceKind, setFollows, setMainImage });
    await choose("f14", "Als Tagebuchseite führen");
    expect(setSourceKind).toHaveBeenCalledWith("f14", "diary");
    await choose("v5", "Nicht mehr Fortsetzung");
    expect(setFollows).toHaveBeenCalledWith("v5", null);
    await choose("t1b", "Von Seite");
    expect(setMainImage).toHaveBeenCalledWith("t1b", null);
  });
});

describe("the dialogs of a file", () => {
  it("puts the file under another device", async () => {
    // Given: V-02 on the tripod's camera
    const moveSources = vi.fn(async (_ids: string[], _to: string | { newLabel: string }) => sessionView);
    await openRoom({ moveSources });
    await choose("v2", "Anderes Gerät");
    // The file's own device is not offered; a new one is.
    expect(getChoiceLabels()).toEqual(["Rekorder", "Handy Testperson A", "Fotos Gehege", "Tagebuch", "Neues Gerät"]);
    // When: sent without a choice, then with the recorder
    await submit();
    expect(moveSources).not.toHaveBeenCalled();
    expect(getOpenDialog().querySelector('[role="alert"]')?.textContent).toContain("Wähl das Zielgerät");
    await click(getRadioButtons()[0]);
    await submit();
    await act(settle);
    // Then
    expect(moveSources).toHaveBeenCalledWith(["v2"], "recorder");
    expect(document.querySelector("dialog[open]")).toBeNull();
  });

  it("creates a new device for the file once it has a name", async () => {
    const moveSources = vi.fn(async (_ids: string[], _to: string | { newLabel: string }) => sessionView);
    await openRoom({ moveSources });
    await choose("v2", "Anderes Gerät");
    await click(getRadioButtons().at(-1));
    // When: sent without a name
    await submit();
    // Then: the field asks for one
    expect(moveSources).not.toHaveBeenCalled();
    expect(getOpenDialog().textContent).toContain("Gib dem neuen Gerät einen Namen.");
    // When: named
    await type(getOpenDialog().querySelector<HTMLInputElement>('input:not([type="radio"])')!, " GoPro ");
    await submit();
    await act(settle);
    // Then
    expect(moveSources).toHaveBeenCalledWith(["v2"], { newLabel: "GoPro" });
  });

  it("joins an image to the chosen page", async () => {
    const setMainImage = vi.fn(async (_id: string, _main: string | null) => sessionView);
    await openRoom({ setMainImage });
    await choose("f14", "Als weiteres Bild");
    const page = getRadioButtons().find((radio) => radio.closest("label")?.textContent.startsWith("T-01"))!;
    await click(page);
    await submit();
    await act(settle);
    expect(setMainImage).toHaveBeenCalledWith("f14", "t1");
  });

  it("stacks a photo onto the chosen one, and takes it out again", async () => {
    const setMainImage = vi.fn(async (_id: string, _main: string | null) => VIEW_WITH_PHOTO_STACK);
    await openRoom({ setMainImage });
    await choose("f14", "Auf ein anderes Foto stapeln");
    expect(getChoiceLabels().every((label) => label.startsWith("F-"))).toBe(true);
    await click(getRadioButtons()[0]);
    await submit();
    await act(settle);
    expect(setMainImage).toHaveBeenCalledWith("f14", "f1");
  });

  it("says that a stacked photo lies in a stack, and offers to take it out", async () => {
    const setMainImage = vi.fn(async (_id: string, _main: string | null) => sessionView);
    await openRoom({
      getSession: async () => ({
        ...VIEW_WITH_PHOTO_STACK,
        // Without the many other photos, so the device's list is not folded.
        sources: VIEW_WITH_PHOTO_STACK.sources.filter(
          ({ id, sourceKind }) => sourceKind !== "photo" || ["f2", "f3"].includes(id),
        ),
      }),
      setMainImage,
    });
    expect(getFileRow("f3").textContent).toContain("im Stapel von F-002");
    await choose("f3", "Aus dem Stapel von F-002 lösen");
    expect(setMainImage).toHaveBeenCalledWith("f3", null);
  });

  it("says in the dialog why an image with framed diary entries cannot join a page", async () => {
    // Given: the main process rejects the image
    const failure = createFailure("main/page-images.framedImageAsFurtherImage", "state", { label: "F-014", count: 2 });
    await openRoom({ setMainImage: () => Promise.reject(failure) });
    await choose("f14", "Als weiteres Bild");
    await click(getRadioButtons()[0]);
    // When
    await submit();
    await act(settle);
    // Then: the dialog stays open and names the reason
    expect(getOpenDialog().textContent).toContain("Auf F-014 sind 2 Tagebucheinträge umrahmt.");
  });

  it("lets a recording continue the chosen one, and starts afresh the next time it opens", async () => {
    const setFollows = vi.fn(async (_id: string, _prev: string | null) => sessionView);
    await openRoom({ setFollows });
    await choose("v2", "Setzt eine Aufnahme fort");
    await click(getRadioButtons()[0]);
    await submit();
    await act(settle);
    expect(setFollows).toHaveBeenCalledWith("v2", getPredecessors(getSource("v2"), sessionView)[0]!.id);
    // When: opened again
    await choose("v2", "Setzt eine Aufnahme fort");
    // Then: nothing is chosen
    expect(getRadioButtons().some((radio) => radio.checked)).toBe(false);
  });
});

function getSource(id: string) {
  return sessionView.sources.find((candidate) => candidate.id === id)!;
}

function getMenuEntryTexts(id: string) {
  return [...getFileRow(id).querySelectorAll('[role="menuitem"]')].map((entry) => entry.textContent);
}

function getFileRow(id: string) {
  return document.querySelector(`main #file-${id}`)!;
}

function getRadioButtons() {
  return [...getOpenDialog().querySelectorAll<HTMLInputElement>('input[type="radio"]')];
}

function getOpenDialog() {
  return document.querySelector("dialog[open]")!;
}

function getChoiceLabels() {
  return [...getOpenDialog().querySelectorAll("fieldset label")].map((label) => label.textContent);
}
function submit() {
  return click(getOpenDialog().querySelector('button[type="submit"]'));
}
/** Opens the menu of a file and chooses the entry with this text. */
async function choose(id: string, text: string) {
  await click(getFileRow(id).querySelector('button[aria-haspopup="menu"]'));
  await click(
    [...getFileRow(id).querySelectorAll('[role="menuitem"]')].find((entry) => entry.textContent.startsWith(text)),
  );
}
function openRoom(calls: Parameters<typeof openApp>[2] = {}) {
  return openApp(ROOM, PROJECT, { getSession: async () => sessionView, ...calls });
}
