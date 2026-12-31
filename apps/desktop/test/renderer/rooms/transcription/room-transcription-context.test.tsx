// @vitest-environment happy-dom
/**
 * Room “Transkription”, context items: writing one without a scan from the list, title and text in the sheet, the
 * empty text that is removed when it is left, “Text löschen…”, the sheet of a file kept as context, and dragging a
 * row of the list by its handle.
 */
import { act } from "react";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { PROJECT, SESSION_ID } from "../../../../src/renderer/gallery/fixtures/session-fixture.ts";
import {
  CONTEXT_PHOTO_ID,
  CONTEXT_TEXT_DIARY_ENTRY_ID,
  createDiaryStandIns,
  FRAMED_CONTEXT_DIARY_ENTRY_ID,
  OPEN_DIARY_ENTRY_ID,
  DIARY_TRANSCRIPTION_VIEW,
  VIEW_WITH_CONTEXT_FILE,
} from "../../../../src/renderer/gallery/transcription/transcription-diary-fixture.ts";
import { resetRoomStores, type Platform } from "../../../../src/renderer/platform/index.ts";
import type { SessionView } from "../../../../src/shared/api/index.ts";
import { click, closeApps, closeToasts, fire, leave, openApp, press, settle, type } from "../../shell/shell-app.tsx";

const ROOM = `/session/${SESSION_ID}/transcription`;
const NEW_CONTEXT_DIARY_ENTRY_ID = "e-new-context-1";

// happy-dom cannot run pdf.js: every PDF page fails to draw, and the sheet says so in the picture's place.
vi.mock("pdfjs-dist", () => ({
  GlobalWorkerOptions: {},
  getDocument: () => ({ promise: Promise.reject(new TypeError("no pdf.js in tests")) }),
}));

