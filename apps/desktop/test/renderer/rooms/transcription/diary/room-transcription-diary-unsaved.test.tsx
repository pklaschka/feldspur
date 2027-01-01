// @vitest-environment happy-dom
/**
 * Room “Transkription”, texts on their way to the project: what happens when a save fails as the diary transcription
 * sheet is left, when a change is taken back, when two references are changed quickly, and with context texts nobody
 * opened.
 */
import { act } from "react";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { createFailure } from "../../../../../src/renderer/gallery/errors.tsx";
import { PROJECT, SESSION_ID } from "../../../../../src/renderer/gallery/fixtures/session-fixture.ts";
import {
  CONTEXT_PHOTO_ID,
  createDiaryStandIns,
  DIARY_TRANSCRIPTION_VIEW,
  FRAMED_CONTEXT_DIARY_ENTRY_ID,
  OPEN_DIARY_ENTRY_ID,
  VIEW_WITH_CONTEXT_FILE,
  WAITING_DIARY_ENTRY_ID,
} from "../../../../../src/renderer/gallery/transcription/transcription-diary-fixture.ts";
import { resetRoomStores, type Platform } from "../../../../../src/renderer/platform/index.ts";
import type { SessionView } from "../../../../../src/shared/api/index.ts";
import { click, closeApps, getToasts, leave, openApp, settle, settleAfter, type } from "../../../shell/shell-app.tsx";

const ROOM = `/session/${SESSION_ID}/transcription`;

// happy-dom cannot run pdf.js: every PDF page fails to draw, and the sheet says so in the picture's place.
vi.mock("pdfjs-dist", () => ({
  GlobalWorkerOptions: {},
  getDocument: () => ({ promise: Promise.reject(new TypeError("no pdf.js in tests")) }),
}));

const FAILURE = createFailure("core/db.notFound", "input");

afterEach(() => {
  closeApps();
  resetRoomStores();
  vi.restoreAllMocks();
});

describe("a diary entry's text that could not be saved as its sheet was left", () => {
  it("is named in a message that leads back to it, and saved once the sheet opens again", async () => {
    const { patchDiaryEntry, history, goTo } = await openRoom(`diaryEntry=${OPEN_DIARY_ENTRY_ID}`);
    patchDiaryEntry.mockRejectedValueOnce(FAILURE);
    await type(getTextField(), "Fast verloren");
    await goTo(`${ROOM}?diaryEntry=${WAITING_DIARY_ENTRY_ID}`);
    expect(getToasts().join()).toContain("Der Text von T-02 · 2 ist nicht gespeichert.");
    // When “Zum Text” is pressed
    await click(findButton("Zum Text"));
    await act(settle);
    // Then the text is there and on its way once more
    expect(history.location.search).toBe(`?diaryEntry=${OPEN_DIARY_ENTRY_ID}`);
    expect(getTextField().value).toBe("Fast verloren");
    expect(patchDiaryEntry).toHaveBeenCalledTimes(2);
    expect(patchDiaryEntry.mock.lastCall![1]).toMatchObject({ fullText: "Fast verloren" });
    // And afterwards the sheet opens with what the project holds
    await goTo(`${ROOM}?diaryEntry=${WAITING_DIARY_ENTRY_ID}`);
    await goTo(`${ROOM}?diaryEntry=${OPEN_DIARY_ENTRY_ID}`);
    expect(getTextField().value).toBe("Fast verloren");
    expect(patchDiaryEntry).toHaveBeenCalledTimes(2);
  });

  it("is saved before the window closes, also within the pause in typing", async () => {
    // Given
    let saveTyped = async () => true;
    const { patchDiaryEntry } = await openRoom(`diaryEntry=${OPEN_DIARY_ENTRY_ID}`, DIARY_TRANSCRIPTION_VIEW, {
      onWindowClosing: (save) => {
        saveTyped = save;
        return () => {};
      },
    });
    await type(getTextField(), "Kurz vor dem Schließen");
    expect(patchDiaryEntry).not.toHaveBeenCalled();
    // When
    let isEverythingSaved = false;
    await act(async () => void (isEverythingSaved = await saveTyped()));
    // Then
    expect(isEverythingSaved).toBe(true);
    expect(patchDiaryEntry).toHaveBeenCalledTimes(1);
    expect(Object.values(patchDiaryEntry.mock.calls[0]![1])).toContain("Kurz vor dem Schließen");
  });

  it("holds the closing window up while a text that failed on the way out is only here", async () => {
    // Given an entry left with a text that was refused
    let saveTyped = async () => true;
    const { patchDiaryEntry, goTo } = await openRoom(`diaryEntry=${OPEN_DIARY_ENTRY_ID}`, DIARY_TRANSCRIPTION_VIEW, {
      onWindowClosing: (save) => {
        saveTyped = save;
        return () => {};
      },
    });
    const closeWindow = async () => {
      let isEverythingSaved = false;
      await act(async () => void (isEverythingSaved = await saveTyped()));
      return isEverythingSaved;
    };
    patchDiaryEntry.mockRejectedValueOnce(FAILURE);
    await type(getTextField(), "Fast verloren");
    await goTo(`${ROOM}?diaryEntry=${WAITING_DIARY_ENTRY_ID}`);
    // When, Then
    expect(await closeWindow()).toBe(false);
    // When the entry is opened again and its text arrives; Then
    await goTo(`${ROOM}?diaryEntry=${OPEN_DIARY_ENTRY_ID}`);
    expect(await closeWindow()).toBe(true);
  });

  it("says nothing when the save on the way out arrives", async () => {
    const { patchDiaryEntry, goTo } = await openRoom(`diaryEntry=${OPEN_DIARY_ENTRY_ID}`);
    await type(getTextField(), "Kommt an");
    await goTo(`${ROOM}?diaryEntry=${WAITING_DIARY_ENTRY_ID}`);
    expect(patchDiaryEntry).toHaveBeenCalledOnce();
    expect(getToasts()).toEqual([]);
  });
});

