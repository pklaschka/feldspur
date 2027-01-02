// @vitest-environment happy-dom
/**
 * Room “Transkription”, describing photos: the section “Fotos” of the list, typing and saving on the photo subject
 * sheet, the steps from subject to subject, the field on the sheet of an image kept as context, and finding a
 * description.
 */
import { act } from "react";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { createFailure } from "../../../../src/renderer/gallery/errors.tsx";
import { PROJECT, SESSION_ID } from "../../../../src/renderer/gallery/fixtures/session-fixture.ts";
import {
  CONTEXT_PHOTO_ID,
  createDiaryStandIns,
  VIEW_WITH_CONTEXT_FILE,
} from "../../../../src/renderer/gallery/transcription/transcription-diary-fixture.ts";
import {
  DESCRIBED_PHOTO_ID,
  getViewWithChangedSources,
  PHOTO_DESCRIPTION,
  PHOTO_VIEW,
  STACKED_PHOTO_IDS,
  UNDESCRIBED_PHOTO_ID,
  VIEW_WITH_STACKED_PHOTOS,
} from "../../../../src/renderer/gallery/transcription/transcription-photo-fixture.ts";
import { resetRoomStores } from "../../../../src/renderer/platform/roomStore.ts";
import { searchTranscription } from "../../../../src/renderer/rooms/transcription/model/list/transcriptionSearch.ts";
import { transcription } from "../../../../src/renderer/rooms/transcription/store.ts";
import type { SessionView } from "../../../../src/shared/api/index.ts";
import {
  click,
  closeApps,
  closeToasts,
  fire,
  getToasts,
  leave,
  openApp,
  press,
  settle,
  settleAfter,
  type,
} from "../../shell/shell-app.tsx";

const ROOM = `/session/${SESSION_ID}/transcription`;

afterEach(() => {
  closeToasts();
  closeApps();
  resetRoomStores();
  vi.restoreAllMocks();
});