describe("room “Transkription”: context items", () => {
  afterEach(() => {
    closeToasts();
    closeApps();
    resetRoomStores();
    vi.restoreAllMocks();
  });

  it("writes a context item without a scan from the list and opens it at its title", async () => {
    const { createContextText, history } = await openRoom(`diaryEntry=${OPEN_DIARY_ENTRY_ID}`);
    // When “Kontext schreiben, ohne Scan” is pressed
    await click(findButton("Kontext schreiben, ohne Scan", getList()));
    // Then an empty context text is made and its sheet opens: K 3, no scan, the title ready to be typed
    expect(createContextText).toHaveBeenCalledExactlyOnceWith(SESSION_ID, { title: "", text: "" });
    expect(history.location.search).toBe(`?diaryEntry=${NEW_CONTEXT_DIARY_ENTRY_ID}`);
    expect(getSheet().textContent).toContain("K 3");
    expect(getSheet().textContent).toContain("Text ohne Scan.");
    expect(document.activeElement).toBe(getTitleField());
    expect(getContextRows().map((row) => row.textContent.slice(0, 3))).toEqual(["K 1", "K 2", "K 3"]);
  });

  it("saves title and text of a context text", async () => {
    const { patchDiaryEntry } = await openRoom(`diaryEntry=${CONTEXT_TEXT_DIARY_ENTRY_ID}`);
    expect(getTitleField().value).toBe("Zwischenstand");
    await type(getTitleField(), "Zwischenstand am Mittag");
    await leave(getTitleField());
    expect(patchDiaryEntry).toHaveBeenLastCalledWith(CONTEXT_TEXT_DIARY_ENTRY_ID, { title: "Zwischenstand am Mittag" });
    await type(getTextField(), "Es ist eng.");
    await leave(getTextField());
    expect(patchDiaryEntry).toHaveBeenLastCalledWith(CONTEXT_TEXT_DIARY_ENTRY_ID, {
      diaryEntryMode: "full",
      fullText: "Es ist eng.",
    });
    // And the list shows the new title
    expect(getList().textContent).toContain("Zwischenstand am Mittag");
  });

  it("removes a context text that is left without title and text", async () => {
    const { deleteDiaryEntry } = await openRoom(`diaryEntry=${OPEN_DIARY_ENTRY_ID}`);
    await click(findButton("Kontext schreiben, ohne Scan", getList()));
    expect(getContextRows()).toHaveLength(3);
    // When another row is opened without anything typed
    await click(getContextRows()[1]!.querySelector("a"));
    // Then the empty text is gone again
    expect(deleteDiaryEntry).toHaveBeenCalledExactlyOnceWith(NEW_CONTEXT_DIARY_ENTRY_ID);
    expect(getContextRows()).toHaveLength(2);
  });

  it("keeps a context text that got a title", async () => {
    const { deleteDiaryEntry, patchDiaryEntry } = await openRoom(`diaryEntry=${OPEN_DIARY_ENTRY_ID}`);
    await click(findButton("Kontext schreiben, ohne Scan", getList()));
    await type(getTitleField(), "Wetter");
    await click(getContextRows()[1]!.querySelector("a"));
    expect(patchDiaryEntry).toHaveBeenCalledWith(NEW_CONTEXT_DIARY_ENTRY_ID, { title: "Wetter" });
    expect(deleteDiaryEntry).not.toHaveBeenCalled();
    expect(getContextRows()).toHaveLength(3);
  });

  it("deletes a context text after asking", async () => {
    const { deleteDiaryEntry, history } = await openRoom(`diaryEntry=${CONTEXT_TEXT_DIARY_ENTRY_ID}`);
    // When “Text löschen…” is pressed, the question opens and nothing is deleted yet
    await click(findButton("Text löschen…", getSheet()));
    const dialog = document.querySelector("dialog[open]")!;
    expect(dialog.textContent).toContain("K 1 löschen?");
    expect(deleteDiaryEntry).not.toHaveBeenCalled();
    // When “Löschen” is pressed
    await click(findButton("Löschen", dialog));
    // Then the text is deleted once and the room leaves its sheet
    expect(deleteDiaryEntry).toHaveBeenCalledExactlyOnceWith(CONTEXT_TEXT_DIARY_ENTRY_ID);
    expect(history.location.search).not.toContain(CONTEXT_TEXT_DIARY_ENTRY_ID);
    expect(getContextRows()).toHaveLength(1);
  });

  it("opens a frame kept as context in the diary transcription sheet, with the entries that mention it", async () => {
    await openRoom(`diaryEntry=${FRAMED_CONTEXT_DIARY_ENTRY_ID}`);
    expect(getSheet().textContent).toContain("K 2");
    expect(getSheet().textContent).toContain("ohne Uhrzeit");
    expect(getTitleField().value).toBe("Lageplan");
    expect(getSheet().textContent).toContain("Erwähnt in");
    expect(getSheet().textContent).toContain("T-02 · 2");
    expect(findButton("Text löschen…", getSheet())).toBeUndefined();
  });

  it("goes on from a context item with Mod + Enter like from an entry", async () => {
    const { history } = await openRoom(`diaryEntry=${FRAMED_CONTEXT_DIARY_ENTRY_ID}`);
    await press({ key: "Enter", code: "Enter", ctrlKey: true });
    expect(history.location.search).toBe(`?diaryEntry=${CONTEXT_TEXT_DIARY_ENTRY_ID}`);
  });

  it("saves title and “Entstanden” of a file kept as context when the field is left", async () => {
    const { setContextDetails } = await openRoom(`source=${CONTEXT_PHOTO_ID}`, VIEW_WITH_CONTEXT_FILE);
    expect(getSheet().textContent).toContain("K 3");
    const [titleField, madeField] = [...getSheet().querySelectorAll<HTMLInputElement>("input")];
    expect(titleField!.value).toBe("Aushang am Eingang");
    await type(titleField!, "Aushang");
    await leave(titleField!);
    expect(setContextDetails).toHaveBeenLastCalledWith(`source:${CONTEXT_PHOTO_ID}`, { title: "Aushang" });
    await type(madeField!, "im Frühjahr");
    await leave(madeField!);
    expect(setContextDetails).toHaveBeenLastCalledWith(`source:${CONTEXT_PHOTO_ID}`, { made: "im Frühjahr" });
    expect(setContextDetails).toHaveBeenCalledTimes(2);
  });

  it.each`
    fieldName       | fieldIndex | details
    ${"Titel"}      | ${0}       | ${{ title: "Neu" }}
    ${"Entstanden"} | ${1}       | ${{ made: "Neu" }}
  `("Esc leaves “$fieldName” of a file kept as context and saves what was typed", async ({ fieldIndex, details }) => {
    // Given
    const { setContextDetails } = await openRoom(`source=${CONTEXT_PHOTO_ID}`, VIEW_WITH_CONTEXT_FILE);
    const field = [...getSheet().querySelectorAll<HTMLInputElement>("input")][fieldIndex]!;
    await type(field, "Neu");
    // When
    await fire(field, new KeyboardEvent("keydown", { key: "Escape", code: "Escape", bubbles: true, cancelable: true }));
    // Then
    expect(setContextDetails).toHaveBeenCalledExactlyOnceWith(`source:${CONTEXT_PHOTO_ID}`, details);
    expect(field.value).toBe("Neu");
    expect(document.activeElement?.getAttribute("aria-label")).toBe("Angaben zum Kontext");
  });
});