describe("the entry mode of a diary entry", () => {
  it("waits again after a change to an entry mode without text", async () => {
    const { patchDiaryEntry } = await openRoom(`diaryEntry=${WAITING_DIARY_ENTRY_ID}`);
    const getIsTranscribed = async () =>
      ((await patchDiaryEntry.mock.results.at(-1)!.value) as SessionView).diaryEntries.find(
        (diaryEntry) => diaryEntry.id === WAITING_DIARY_ENTRY_ID,
      )!.isTranscribed;
    await click(getDiaryEntryModeButton("Nur Scan"));
    expect(await getIsTranscribed()).toBe(true);
    await click(getDiaryEntryModeButton("Kurzform"));
    expect(await getIsTranscribed()).toBe(false);
  });

  it("can be chosen again after the choice was taken back", async () => {
    const { patchDiaryEntry } = await openRoom(`diaryEntry=${WAITING_DIARY_ENTRY_ID}`, DIARY_TRANSCRIPTION_VIEW, {
      getHistoryState: async () => ({ undo: "Tagebucheintrag geändert", redo: null, serial: 1 }),
      undo: async () => ({
        label: "Tagebucheintrag geändert",
        project: PROJECT,
        sessionView: DIARY_TRANSCRIPTION_VIEW,
        historyTarget: null,
      }),
    });
    await click(getDiaryEntryModeButton("Nur Scan"));
    expect(patchDiaryEntry).toHaveBeenCalledTimes(1);
    await click(document.querySelector('button[aria-label^="Rückgängig"]') ?? findButton("Rückgängig"));
    await act(settle);
    expect(isChosen(getDiaryEntryModeButton("Nur Scan"))).toBe(false);
    await click(getDiaryEntryModeButton("Nur Scan"));
    expect(patchDiaryEntry).toHaveBeenCalledTimes(2);
  });
});

describe("references of a diary entry", () => {
  it("are both gone when two are removed before the first change has arrived", async () => {
    const withTwoRefs: SessionView = {
      ...DIARY_TRANSCRIPTION_VIEW,
      diaryEntries: DIARY_TRANSCRIPTION_VIEW.diaryEntries.map((diaryEntry) =>
        diaryEntry.id === OPEN_DIARY_ENTRY_ID
          ? { ...diaryEntry, refs: [`entry:${FRAMED_CONTEXT_DIARY_ENTRY_ID}`, "entry:e-context-text"] }
          : diaryEntry,
      ),
    };
    const { setDiaryEntryRefs } = await openRoom(`diaryEntry=${OPEN_DIARY_ENTRY_ID}`, withTwoRefs);
    const removeButtons = [...getSheet().querySelectorAll<HTMLElement>('button[aria-label^="Verweis auf"]')];
    expect(removeButtons).toHaveLength(2);
    await act(async () => {
      for (const removeButton of removeButtons) removeButton.click();
      await settle();
      await settle();
    });
    expect(setDiaryEntryRefs.mock.lastCall).toEqual([OPEN_DIARY_ENTRY_ID, []]);
  });
});

