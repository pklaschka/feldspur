// @vitest-environment happy-dom
/**
 * Room “Transkription”, describing photos: the section “Fotos” of the list, typing and saving on the photo sheet, the
 * steps from photo to photo, the field on the sheet of an image kept as context, and finding a description.
 */
import { act } from "react";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { createFailure } from "../src/renderer/gallery/errors.tsx";
import { PROJECT, SESSION_ID } from "../src/renderer/gallery/fixtures.ts";
import {
  CONTEXT_PHOTO_ID,
  createDiaryStandIns,
  VIEW_WITH_CONTEXT_FILE,
} from "../src/renderer/gallery/transcription-diary-fixture.ts";
import {
  DESCRIBED_PHOTO_ID,
  FURTHER_IMAGE_IDS,
  PHOTO_DESCRIPTION,
  PHOTO_VIEW,
  UNDESCRIBED_PHOTO_ID,
  VIEW_WITH_FURTHER_IMAGES,
} from "../src/renderer/gallery/transcription-photo-fixture.ts";
import { resetRoomStores } from "../src/renderer/platform/index.ts";
import { searchTranscription } from "../src/renderer/rooms/transcription/list/transcriptionSearch.ts";
import type { SessionView } from "../src/shared/api.ts";
import {
  click,
  closeApps,
  closeToasts,
  getToasts,
  leave,
  openApp,
  press,
  settle,
  settleAfter,
  type,
} from "./shell-app.tsx";

const ROOM = `/session/${SESSION_ID}/transcription`;

const getList = () => document.querySelector("main nav")!;
const getSheet = () => document.querySelector("main nav ~ section")!;
const getField = () => getSheet().querySelector<HTMLTextAreaElement>("textarea")!;
const findButton = (text: string, within: Element = document.body) =>
  [...within.querySelectorAll<HTMLButtonElement>("button")].find((button) => button.textContent.startsWith(text));
const getPhotoTally = () => getList().querySelector<HTMLButtonElement>("button[aria-expanded]")!;
const getPhotoRows = () => [...getList().querySelectorAll<HTMLElement>('a[href*="source=f"]')];

/** Opens the room at an address; the project keeps what is changed. */
async function openRoom(search: string, sessionView: SessionView = PHOTO_VIEW) {
  const standIns = createDiaryStandIns(sessionView);
  const setImageDescription = vi.fn(standIns.setImageDescription);
  const app = await openApp(`${ROOM}?${search}`, PROJECT, {
    getSession: async () => sessionView,
    ...standIns,
    setImageDescription,
  });
  const goTo = (address: string) => settleAfter(() => app.history.push(address)).then(() => act(settle));
  return { ...app, setImageDescription, goTo };
}

afterEach(() => {
  closeToasts();
  closeApps();
  resetRoomStores();
  vi.restoreAllMocks();
});

describe("room “Transkription”: photos in the list", () => {
  it("counts them in one line that unfolds into a row per photo", async () => {
    await openRoom("source=v2");
    expect(getPhotoTally().textContent).toBe("14 Fotos, 2 beschrieben");
    expect(getPhotoRows()).toHaveLength(0);
    await click(getPhotoTally());
    expect(getPhotoTally().getAttribute("aria-expanded")).toBe("true");
    expect(getPhotoRows()).toHaveLength(14);
    expect(getPhotoRows().at(-1)!.textContent).toContain("ohne Uhrzeit");
    await click(getPhotoTally());
    expect(getPhotoRows()).toHaveLength(0);
  });

  it("unfolds by itself for a photo opened by its address and marks its row", async () => {
    await openRoom(`source=${DESCRIBED_PHOTO_ID}`);
    const openRows = getPhotoRows().filter((row) => row.getAttribute("aria-current") === "true");
    expect(openRows).toHaveLength(1);
    expect(openRows[0]!.textContent).toContain(PHOTO_DESCRIPTION);
  });
});