describe("room “Transkription”: dragging a context item by its handle", () => {
  afterEach(() => {
    closeApps();
    resetRoomStores();
    vi.restoreAllMocks();
  });

  const ROW_HEIGHT_PX = 40;

  /** Gives the context rows a layout (happy-dom has none): one below the other, each 40 px high. */
  function layOutContextRows(): void {
    getContextRows().forEach((row, rowIndex) => {
      row.getBoundingClientRect = () => new DOMRect(0, rowIndex * ROW_HEIGHT_PX, 200, ROW_HEIGHT_PX);
    });
    HTMLElement.prototype.setPointerCapture ??= () => {};
  }

  const getHandle = (row: HTMLElement) => row.querySelector<HTMLElement>("span[data-tooltip]")!;
  const firePointer = (handle: HTMLElement, type: string, clientY: number) =>
    fire(handle, new PointerEvent(type, { bubbles: true, button: 0, pointerId: 1, clientY }));

  async function openListWithContext() {
    const moveContext = vi.fn(async (..._args: unknown[]) => DIARY_TRANSCRIPTION_VIEW);
    await openApp(`${ROOM}?source=v2`, PROJECT, { getSession: async () => DIARY_TRANSCRIPTION_VIEW, moveContext });
    layOutContextRows();
    return { moveContext, firstContextKey: getContextRows()[0]!.dataset.contextKey! };
  }

  it("moves the item once to where it is dropped", async () => {
    const { moveContext, firstContextKey } = await openListWithContext();
    const handle = getHandle(getContextRows()[0]!);
    // When K 1 is taken by its handle, dragged below K 2 and let go
    await firePointer(handle, "pointerdown", 20);
    await firePointer(handle, "pointermove", 2 * ROW_HEIGHT_PX - 5);
    expect(moveContext).not.toHaveBeenCalled();
    await firePointer(handle, "pointerup", 2 * ROW_HEIGHT_PX - 5);
    // Then it is moved to the second place
    expect(moveContext).toHaveBeenCalledExactlyOnceWith(firstContextKey, 2);
  });

  it("goes by where the pointer is let go, also when no move came before", async () => {
    const { moveContext, firstContextKey } = await openListWithContext();
    const handle = getHandle(getContextRows()[0]!);
    await firePointer(handle, "pointerdown", 20);
    await firePointer(handle, "pointerup", 2 * ROW_HEIGHT_PX - 5);
    expect(moveContext).toHaveBeenCalledExactlyOnceWith(firstContextKey, 2);
  });

  it("moves nothing when the item is dropped where it was, or the drag is cancelled with Esc", async () => {
    const { moveContext } = await openListWithContext();
    const handle = getHandle(getContextRows()[0]!);
    // When K 1 is dragged within its own row and let go
    await firePointer(handle, "pointerdown", 20);
    await firePointer(handle, "pointermove", 25);
    await firePointer(handle, "pointerup", 25);
    // And dragged below K 2, but Esc is pressed before letting go
    await firePointer(handle, "pointerdown", 20);
    await firePointer(handle, "pointermove", 2 * ROW_HEIGHT_PX - 5);
    await fire(window, new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    await firePointer(handle, "pointerup", 2 * ROW_HEIGHT_PX - 5);
    await act(settle);
    // Then nothing moved
    expect(moveContext).not.toHaveBeenCalled();
  });
});

function getTextField() {
  return getSheet().querySelector<HTMLTextAreaElement>("textarea")!;
}

function getSheet() {
  return document.querySelector("main nav ~ section")!;
}

function getTitleField() {
  return getSheet().querySelector<HTMLInputElement>('input:not([role="switch"])')!;
}
function findButton(text: string, within: Element = document.body) {
  return [...within.querySelectorAll<HTMLButtonElement>("button")].find((button) =>
    button.textContent.startsWith(text),
  );
}
function getContextRows() {
  return [...getList().querySelectorAll<HTMLElement>("[data-context-key]")];
}

function getList() {
  return document.querySelector("main nav")!;
}

/** Opens the room at an address, with the stand-ins of the sheets' calls watched. */
async function openRoom(
  search: string,
  sessionView: SessionView = DIARY_TRANSCRIPTION_VIEW,
  calls: Partial<Platform> = {},
) {
  const standIns = createDiaryStandIns(sessionView);
  const watched = {
    patchDiaryEntry: vi.fn(standIns.patchDiaryEntry),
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
  return { ...app, ...watched };
}