describe("context texts", () => {
  /** Writes a new context text from the entry's menu “Verweis auf Kontext”, without opening it. */
  async function writeNewContext() {
    await click(findButton("Verweis auf Kontext", getSheet()));
    await click(findMenuItem("Neuen Kontext schreiben"));
  }

  it("that nobody opened are removed when the room is left", async () => {
    const { deleteDiaryEntry, goTo } = await openRoom(`diaryEntry=${OPEN_DIARY_ENTRY_ID}`);
    await writeNewContext();
    await goTo(`${ROOM}?diaryEntry=${WAITING_DIARY_ENTRY_ID}`);
    expect(deleteDiaryEntry).not.toHaveBeenCalled();
    await goTo(`/session/${SESSION_ID}/preview`);
    expect(deleteDiaryEntry).toHaveBeenCalledExactlyOnceWith("e-new-context-1");
  });

  it("stay on the way to the time axis and back", async () => {
    const { deleteDiaryEntry, goTo } = await openRoom(`diaryEntry=${OPEN_DIARY_ENTRY_ID}`);
    await writeNewContext();
    await goTo(`/session/${SESSION_ID}/timeline/diary?diaryEntry=${OPEN_DIARY_ENTRY_ID}&returnTo=transcription`);
    expect(deleteDiaryEntry).not.toHaveBeenCalled();
  });

  it("stay once they have a title", async () => {
    const { deleteDiaryEntry, goTo } = await openRoom(`diaryEntry=${OPEN_DIARY_ENTRY_ID}`);
    await writeNewContext();
    await goTo(`${ROOM}?diaryEntry=e-new-context-1`);
    await type(getSheet().querySelector<HTMLInputElement>('input:not([role="switch"])')!, "Wetter");
    await goTo(`/session/${SESSION_ID}/preview`);
    expect(deleteDiaryEntry).not.toHaveBeenCalled();
  });
});

describe("the title of a file kept as context", () => {
  const getTitleField = () => getSheet().querySelector("input")!;

  it("is saved when its sheet is left without leaving the field", async () => {
    const { setContextDetails, goTo } = await openRoom(`source=${CONTEXT_PHOTO_ID}`, VIEW_WITH_CONTEXT_FILE);
    await type(getTitleField(), "Aushang");
    await goTo(`${ROOM}?diaryEntry=${OPEN_DIARY_ENTRY_ID}`);
    expect(setContextDetails).toHaveBeenCalledExactlyOnceWith(`source:${CONTEXT_PHOTO_ID}`, { title: "Aushang" });
    expect(getToasts()).toEqual([]);
  });

  it("is reported when that save fails", async () => {
    const { setContextDetails, goTo } = await openRoom(`source=${CONTEXT_PHOTO_ID}`, VIEW_WITH_CONTEXT_FILE);
    setContextDetails.mockRejectedValueOnce(FAILURE);
    await type(getTitleField(), "Aushang");
    await goTo(`${ROOM}?diaryEntry=${OPEN_DIARY_ENTRY_ID}`);
    expect(getToasts()).toHaveLength(1);
  });

  it("can be saved once more after an error", async () => {
    const { setContextDetails } = await openRoom(`source=${CONTEXT_PHOTO_ID}`, VIEW_WITH_CONTEXT_FILE);
    setContextDetails.mockRejectedValueOnce(FAILURE);
    await type(getTitleField(), "Aushang");
    await leave(getTitleField());
    expect(getTitleField().value).toBe("Aushang");
    await leave(getTitleField());
    expect(setContextDetails).toHaveBeenCalledTimes(2);
  });
});

function getTextField() {
  return getSheet().querySelector<HTMLTextAreaElement>("textarea")!;
}

function getSheet() {
  return document.querySelector("main nav ~ section")!;
}

function findButton(text: string, within: Element = document.body) {
  return [...within.querySelectorAll<HTMLButtonElement>("button")].find((button) =>
    button.textContent.startsWith(text),
  );
}
function getDiaryEntryModeButton(text: string) {
  return [...getSheet().querySelectorAll<HTMLElement>('[role="radio"], input[type="radio"]')].find(
    (choice) => (choice.closest("label") ?? choice).textContent === text,
  )!;
}
function isChosen(choice: HTMLElement) {
  return choice instanceof HTMLInputElement ? choice.checked : choice.getAttribute("aria-checked") === "true";
}
function findMenuItem(text: string) {
  return [...document.querySelectorAll<HTMLElement>('[role="menuitem"]')].find((menuItem) =>
    menuItem.textContent.startsWith(text),
  );
}

/** Opens the room at an address; the project keeps what is changed. */
async function openRoom(
  search: string,
  sessionView: SessionView = DIARY_TRANSCRIPTION_VIEW,
  calls: Partial<Platform> = {},
) {
  const standIns = createDiaryStandIns(sessionView);
  const watched = {
    patchDiaryEntry: vi.fn(standIns.patchDiaryEntry),
    setDiaryEntryRefs: vi.fn(standIns.setDiaryEntryRefs),
    createContextText: vi.fn(standIns.createContextText),
    deleteDiaryEntry: vi.fn(standIns.deleteDiaryEntry),
    setContextDetails: vi.fn(standIns.setContextDetails),
  };
  const app = await openApp(`${ROOM}?${search}`, PROJECT, {
    getSession: async () => sessionView,
    ...standIns,
    ...watched,
    ...calls,
  });
  const goTo = (address: string) => settleAfter(() => app.history.push(address)).then(() => act(settle));
  return { ...app, ...watched, goTo };
}