describe("room “Transkription”: photo sheet", () => {
  it("saves a description when the field is left", async () => {
    const { setImageDescription } = await openRoom(`source=${UNDESCRIBED_PHOTO_ID}`);
    expect(document.activeElement).toBe(getField());
    await type(getField(), "Zwei Kinder am Zaun ");
    expect(getSheet().textContent).toContain("Speichert…");
    await leave(getField());
    expect(setImageDescription).toHaveBeenCalledExactlyOnceWith(UNDESCRIBED_PHOTO_ID, "Zwei Kinder am Zaun");
    expect(getSheet().textContent).toContain("Gespeichert");
    // The blank at the end stays in the field while one types on
    expect(getField().value).toBe("Zwei Kinder am Zaun ");
    expect(getPhotoTally().textContent).toBe("14 Fotos, 3 beschrieben");
  });

  it("removes a description that is emptied", async () => {
    const { setImageDescription } = await openRoom(`source=${DESCRIBED_PHOTO_ID}`);
    expect(getField().value).toBe(PHOTO_DESCRIPTION);
    await type(getField(), "");
    await leave(getField());
    expect(setImageDescription).toHaveBeenCalledExactlyOnceWith(DESCRIBED_PHOTO_ID, "");
    expect(getPhotoTally().textContent).toBe("14 Fotos, 1 beschrieben");
  });

  it("saves and goes on with Mod + Enter, and back with Mod + Shift + Enter", async () => {
    const { setImageDescription, history } = await openRoom(`source=${DESCRIBED_PHOTO_ID}`);
    await type(getField(), "Der Eingang");
    await press({ key: "Enter", code: "Enter", ctrlKey: true });
    await act(settle);
    expect(setImageDescription).toHaveBeenCalledExactlyOnceWith(DESCRIBED_PHOTO_ID, "Der Eingang");
    expect(history.location.search).toBe(`?source=${UNDESCRIBED_PHOTO_ID}`);
    expect(document.activeElement).toBe(getField());
    expect(getField().value).toBe("");
    await press({ key: "Enter", code: "Enter", ctrlKey: true, shiftKey: true });
    await act(settle);
    expect(history.location.search).toBe(`?source=${DESCRIBED_PHOTO_ID}`);
    expect(getField().value).toBe("Der Eingang");
  });

  it("leafs with Page Down and Page Up", async () => {
    const { history } = await openRoom(`source=${DESCRIBED_PHOTO_ID}`);
    await press({ key: "PageDown", code: "PageDown" });
    await act(settle);
    expect(history.location.search).toBe(`?source=${UNDESCRIBED_PHOTO_ID}`);
    await press({ key: "PageUp", code: "PageUp" });
    await act(settle);
    expect(history.location.search).toBe(`?source=${DESCRIBED_PHOTO_ID}`);
  });

  it("takes over the description of the photo before into the empty field", async () => {
    const { setImageDescription, history } = await openRoom(`source=${UNDESCRIBED_PHOTO_ID}`);
    await click(findButton("Beschreibung von F-002 übernehmen", getSheet()));
    // Then the text stands in the field, ready to be changed, and the offer is gone
    expect(getField().value).toBe(PHOTO_DESCRIPTION);
    expect(document.activeElement).toBe(getField());
    expect(findButton("Beschreibung von", getSheet())).toBeUndefined();
    // And going on saves it and offers it for the next photo
    await press({ key: "Enter", code: "Enter", ctrlKey: true });
    await act(settle);
    expect(setImageDescription).toHaveBeenCalledExactlyOnceWith(UNDESCRIBED_PHOTO_ID, PHOTO_DESCRIPTION);
    expect(history.location.search).not.toBe(`?source=${UNDESCRIBED_PHOTO_ID}`);
    expect(findButton("Beschreibung von F-003 übernehmen", getSheet())).toBeDefined();
  });

  it("offers nothing to take over beside a text of one's own or after a photo without a description", async () => {
    const { goTo } = await openRoom(`source=${DESCRIBED_PHOTO_ID}`);
    await press({ key: "PageDown", code: "PageDown" });
    await act(settle);
    await type(getField(), "Zwei Kinder");
    expect(findButton("Beschreibung von", getSheet())).toBeUndefined();
    await goTo(`${ROOM}?source=f1`);
    expect(findButton("Beschreibung von", getSheet())).toBeUndefined();
  });

  it("stays while saving fails and goes on once it worked", async () => {
    const { setImageDescription, history } = await openRoom(`source=${UNDESCRIBED_PHOTO_ID}`);
    setImageDescription.mockRejectedValueOnce(createFailure("core/db.notFound", "input"));
    await type(getField(), "Zwei Kinder");
    await click(findButton("Nächstes Foto", getSheet()));
    expect(history.location.search).toBe(`?source=${UNDESCRIBED_PHOTO_ID}`);
    expect(getField().value).toBe("Zwei Kinder");
    expect(findButton("Nächstes Foto", getSheet())!.disabled).toBe(true);
    await click(findButton("Noch einmal", getSheet()));
    expect(findButton("Nächstes Foto", getSheet())!.disabled).toBe(false);
    expect(setImageDescription).toHaveBeenCalledTimes(2);
  });

  it("names a text that did not arrive as the sheet was left, and leads back to it", async () => {
    const { setImageDescription, history, goTo } = await openRoom(`source=${UNDESCRIBED_PHOTO_ID}`);
    setImageDescription.mockRejectedValueOnce(createFailure("core/db.notFound", "input"));
    await type(getField(), "Fast verloren");
    await goTo(`${ROOM}?source=v2`);
    expect(getToasts().join()).toContain("Die Bildbeschreibung zu F-003 ist nicht gespeichert.");
    await click(findButton("Zum Text"));
    await act(settle);
    expect(history.location.search).toBe(`?source=${UNDESCRIBED_PHOTO_ID}`);
    expect(getField().value).toBe("Fast verloren");
    expect(setImageDescription).toHaveBeenLastCalledWith(UNDESCRIBED_PHOTO_ID, "Fast verloren");
  });

  it("leads through the images of one photo, each with its own description", async () => {
    const { history } = await openRoom(`source=${UNDESCRIBED_PHOTO_ID}`, VIEW_WITH_FURTHER_IMAGES);
    expect(getSheet().querySelector("h3")!.textContent).toContain("Bild 1 von 3");
    await click(findButton("Nächstes Bild", getSheet()));
    await act(settle);
    expect(history.location.search).toBe(`?source=${FURTHER_IMAGE_IDS[0]}`);
    expect(getField().value).toBe("Dasselbe Gehege von rechts");
    await click(getSheet().querySelector('[aria-label="Bild 3, ohne Beschreibung"]'));
    await act(settle);
    expect(history.location.search).toBe(`?source=${FURTHER_IMAGE_IDS[1]}`);
    expect(findButton("Nächstes Foto", getSheet())).toBeDefined();
  });
});

describe("room “Transkription”: a description elsewhere", () => {
  it("can be written for an image kept as context", async () => {
    const { setImageDescription } = await openRoom(`source=${CONTEXT_PHOTO_ID}`, VIEW_WITH_CONTEXT_FILE);
    await type(getField(), "Gelber Zettel");
    await leave(getField());
    expect(setImageDescription).toHaveBeenCalledExactlyOnceWith(CONTEXT_PHOTO_ID, "Gelber Zettel");
  });

  it("is found by the search of the list, which opens the photo", () => {
    const { hits } = searchTranscription(PHOTO_VIEW, "drehkreuz schlange");
    expect(hits).toMatchObject([{ text: PHOTO_DESCRIPTION, subjectSearch: { source: DESCRIBED_PHOTO_ID } }]);
  });
});