describe("room “Transkription”: photos in the list", () => {
  it("counts them in one line that unfolds into a row per photo", async () => {
    await openRoom("source=v2");
    expect(getPhotoTally().textContent).toBe("14 Motive, 2 beschrieben");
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

describe("room “Transkription”: photo subject sheet", () => {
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
    expect(getPhotoTally().textContent).toBe("14 Motive, 3 beschrieben");
  });

  it("Esc leaves the description, keeps and saves what was typed", async () => {
    // Given
    const { setImageDescription } = await openRoom(`source=${UNDESCRIBED_PHOTO_ID}`);
    await type(getField(), "Zwei Kinder am Zaun");
    // When
    await fire(
      getField(),
      new KeyboardEvent("keydown", { key: "Escape", code: "Escape", bubbles: true, cancelable: true }),
    );
    // Then
    expect(setImageDescription).toHaveBeenCalledExactlyOnceWith(UNDESCRIBED_PHOTO_ID, "Zwei Kinder am Zaun");
    expect(getField().value).toBe("Zwei Kinder am Zaun");
    expect(document.activeElement?.getAttribute("aria-label")).toBe("Beschreibung des Motivs");
  });

  it("Esc that ends the choice of an input method (IME) stays with the description", async () => {
    // Given
    const { setImageDescription } = await openRoom(`source=${UNDESCRIBED_PHOTO_ID}`);
    await type(getField(), "Zwei Kinder");
    // When
    await fire(
      getField(),
      new KeyboardEvent("keydown", {
        key: "Escape",
        code: "Escape",
        isComposing: true,
        bubbles: true,
        cancelable: true,
      }),
    );
    // Then
    expect(document.activeElement).toBe(getField());
    expect(setImageDescription).not.toHaveBeenCalled();
  });

  it("removes a description that is emptied", async () => {
    const { setImageDescription } = await openRoom(`source=${DESCRIBED_PHOTO_ID}`);
    expect(getField().value).toBe(PHOTO_DESCRIPTION);
    await type(getField(), "");
    await leave(getField());
    expect(setImageDescription).toHaveBeenCalledExactlyOnceWith(DESCRIBED_PHOTO_ID, "");
    expect(getPhotoTally().textContent).toBe("14 Motive, 1 beschrieben");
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
    // Then the text is in the field, ready to be changed, and the offer is gone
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

  it("shows the photo before in small beside what it offers, its description unfolding where it is cut", async () => {
    vi.spyOn(HTMLElement.prototype, "scrollHeight", "get").mockReturnValue(200);
    await openRoom(`source=${UNDESCRIBED_PHOTO_ID}`);
    const offers = getSheet().querySelector('section[aria-label="Vom Motiv davor, F-002"]')!;
    expect(offers.querySelector("img")).not.toBeNull();
    expect(offers.textContent).toContain(PHOTO_DESCRIPTION);
    expect(findButton("Ganz zeigen", offers)!.getAttribute("aria-expanded")).toBe("false");
    await click(findButton("Ganz zeigen", offers));
    expect(findButton("Weniger zeigen", offers)!.getAttribute("aria-expanded")).toBe("true");
  });

  it.each`
    way                                      | open                                            | label
    ${"“Groß ansehen” on the small picture"} | ${() => click(getPreviousPhotoEnlargeButton())} | ${"F-002"}
    ${"the key F"}                           | ${() => press({ key: "f", code: "KeyF" })}      | ${"F-003"}
  `("shows $label in the lightbox with $way, beside the small picture of the photo before", async ({ open, label }) => {
    await openRoom(`source=${UNDESCRIBED_PHOTO_ID}`);
    await settleAfter(() => getField().blur());
    await open();
    expect(document.querySelector("dialog[open] h1")!.textContent).toContain(label);
  });

  it("offers only stacking, and no picture, after a photo with neither original nor description", async () => {
    const bareView = getViewWithChangedSources(PHOTO_VIEW, {
      [DESCRIBED_PHOTO_ID]: { file: "missing", imageDescription: "" },
    });
    await openRoom(`source=${UNDESCRIBED_PHOTO_ID}`, bareView);
    const offers = getSheet().querySelector('section[aria-label="Vom Motiv davor, F-002"]')!;
    expect(offers.querySelector("img")).toBeNull();
    expect(offers.textContent).toContain("Noch ohne Beschreibung");
    expect([...offers.querySelectorAll("button")].map((button) => button.textContent)).toEqual(["Mit F-002 stapeln"]);
  });

  it("stays while saving fails and goes on once it worked", async () => {
    const { setImageDescription, history } = await openRoom(`source=${UNDESCRIBED_PHOTO_ID}`);
    setImageDescription.mockRejectedValueOnce(createFailure("core/db.notFound", "input"));
    await type(getField(), "Zwei Kinder");
    await click(findButton("Nächstes Motiv", getSheet()));
    expect(history.location.search).toBe(`?source=${UNDESCRIBED_PHOTO_ID}`);
    expect(getField().value).toBe("Zwei Kinder");
    expect(findButton("Nächstes Motiv", getSheet())!.disabled).toBe(true);
    await click(findButton("Noch einmal", getSheet()));
    expect(findButton("Nächstes Motiv", getSheet())!.disabled).toBe(false);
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

  it("looks through a stack by its tiles, keeping the one description, and goes on to the next photo", async () => {
    const { history } = await openRoom(`source=${UNDESCRIBED_PHOTO_ID}`, VIEW_WITH_STACKED_PHOTOS);
    await type(getField(), "Zwei Kinder");
    await click(getSheet().querySelector('[aria-label="Foto 3 von 3"]'));
    await act(settle);
    expect(history.location.search).toBe(`?source=${STACKED_PHOTO_IDS[1]}`);
    expect(getSheet().querySelector("h3")!.textContent).toContain("Foto 3 von 3");
    expect(getField().value).toBe("Zwei Kinder");
    await press({ key: "Enter", code: "Enter", ctrlKey: true });
    await act(settle);
    expect(getSheet().querySelector("h3")!.textContent).toBe("Motiv 4 von 14");
  });
});

describe("room “Transkription”: stacking photos that show the same", () => {
  it("stacks the open photo with the one before, saving what was typed first, and stays on it", async () => {
    const { setImageDescription, setMainImage, history } = await openRoom(`source=${UNDESCRIBED_PHOTO_ID}`);
    await type(getField(), "Noch einmal");
    await click(findButton("Mit F-002 stapeln", getSheet()));
    await act(settle);
    // Then the text was saved first, and is now in the description of the stack
    expect(setImageDescription).toHaveBeenCalledExactlyOnceWith(UNDESCRIBED_PHOTO_ID, "Noch einmal");
    expect(setMainImage).toHaveBeenCalledExactlyOnceWith(UNDESCRIBED_PHOTO_ID, DESCRIBED_PHOTO_ID);
    expect(history.location.search).toBe(`?source=${UNDESCRIBED_PHOTO_ID}`);
    expect(getSheet().querySelector("h3")!.textContent).toBe("Motiv 2 von 13 · Foto 2 von 2");
    expect(getField().value).toBe(`${PHOTO_DESCRIPTION}\n\nNoch einmal`);
    // And the next photo can be stacked with it as well
    await press({ key: "Enter", code: "Enter", ctrlKey: true });
    await act(settle);
    expect(findButton("Mit F-002 stapeln", getSheet())).toBeDefined();
  });

  it("goes on stacking right after the first time, with the whole stack", async () => {
    const { setMainImage, history } = await openRoom(`source=${UNDESCRIBED_PHOTO_ID}`);
    await click(findButton("Mit F-002 stapeln", getSheet()));
    await act(settle);
    await click(findButton("Mit F-001 stapeln", getSheet()));
    await act(settle);
    // Then the whole stack is stacked with the photo before it, without another photo having been opened in between
    expect(setMainImage.mock.calls[1]![0]).toBe(DESCRIBED_PHOTO_ID);
    expect(history.location.search).toBe(`?source=${UNDESCRIBED_PHOTO_ID}`);
    expect(getSheet().querySelector("h3")!.textContent).toMatch(/^Motiv 1 von 12 · Foto [23] von 3$/);
    expect(getField().value).toBe(PHOTO_DESCRIPTION);
    // And before the first subject there is nothing left to stack with
    expect(findButton("Mit F-", getSheet())).toBeUndefined();
  });

  it("takes the stack back with Mod+Z and makes it again, without a click outside the text first", async () => {
    // Given: a photo opened by someone, its text with the focus, and a history that knows one step
    const { undo, redo } = await openRoomWithStackHistory();
    expect(document.activeElement).toBe(getField());

    // When: it is stacked with the button that has the focus
    const stackButton = findButton("Mit F-002 stapeln", getSheet())!;
    await settleAfter(() => stackButton.focus());
    await click(stackButton);
    await act(settle);
    // Then: the focus is on the half with the text, not in the field
    expect(getSheet().querySelector("h3")!.textContent).toBe("Motiv 2 von 13 · Foto 2 von 2");
    expect(document.activeElement).toBe(getDescriptionGroup());

    // When: Mod+Z is pressed where the focus is
    await pressOnFocusedElement({ key: "z", code: "KeyZ", ctrlKey: true });
    // Then: the photos are separate, and the other way works just as well
    expect(undo).toHaveBeenCalledOnce();
    expect(getSheet().querySelector("h3")!.textContent).toBe("Motiv 3 von 14");
    expect(document.activeElement).toBe(getDescriptionGroup());
    await pressOnFocusedElement({ key: "Z", code: "KeyZ", ctrlKey: true, shiftKey: true });
    expect(redo).toHaveBeenCalledOnce();
    expect(getSheet().querySelector("h3")!.textContent).toBe("Motiv 2 von 13 · Foto 2 von 2");
  });

  it("leaves Mod+Z to the text once someone types into the description of the stack", async () => {
    // Given: two photos just stacked
    const { undo } = await openRoomWithStackHistory();
    await click(findButton("Mit F-002 stapeln", getSheet()));
    await act(settle);

    // When: someone goes to the text, types and presses Mod+Z there
    await settleAfter(() => getField().focus());
    await type(getField(), "Zwei Kinder am Zaun");
    await pressOnFocusedElement({ key: "z", code: "KeyZ", ctrlKey: true });

    // Then: nothing in the project is undone
    expect(undo).not.toHaveBeenCalled();
  });

  it("leaves the focus where it is when a change elsewhere gives the open photo another subject", async () => {
    // Given: two photos just stacked, the focus in the list
    await openRoomWithStackHistory();
    await click(findButton("Mit F-002 stapeln", getSheet()));
    await act(settle);
    const photoTally = getPhotoTally();
    await settleAfter(() => photoTally.focus());

    // When: the stack is undone
    await pressOnFocusedElement({ key: "z", code: "KeyZ", ctrlKey: true });

    // Then
    expect(getSheet().querySelector("h3")!.textContent).toBe("Motiv 3 von 14");
    expect(document.activeElement).toBe(photoTally);
  });

  it("does not stack while the text cannot be saved", async () => {
    const { setImageDescription, setMainImage } = await openRoom(`source=${UNDESCRIBED_PHOTO_ID}`);
    setImageDescription.mockRejectedValueOnce(createFailure("core/db.notFound", "input"));
    await type(getField(), "Noch einmal");
    await click(findButton("Mit F-002 stapeln", getSheet()));
    await act(settle);
    expect(setMainImage).not.toHaveBeenCalled();
    expect(getField().value).toBe("Noch einmal");
    expect(findButton("Mit F-002 stapeln", getSheet())!.disabled).toBe(true);
  });

  it("offers no stacking with a photo of another device", async () => {
    const otherDeviceView = getViewWithChangedSources(PHOTO_VIEW, { [DESCRIBED_PHOTO_ID]: { deviceId: "other" } });
    await openRoom(`source=${UNDESCRIBED_PHOTO_ID}`, otherDeviceView);
    expect(findButton("Mit F-002 stapeln", getSheet())).toBeUndefined();
    expect(findButton("Beschreibung von F-002 übernehmen", getSheet())).toBeDefined();
  });

  it("takes a photo out of its stack, which stays open as a subject of its own", async () => {
    const { setMainImage } = await openRoom(`source=${STACKED_PHOTO_IDS[0]}`, VIEW_WITH_STACKED_PHOTOS);
    await click(findButton("Aus dem Stapel lösen", getSheet()));
    await act(settle);
    expect(setMainImage).toHaveBeenCalledExactlyOnceWith(STACKED_PHOTO_IDS[0], null);
    expect(getSheet().querySelector("h3")!.textContent).toMatch(/^Motiv \d+ von 15$/);
  });

  it("opens a photo of a stack in the lightbox with the stack to page through and the stack's description", async () => {
    // Given: the second photo of a stack of three, whose top photo is described
    const described = getViewWithChangedSources(VIEW_WITH_STACKED_PHOTOS, {
      [UNDESCRIBED_PHOTO_ID]: { imageDescription: "Zwei Kinder am Gehege" },
    });
    await openRoom(`source=${STACKED_PHOTO_IDS[0]}`, described);

    // When
    await click(getSheet().querySelector('button[aria-label="Groß ansehen"]'));

    // Then: the same lightbox as in “Zeitachse” and “Material”
    const lightbox = document.querySelector<HTMLElement>("dialog[open]")!;
    expect(lightbox.querySelector("output")!.textContent).toBe("Bild 2 von 3");
    expect(lightbox.querySelector("h1")!.textContent).toContain("F-11");
    expect(lightbox.textContent).toContain("BeschreibungZwei Kinder am Gehege");

    // When: ‹
    await click(lightbox.querySelector('button[aria-label="Voriges Bild"]'));
    // Then
    expect(lightbox.querySelector("output")!.textContent).toBe("Bild 1 von 3");
    expect(lightbox.textContent).toContain("BeschreibungZwei Kinder am Gehege");
  });

  it("opens the photo in the lightbox with the key F, but types an f into the description", async () => {
    // Given: a photo's sheet; the button names the key
    await openRoom(`source=${DESCRIBED_PHOTO_ID}`);
    const enlargeButton = getSheet().querySelector('button[aria-label="Groß ansehen"]')!;
    expect(enlargeButton.getAttribute("aria-keyshortcuts")).toBe("F");

    // When: F in the field of the description
    getField().focus();
    await settleAfter(() =>
      getField().dispatchEvent(
        new KeyboardEvent("keydown", { key: "f", code: "KeyF", bubbles: true, cancelable: true }),
      ),
    );
    // Then
    expect(document.querySelector("dialog[open]")).toBeNull();

    // When: F outside a field
    await settleAfter(() => getField().blur());
    await press({ key: "f", code: "KeyF" });
    // Then
    expect(document.querySelector("dialog[open] h1")!.textContent).toContain("F-0");
  });

  it("opens the photo in the lightbox with the key F after Esc has left the field of the description", async () => {
    // Given: a photo's sheet, the caret in the description
    await openRoom(`source=${DESCRIBED_PHOTO_ID}`);
    getField().focus();

    // When: Esc leaves the field, then F
    await settleAfter(() =>
      getField().dispatchEvent(
        new KeyboardEvent("keydown", { key: "Escape", code: "Escape", bubbles: true, cancelable: true }),
      ),
    );
    expect(document.activeElement).not.toBe(getField());
    await press({ key: "f", code: "KeyF" });

    // Then
    expect(document.querySelector("dialog[open] h1")!.textContent).toContain("F-0");
  });

  it("keeps the lightbox open when the original turns out to be missing, and leads to where originals are looked for", async () => {
    // Given: a photo in the lightbox; its folder has been renamed since the session was read
    let isFolderGone = false;
    const { history } = await openApp(`${ROOM}?source=${DESCRIBED_PHOTO_ID}`, PROJECT, {
      ...createDiaryStandIns(PHOTO_VIEW),
      getSession: async () =>
        isFolderGone
          ? getViewWithChangedSources(PHOTO_VIEW, { [DESCRIBED_PHOTO_ID]: { file: "missing" } })
          : PHOTO_VIEW,
    });
    await click(getSheet().querySelector('button[aria-label="Groß ansehen"]'));
    const lightbox = document.querySelector<HTMLElement>("dialog[open]")!;
    isFolderGone = true;

    // When: the picture cannot be loaded, and the session has been read again
    const lightboxImage = [...lightbox.querySelectorAll("img")].find((image) => !image.closest("nav"))!;
    await settleAfter(() => lightboxImage.dispatchEvent(new Event("error")));
    await settleAfter(() => undefined);

    // Then: the sheet shows its note, the lightbox stays and says why
    expect(getSheet().textContent).toContain("Das Original fehlt.");
    expect(lightbox.isConnected && lightbox.hasAttribute("open")).toBe(true);
    expect(lightbox.querySelector('[role="alert"]')!.textContent).toContain("Feldspur findet das Original nicht.");
    expect(findButton("Erneut laden", lightbox)).toBeDefined();

    // When
    await click(findButton("Originale suchen…", lightbox));
    // Then
    expect(history.location.pathname).toBe("/project/originals");

    // When: back in the room
    await settleAfter(() => history.back());
    // Then: the photo's sheet is open, nothing is in the lightbox any more
    expect(getSheet().textContent).toContain("Das Original fehlt.");
    expect(document.querySelector("dialog[open]")).toBeNull();
  });

  it("forgets the lightbox of a photo that leaves the session, so it does not open by itself when the photo is back", async () => {
    // Given: a photo in the lightbox; it has been taken out of the session elsewhere since the session was read
    let isPhotoGone = false;
    await openApp(`${ROOM}?source=${DESCRIBED_PHOTO_ID}`, PROJECT, {
      ...createDiaryStandIns(PHOTO_VIEW),
      getSession: async () =>
        isPhotoGone
          ? { ...PHOTO_VIEW, sources: PHOTO_VIEW.sources.filter((source) => source.id !== DESCRIBED_PHOTO_ID) }
          : PHOTO_VIEW,
    });
    await click(getSheet().querySelector('button[aria-label="Groß ansehen"]'));
    const lightbox = document.querySelector<HTMLElement>("dialog[open]")!;
    expect(transcription.get().lightboxPicture).toEqual({ sourceId: DESCRIBED_PHOTO_ID, scanPageIndex: 0 });
    isPhotoGone = true;

    // When: the picture cannot be loaded, and the session has been read again
    const lightboxImage = [...lightbox.querySelectorAll("img")].find((image) => !image.closest("nav"))!;
    await settleAfter(() => lightboxImage.dispatchEvent(new Event("error")));
    await settleAfter(() => undefined);

    // Then: nothing is in the lightbox, and the room no longer remembers the picture
    expect(document.querySelector("dialog[open]")).toBeNull();
    expect(transcription.get().lightboxPicture).toBeNull();
  });

  it("puts another photo on top, which then has no buttons any more", async () => {
    const { setPhotoStackMainImage } = await openRoom(`source=${STACKED_PHOTO_IDS[0]}`, VIEW_WITH_STACKED_PHOTOS);
    await click(findButton("Nach oben legen", getSheet()));
    await act(settle);
    expect(setPhotoStackMainImage).toHaveBeenCalledExactlyOnceWith(STACKED_PHOTO_IDS[0]);
    expect(getSheet().querySelector("h3")!.textContent).toContain("Foto 1 von 3");
    expect(findButton("Nach oben legen", getSheet())).toBeUndefined();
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

  it("is pointed out on the sheet a hit of the search opens", async () => {
    await openRoom("source=v2");
    await type(getSearchField(), "drehkreuz schlange");
    await act(settle);
    await click(getList().querySelector<HTMLAnchorElement>(`a[href*="source=${DESCRIBED_PHOTO_ID}"]`)!);
    await act(settle);
    expect(getField().value).toBe(PHOTO_DESCRIPTION);
    expect(getField().hasAttribute("data-highlighted")).toBe(true);
    // And the first of the searched words in it is the selection of the field
    expect(document.activeElement).toBe(getField());
    expect(getSelectedText(getField()).toLowerCase()).toBe("schlange");
  });

  it("is pointed out after the search over everything (Ctrl+K) too, though a photo has no player", async () => {
    // Given the room with another photo open
    const { history } = await openRoom(`source=${UNDESCRIBED_PHOTO_ID}`);
    // When a hit of that search leads to the photo
    await settleAfter(() =>
      history.push(`${ROOM}?source=${DESCRIBED_PHOTO_ID}`, {
        searchMark: {
          foundIn: { kind: "imageDescription", imageSourceId: DESCRIBED_PHOTO_ID },
          searchQuery: "drehkreuz",
        },
      }),
    );
    // Then its field is highlighted and the word in it selected
    expect(getField().hasAttribute("data-highlighted")).toBe(true);
    expect(getSelectedText(getField()).toLowerCase()).toBe("drehkreuz");
  });

  it("is pointed out on the sheet of an image kept as context, unless only its title was found", async () => {
    // Given an image kept as context, with a title and a description
    const view = {
      ...VIEW_WITH_CONTEXT_FILE,
      sources: VIEW_WITH_CONTEXT_FILE.sources.map((source) =>
        source.id === CONTEXT_PHOTO_ID ? { ...source, imageDescription: "Gelber Zettel am Zaun" } : source,
      ),
      context: VIEW_WITH_CONTEXT_FILE.context.map((context) =>
        context.sourceId === CONTEXT_PHOTO_ID
          ? { ...context, title: "Aushang", text: "Gelber Zettel am Zaun" }
          : context,
      ),
    };
    expect(searchTranscription(view, "aushang").hits[0]!.foundIn.kind).toBe("context");
    await openRoom("source=v2", view);
    // When a word of its description is searched and the hit opened
    await type(getSearchField(), "zettel");
    await act(settle);
    await click(getList().querySelector<HTMLAnchorElement>(`a[href*="source=${CONTEXT_PHOTO_ID}"]`)!);
    await act(settle);
    // Then the word is selected in the field
    expect(getField().hasAttribute("data-highlighted")).toBe(true);
    expect(getSelectedText(getField())).toBe("Zettel");
    // When a word of its title is searched
    await type(getSearchField(), "aushang");
    await act(settle);
    await click(getList().querySelector<HTMLAnchorElement>(`a[href*="source=${CONTEXT_PHOTO_ID}"]`)!);
    await act(settle);
    // Then the title is tinted, with the word selected
    const titleField = document.activeElement as HTMLInputElement;
    expect(titleField.value).toBe("Aushang");
    expect(titleField.hasAttribute("data-highlighted")).toBe(true);
    expect(getSelectedText(titleField)).toBe("Aushang");
  });

  it("is not pointed out on a sheet opened from the list", async () => {
    await openRoom(`source=${DESCRIBED_PHOTO_ID}`);
    expect(getField().hasAttribute("data-highlighted")).toBe(false);
  });
});

function getSelectedText(field: HTMLTextAreaElement | HTMLInputElement) {
  return field.value.slice(field.selectionStart!, field.selectionEnd!);
}

function getField() {
  return getSheet().querySelector<HTMLTextAreaElement>("textarea")!;
}

function getSearchField() {
  return getList().querySelector<HTMLInputElement>('input[type="search"]')!;
}

function getSheet() {
  return document.querySelector("main nav ~ section")!;
}

function findButton(text: string, within: Element = document.body) {
  return [...within.querySelectorAll<HTMLButtonElement>("button")].find((button) =>
    button.textContent.startsWith(text),
  );
}
function getPreviousPhotoEnlargeButton() {
  return getSheet().querySelector('section[aria-label="Vom Motiv davor, F-002"] button[aria-haspopup="dialog"]');
}
function getPhotoTally() {
  return getList().querySelector<HTMLButtonElement>("button[aria-expanded]")!;
}

function getList() {
  return document.querySelector("main nav")!;
}

function getPhotoRows() {
  return [...getList().querySelectorAll<HTMLElement>('a[href*="source=f"]')];
}

/** Opens the room at an address; the project keeps what is changed. */
/**
 * Opens the room for a photo without a description, with a history that can take stacking it back and make it again, as
 * the main process does.
 */
async function openRoomWithStackHistory() {
  const standIns = createDiaryStandIns(PHOTO_VIEW);
  const stepLabel = "Fotos gestapelt: F-002, F-003";
  let stackedView: SessionView = PHOTO_VIEW;
  let serial = 0;
  let isStacked = false;
  const createHistoryStep = (sessionView: SessionView) => ({
    project: PROJECT,
    sessionView,
    label: stepLabel,
    historyTarget: null,
  });
  const undo = vi.fn(async () => {
    isStacked = false;
    return createHistoryStep(PHOTO_VIEW);
  });
  const redo = vi.fn(async () => {
    isStacked = true;
    return createHistoryStep(stackedView);
  });
  await openApp(`${ROOM}?source=${UNDESCRIBED_PHOTO_ID}`, PROJECT, {
    getSession: async () => PHOTO_VIEW,
    ...standIns,
    setMainImage: async (...args) => {
      stackedView = await standIns.setMainImage(...args);
      isStacked = true;
      serial += 1;
      return stackedView;
    },
    getHistoryState: async () => ({
      undo: isStacked ? stepLabel : null,
      redo: serial > 0 && !isStacked ? stepLabel : null,
      serial,
    }),
    undo,
    redo,
  });
  return { undo, redo };
}

/** Presses a key where the keyboard focus is, so that a text field keeps what belongs to it. */
async function pressOnFocusedElement(init: KeyboardEventInit): Promise<void> {
  await fire(document.activeElement!, new KeyboardEvent("keydown", { bubbles: true, cancelable: true, ...init }));
  await act(settle);
}

function getDescriptionGroup() {
  return getSheet().querySelector('[role="group"][aria-label="Beschreibung des Motivs"]');
}

async function openRoom(search: string, sessionView: SessionView = PHOTO_VIEW) {
  const standIns = createDiaryStandIns(sessionView);
  const watched = {
    setImageDescription: vi.fn(standIns.setImageDescription),
    setMainImage: vi.fn(standIns.setMainImage),
    setPhotoStackMainImage: vi.fn(standIns.setPhotoStackMainImage),
  };
  const app = await openApp(`${ROOM}?${search}`, PROJECT, {
    getSession: async () => sessionView,
    ...standIns,
    ...watched,
  });
  const goTo = (address: string) => settleAfter(() => app.history.push(address)).then(() => act(settle));
  return { ...app, ...watched, goTo };
}
