// @vitest-environment happy-dom
/**
 * Room “Transkription”, the diary transcription sheet of a diary entry: what is typed saves itself, the entry mode of
 * the text, the steps to the next and the previous entry by button and by key, the tally after “Fertig”, the references
 * to context items, the whole scan page, and the way to the timeline's diary task and back.
 */
import { act } from "react";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { PROJECT, SESSION_ID } from "../../../../../src/renderer/gallery/fixtures/session-fixture.ts";
import {
  createDiaryStandIns,
  FRAMED_CONTEXT_DIARY_ENTRY_ID,
  getViewWithChangedDiaryEntries,
  OPEN_DIARY_ENTRY_FULL_TEXT,
  OPEN_DIARY_ENTRY_ID,
  TRANSCRIBED_DIARY_VIEW,
  DIARY_TRANSCRIPTION_VIEW,
  WAITING_DIARY_ENTRY_ID,
} from "../../../../../src/renderer/gallery/transcription/transcription-diary-fixture.ts";
import { resetRoomStores, type Platform } from "../../../../../src/renderer/platform/index.ts";
import { TYPING_PAUSE_DURATION_MS } from "../../../../../src/renderer/rooms/transcription/diary/diaryEntryText/useDiaryEntryDraft.ts";
import { transcription } from "../../../../../src/renderer/rooms/transcription/store.ts";
import type { SessionView } from "../../../../../src/shared/api/index.ts";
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
} from "../../../shell/shell-app.tsx";

const ROOM = `/session/${SESSION_ID}/transcription`;

// happy-dom cannot run pdf.js: every PDF page fails to draw, and the sheet says so in the picture's place.
vi.mock("pdfjs-dist", () => ({
  GlobalWorkerOptions: {},
  getDocument: () => ({ promise: Promise.reject(new TypeError("no pdf.js in tests")) }),
}));

describe("room “Transkription”: typing up a diary entry", () => {
  afterEach(() => {
    closeToasts();
    closeApps();
    resetRoomStores();
    vi.restoreAllMocks();
  });

  it("shows the entry with its place, its entry mode and its text", async () => {
    await openSheet();
    expect(getSheet().textContent).toContain("T-02");
    expect(getSheet().textContent).toContain("Eintrag 2 von 3");
    expect(getSheet().textContent).toContain("10:56");
    expect(getSheet().textContent).toContain("Notierzeit, bezieht sich auf 10:41 – 10:56");
    expect(getTextField()!.value).toBe(OPEN_DIARY_ENTRY_FULL_TEXT);
    expect(getSheet().textContent).toContain("Der ganze Text steht im Einsatztranskript, dazu der Scan-Ausschnitt.");
    expect(getSheet().textContent).toContain("Danach:");
  });

  it("saves what is typed after a pause, together with the entry mode", async () => {
    const { patchDiaryEntry } = await openSheet();
    await type(getTextField()!, "Neuer Text");
    expect(patchDiaryEntry).not.toHaveBeenCalled();
    await waitForTypingPause();
    expect(patchDiaryEntry).toHaveBeenCalledExactlyOnceWith(OPEN_DIARY_ENTRY_ID, {
      diaryEntryMode: "full",
      fullText: "Neuer Text",
    });
    expect(getSheet().textContent).toContain("Gespeichert");
    expect(getTextField()!.value).toBe("Neuer Text");
  });

  it("lights “Gespeichert” up again with the next save", async () => {
    // Given: a first save, whose light has gone out
    await openSheet();
    await type(getTextField()!, "Neuer Text");
    await leave(getTextField()!);
    const getSavedMark = () =>
      [...getSheet().querySelectorAll("span")].find((mark) => mark.textContent === "Gespeichert")!;
    expect(getSavedMark().className).toMatch(/settle/);
    getSavedMark().className = "";

    // When: more is typed and saved
    await type(getTextField()!, "Neuer Text, weiter");
    expect(getSheet().textContent).not.toContain("Gespeichert");
    await leave(getTextField()!);

    // Then
    expect(getSavedMark().className).toMatch(/settle/);
  });

  it("saves at once when the field is left", async () => {
    const { patchDiaryEntry } = await openSheet();
    await type(getTextField()!, "Neuer Text");
    await leave(getTextField()!);
    expect(patchDiaryEntry).toHaveBeenCalledExactlyOnceWith(OPEN_DIARY_ENTRY_ID, {
      diaryEntryMode: "full",
      fullText: "Neuer Text",
    });
  });

  it("keeps both texts when the entry mode is switched, and saves the entry mode at once", async () => {
    const { patchDiaryEntry } = await openSheet();
    // When “Kurzform” is chosen and a short text typed
    await click(findDiaryEntryModeButton("Kurzform"));
    expect(patchDiaryEntry).toHaveBeenLastCalledWith(
      OPEN_DIARY_ENTRY_ID,
      expect.objectContaining({ diaryEntryMode: "short" }),
    );
    expect(getTextField()!.value).toBe("");
    expect(getSheet().textContent).toContain("Die Kurzform steht im Einsatztranskript, der Scan dazu.");
    await type(getTextField()!, "Kurz gesagt");
    await leave(getTextField()!);
    // Then switching back shows the full text again, and the short one is still there
    await click(findDiaryEntryModeButton("Volltext"));
    expect(getTextField()!.value).toBe(OPEN_DIARY_ENTRY_FULL_TEXT);
    await click(findDiaryEntryModeButton("Kurzform"));
    expect(getTextField()!.value).toBe("Kurz gesagt");
    // And “Nur Scan” has no field
    await click(findDiaryEntryModeButton("Nur Scan"));
    expect(getTextField()).toBeNull();
    expect(getSheet().textContent).toContain("Kein Text. Der Scan steht für sich.");
  });

  it.each`
    chosenEntryMode | shownText
    ${"Kurzform"}   | ${"Kurz: Standplan"}
    ${"Nur Scan"}   | ${null}
  `(
    "shows a search hit in the full text while “$chosenEntryMode” is chosen, and selects the word once the entry mode is chosen",
    async ({ chosenEntryMode, shownText }) => {
      // Given: the search finds a word of the full text, but the entry is shown in another form
      const { history, patchDiaryEntry } = await openSheet(
        OPEN_DIARY_ENTRY_ID,
        getViewWithChangedDiaryEntries(DIARY_TRANSCRIPTION_VIEW, {
          [OPEN_DIARY_ENTRY_ID]: {
            diaryEntryMode: chosenEntryMode === "Kurzform" ? "short" : "scan",
            shortText: "Kurz: Standplan",
            isTranscribed: true,
          },
        }),
      );

      // When: the hit is opened, and with the next key its marks end
      await settleAfter(() => history.push(history.location.href, createDiarySearchHitState("feuerwehr brunnen")));
      await press({ key: "Shift" });

      // Then: the word is shown in a note, and nothing is changed by itself
      const getMarks = () => [...getSheet().querySelectorAll("mark")].map((mark) => mark.textContent);
      expect(getSheet().textContent).toContain("Der Treffer steht im Volltext:");
      expect(getMarks()).toEqual(["Brunnen"]);
      expect(getTextField()?.value ?? null).toBe(shownText);
      expect(patchDiaryEntry).not.toHaveBeenCalled();

      // When
      await click(findButton("Volltext wählen"));

      // Then
      expect(document.activeElement).toBe(getTextField());
      expect(getSelectedText()).toBe("Brunnen");
      expect(getMarks()).toEqual([]);
      expect(patchDiaryEntry).toHaveBeenCalledExactlyOnceWith(OPEN_DIARY_ENTRY_ID, { diaryEntryMode: "full" });
    },
  );

  it("selects the whole phrase of a search, and points to the entry mode where it stands together", async () => {
    // Given: the words are apart in “Volltext”, which is chosen, and side by side in “Kurzform”
    const { history } = await openSheet(
      OPEN_DIARY_ENTRY_ID,
      getViewWithChangedDiaryEntries(DIARY_TRANSCRIPTION_VIEW, {
        [OPEN_DIARY_ENTRY_ID]: {
          diaryEntryMode: "full",
          shortText: "Skizze: Farben der Tür",
          fullText: "Die Farben sind blass, auch an der Tür.",
          isTranscribed: true,
        },
      }),
    );

    // When
    await settleAfter(() => history.push(history.location.href, createDiarySearchHitState("tür farben der")));

    // Then: the field selects the words that are together there, the note shows the better place
    expect(getSelectedText()).toBe("der Tür");
    expect(getSheet().textContent).toContain("Der Treffer steht in der Kurzform:Skizze: Farben der Tür");

    // When
    await click(findButton("Kurzform wählen"));

    // Then
    expect(getSelectedText()).toBe("Farben der Tür");
  });

  it.each(["short", "full"] as const)(
    "Esc leaves the text of the entry mode “%s”, saves what was typed and stays on the sheet",
    async (diaryEntryMode) => {
      // Given
      const { patchDiaryEntry, history } = await openSheet(
        OPEN_DIARY_ENTRY_ID,
        getViewWithChangedDiaryEntries(DIARY_TRANSCRIPTION_VIEW, {
          [OPEN_DIARY_ENTRY_ID]: { diaryEntryMode, isTranscribed: true },
        }),
      );
      const address = history.location.href;
      await type(getTextField()!, "Neuer Text");

      // When
      await pressEscapeIn(getTextField()!);

      // Then
      expect(getTextField()!.value).toBe("Neuer Text");
      expect(patchDiaryEntry).toHaveBeenCalledOnce();
      expect(document.activeElement).toBe(getSheet().querySelector('[role="group"][aria-label="Text und Verweise"]'));
      expect(history.location.href).toBe(address);
    },
  );

  it("Esc that ends a composed character (Japanese, Chinese) stays in the text", async () => {
    await openSheet();
    await pressEscapeIn(getTextField()!, { isComposing: true });
    expect(document.activeElement).toBe(getTextField());
  });

  it("Esc belongs to what lies open on top and leaves the text field only with the next press", async () => {
    // Given: something is open on top while the text has the focus
    await openSheet();
    const dialog = document.createElement("dialog");
    dialog.setAttribute("open", "");
    document.body.append(dialog);

    // When, then
    await pressEscapeIn(getTextField()!);
    expect(document.activeElement).toBe(getTextField());

    // When, then
    dialog.remove();
    await pressEscapeIn(getTextField()!);
    expect(document.activeElement).not.toBe(getTextField());
  });

  it("selects one search hit after the other in an entry that is open", async () => {
    const { history } = await openSheet();
    for (const searchQuery of ["standplan", "brunnen", "brunnen"]) {
      // When
      await press({ key: "Enter" });
      await settleAfter(() => history.push(history.location.href, createDiarySearchHitState(searchQuery)));
      // Then
      expect(getSelectedText().toLowerCase()).toBe(searchQuery);
      getTextField()!.setSelectionRange(0, 0);
    }
  });

  it("opens an entry nobody touched with “Volltext” and leaves it open when it is passed", async () => {
    const { patchDiaryEntry, setDiaryEntryTranscribed, history } = await openSheet(WAITING_DIARY_ENTRY_ID);
    expect(getTextField()!.value).toBe("");
    expect(getSheet().textContent).toContain("Der ganze Text steht im Einsatztranskript, dazu der Scan-Ausschnitt.");
    // When one goes back without typing or choosing
    await click(findButton("Voriger Eintrag"));
    // Then nothing is saved and the entry does not count as typed up
    expect(history.location.search).toBe(`?diaryEntry=${OPEN_DIARY_ENTRY_ID}`);
    expect(patchDiaryEntry).not.toHaveBeenCalled();
    expect(setDiaryEntryTranscribed).not.toHaveBeenCalled();
  });

  it("shows every entry of the scan as a tile, and saves before a tile opens another entry", async () => {
    // Given T-02 · 2 open, with a changed text
    const { patchDiaryEntry } = await openSheet();
    expect(getTiles().map((tile) => tile.textContent)).toEqual(["1", "2", "3"]);
    expect(getTiles()[1]!.getAttribute("aria-current")).toBe("true");
    expect(getTiles()[1]!.getAttribute("aria-label")).toBe("Eintrag 2, Volltext");
    await type(getTextField()!, "Neuer Text");
    // When → moves the focus to the next tile, and the first one is clicked
    act(() => {
      getTiles()[1]!.focus();
      getTiles()[1]!.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }));
    });
    expect(document.activeElement).toBe(getTiles()[2]);
    await click(getTiles()[0]!);
    // Then the text is stored and the first entry is open
    expect(patchDiaryEntry).toHaveBeenCalledWith(OPEN_DIARY_ENTRY_ID, {
      diaryEntryMode: "full",
      fullText: "Neuer Text",
    });
    expect(getSheet().textContent).toContain("Eintrag 1 von 3");
    expect(getTiles()[0]!.getAttribute("aria-current")).toBe("true");
  });

  it("shows more than 50 entries as narrow tiles in rows of 50, each row with its first number", async () => {
    // Given a scan with 123 entries
    const openDiaryEntry = DIARY_TRANSCRIPTION_VIEW.diaryEntries.find(({ id }) => id === OPEN_DIARY_ENTRY_ID)!;
    const extraDiaryEntries = Array.from({ length: 120 }, (_, index) => ({ ...openDiaryEntry, id: `extra-${index}` }));
    // When the entry is opened
    await openSheet(OPEN_DIARY_ENTRY_ID, {
      ...DIARY_TRANSCRIPTION_VIEW,
      diaryEntries: [...DIARY_TRANSCRIPTION_VIEW.diaryEntries, ...extraDiaryEntries],
    });
    // Then no tile carries a number, but each says it, and the rows say where they begin
    expect(getTiles()).toHaveLength(123);
    expect(getTiles().every((tile) => tile.textContent === "")).toBe(true);
    expect(getTiles()[122]!.getAttribute("aria-label")).toBe("Eintrag 123, Volltext");
    const rowStarts = getSheet().querySelectorAll('nav[aria-label="Einträge dieses Scans"] li > span[aria-hidden]');
    expect([...rowStarts].map((rowStart) => rowStart.textContent)).toEqual(["1", "51", "101"]);
  });

  it("counts “Nur Scan” as typed up once it is chosen on purpose", async () => {
    const { patchDiaryEntry } = await openSheet(WAITING_DIARY_ENTRY_ID);
    await click(findDiaryEntryModeButton("Nur Scan"));
    expect(patchDiaryEntry).toHaveBeenCalledExactlyOnceWith(WAITING_DIARY_ENTRY_ID, { diaryEntryMode: "scan" });
    expect(await patchDiaryEntry.mock.results[0]!.value).toMatchObject({
      diaryEntries: expect.arrayContaining([
        expect.objectContaining({ id: WAITING_DIARY_ENTRY_ID, isTranscribed: true }),
      ]),
    });
  });

  it.each`
    how         | goOn
    ${"button"} | ${() => click(findButton("Nächster Eintrag"))}
    ${"key"}    | ${() => press({ key: "Enter", code: "Enter", ctrlKey: true })}
  `("saves and shows the next entry by $how", async ({ goOn }: { goOn: () => Promise<void> }) => {
    const { patchDiaryEntry, history } = await openSheet();
    await type(getTextField()!, "Neuer Text");
    await goOn();
    expect(patchDiaryEntry).toHaveBeenCalledExactlyOnceWith(OPEN_DIARY_ENTRY_ID, {
      diaryEntryMode: "full",
      fullText: "Neuer Text",
    });
    expect(history.location.search).toBe(`?diaryEntry=${WAITING_DIARY_ENTRY_ID}`);
    expect(getSheet().textContent).toContain("Eintrag 3 von 3");
  });

  it("shows the previous entry with Mod + Shift + Enter", async () => {
    const { history } = await openSheet(WAITING_DIARY_ENTRY_ID);
    await press({ key: "Enter", code: "Enter", ctrlKey: true, shiftKey: true });
    expect(history.location.search).toBe(`?diaryEntry=${OPEN_DIARY_ENTRY_ID}`);
  });

  it("leafs with Page Up and Page Down from the text field, saving what was typed", async () => {
    const { patchDiaryEntry, history } = await openSheet();
    await type(getTextField()!, "Neuer Text");
    await press({ key: "PageDown", code: "PageDown" });
    expect(patchDiaryEntry).toHaveBeenCalledExactlyOnceWith(OPEN_DIARY_ENTRY_ID, {
      diaryEntryMode: "full",
      fullText: "Neuer Text",
    });
    expect(history.location.search).toBe(`?diaryEntry=${WAITING_DIARY_ENTRY_ID}`);
    await press({ key: "PageUp", code: "PageUp" });
    expect(history.location.search).toBe(`?diaryEntry=${OPEN_DIARY_ENTRY_ID}`);
  });

  it("leaves Page Down to the minimap while that has the focus", async () => {
    const { history } = await openSheet();
    await fire(
      document.querySelector('[role="slider"]')!,
      new KeyboardEvent("keydown", { key: "PageDown", bubbles: true }),
    );
    expect(history.location.search).not.toBe(`?diaryEntry=${WAITING_DIARY_ENTRY_ID}`);
  });

  it("does not count an untouched entry as typed up when leafing past it", async () => {
    const { setDiaryEntryTranscribed, patchDiaryEntry, history } = await openSheet(WAITING_DIARY_ENTRY_ID);
    await press({ key: "PageDown", code: "PageDown" });
    expect(history.location.search).not.toBe(`?diaryEntry=${WAITING_DIARY_ENTRY_ID}`);
    expect(setDiaryEntryTranscribed).not.toHaveBeenCalled();
    expect(patchDiaryEntry).not.toHaveBeenCalled();
  });

  it("stays on the entry and offers to try again when saving fails", async () => {
    const patchDiaryEntry = vi.fn(async () => {
      throw new Error("Die Platte ist voll.");
    });
    const { history } = await openSheet(OPEN_DIARY_ENTRY_ID, DIARY_TRANSCRIPTION_VIEW, { patchDiaryEntry });
    await type(getTextField()!, "Neuer Text");
    await click(findButton("Nächster Eintrag"));
    // Then the entry stays open with what was typed, the buttons wait, and “Noch einmal” is offered
    expect(history.location.search).toBe(`?diaryEntry=${OPEN_DIARY_ENTRY_ID}`);
    expect(getTextField()!.value).toBe("Neuer Text");
    expect(findButton("Nächster Eintrag")!.disabled).toBe(true);
    expect(findButton("Noch einmal")).toBeDefined();
    // When trying again fails too, the call was made once more
    await click(findButton("Noch einmal"));
    expect(patchDiaryEntry).toHaveBeenCalledTimes(2);
  });

  it("shows the tally after “Fertig” and leads on to the preview with the second press", async () => {
    const { history } = await openSheet(OPEN_DIARY_ENTRY_ID, TRANSCRIBED_DIARY_VIEW);
    expect(findButton("Nächster Eintrag")).toBeUndefined();
    expect(getMainText()).not.toContain("Das Tagebuch ist abgetippt.");
    // When “Fertig” is pressed
    await click(findButton("Fertig"));
    // Then the tally replaces “Danach:” and the entry stays open
    expect(getMainText()).toContain("Das Tagebuch ist abgetippt.");
    expect(getMainText()).toMatch(/\d+ Einträge stehen im Einsatztranskript/);
    expect(getMainText()).not.toContain("Danach:");
    expect(history.location.search).toBe(`?diaryEntry=${OPEN_DIARY_ENTRY_ID}`);
    // When Mod + Enter is pressed again
    await press({ key: "Enter", code: "Enter", ctrlKey: true });
    // Then the room “Vorschau” opens
    expect(history.location.pathname).toBe(`/session/${SESSION_ID}/preview`);
  });

  it("removes a reference with the cross on its chip", async () => {
    const { setDiaryEntryRefs } = await openSheet();
    await click(getSheet().querySelector('button[aria-label="Verweis auf K 2 entfernen"]'));
    expect(setDiaryEntryRefs).toHaveBeenCalledExactlyOnceWith(OPEN_DIARY_ENTRY_ID, []);
    expect(getSheet().querySelector('button[aria-label="Verweis auf K 2 entfernen"]')).toBeNull();
  });

  it("adds a reference to a context item from the menu", async () => {
    const { setDiaryEntryRefs } = await openSheet();
    await click(findButton("Verweis auf Kontext"));
    await click(findMenuItem("K 1"));
    expect(setDiaryEntryRefs).toHaveBeenCalledOnce();
    const [diaryEntryId, refs] = setDiaryEntryRefs.mock.calls[0]!;
    expect(diaryEntryId).toBe(OPEN_DIARY_ENTRY_ID);
    expect(refs).toEqual([`entry:${FRAMED_CONTEXT_DIARY_ENTRY_ID}`, "entry:e-context-text"]);
    expect(getSheet().querySelector('button[aria-label="Verweis auf K 1 entfernen"]')).not.toBeNull();
  });

  it("writes a new context item from the menu, refers to it and stays on the entry", async () => {
    const { createContextText, setDiaryEntryRefs, history } = await openSheet();
    await click(findButton("Verweis auf Kontext"));
    await click(findMenuItem("Neuen Kontext schreiben"));
    expect(createContextText).toHaveBeenCalledExactlyOnceWith(SESSION_ID, { title: "", text: "" });
    expect(setDiaryEntryRefs).toHaveBeenCalledExactlyOnceWith(OPEN_DIARY_ENTRY_ID, [
      `entry:${FRAMED_CONTEXT_DIARY_ENTRY_ID}`,
      "entry:e-new-context-1",
    ]);
    expect(history.location.search).toBe(`?diaryEntry=${OPEN_DIARY_ENTRY_ID}`);
    expect(getToasts().join()).toContain("K 3 ist angelegt und verwiesen.");
  });

  it("shows the whole scan page with the switch and remembers it for the next entry", async () => {
    await openSheet();
    expect(getSheet().textContent).toContain("so hast du die Stelle umrahmt");
    await click(getSheet().querySelector('input[role="switch"]'));
    expect(transcription.get().isShowingWholeScanPage).toBe(true);
    expect(getSheet().textContent).toContain("der Eintrag ist umrahmt");
    await click(findButton("Nächster Eintrag"));
    expect(getSheet().textContent).toContain("der Eintrag ist umrahmt");
  });

  it("leads to the timeline's diary task and back with the text unchanged", async () => {
    const { history, patchDiaryEntry } = await openSheet();
    // Given a text typed and not saved yet
    await type(getTextField()!, "Noch nicht gespeichert");
    // When “Auf der Zeitachse ändern” is followed
    await click(
      [...document.querySelectorAll<HTMLElement>("main a, main button")].find(
        (control) => control.textContent === "Auf der Zeitachse ändern",
      ),
    );
    await act(settle);
    // Then the text is saved, and the diary task opens at the entry and knows where to return
    expect(patchDiaryEntry).toHaveBeenCalledExactlyOnceWith(OPEN_DIARY_ENTRY_ID, {
      diaryEntryMode: "full",
      fullText: "Noch nicht gespeichert",
    });
    expect(history.location.pathname).toBe(`/session/${SESSION_ID}/timeline/diary`);
    expect(history.location.search).toContain(`diaryEntry=${OPEN_DIARY_ENTRY_ID}`);
    expect(history.location.search).toContain("returnTo=transcription");
    // When “Zurück zum Abtippen” is pressed there
    await click(findButton("Zurück zum Abtippen", document.querySelector("main")!));
    await act(settle);
    // Then the sheet shows the same entry with the text as it was left
    expect(history.location.pathname).toBe(ROOM);
    expect(history.location.search).toBe(`?diaryEntry=${OPEN_DIARY_ENTRY_ID}`);
    expect(getTextField()!.value).toBe("Noch nicht gespeichert");
  });

  it("promises no scan crop in the session transcript for an entry without a scan", async () => {
    const withoutScan = getViewWithChangedDiaryEntries(DIARY_TRANSCRIPTION_VIEW, {
      [OPEN_DIARY_ENTRY_ID]: { frames: [] },
    });
    await openSheet(OPEN_DIARY_ENTRY_ID, withoutScan);
    expect(getSheet().textContent).toContain("Der ganze Text steht im Einsatztranskript.");
  });

  it("offers no way to the timeline for an entry without a scan", async () => {
    const withoutScan = getViewWithChangedDiaryEntries(DIARY_TRANSCRIPTION_VIEW, {
      [OPEN_DIARY_ENTRY_ID]: { frames: [] },
    });
    await openSheet(OPEN_DIARY_ENTRY_ID, withoutScan);
    expect(getSheet().textContent).toContain("Zu diesem Eintrag gibt es keinen Scan.");
    expect(getMainText()).not.toContain("Auf der Zeitachse ändern");
    expect(getSheet().querySelector<HTMLInputElement>('input[role="switch"]')!.disabled).toBe(true);
  });

  it("shows the sentence in the middle of the window when the scan cannot be drawn, not cut off by the frame", async () => {
    await openSheet();
    const sentence = [...getSheet().querySelectorAll("p")].find(
      (paragraph) => paragraph.textContent === "Diese PDF-Seite lässt sich nicht anzeigen.",
    )!;
    expect(
      sentence.closest<HTMLElement>('[style*="--scan-page-left"]')!.style.getPropertyValue("--scan-page-width"),
    ).toBe("100%");
  });

  it("opens the scan in the lightbox as in the other rooms: at the page of the frame, with the scan's pages to page through", async () => {
    // Given: T-02 · 2, whose first frame is on the first scan page and whose second on the next
    await openSheet();

    // When
    await click(getSheet().querySelector('button[aria-label="Groß ansehen"]'));
    // Then
    const lightbox = document.querySelector<HTMLElement>("dialog[open]")!;
    expect(lightbox.querySelector("output")!.textContent).toBe("Scanseite 1 von 5 · S. 2–3");
    expect(
      lightbox.querySelector('nav[aria-label="Scanseiten"]')!.querySelectorAll("button[aria-current]"),
    ).toHaveLength(1);

    // When: ›
    await click(lightbox.querySelector('button[aria-label="Nächste Scanseite"]'));
    // Then
    expect(lightbox.querySelector("output")!.textContent).toBe("Scanseite 2 von 5 · S. 4–5");

    // When: closed, the continuation shown in the sheet, and opened in the lightbox again
    // happy-dom has no `requestClose`, which “Schließen” uses: the dialog reports that it closed
    await act(async () => void lightbox.dispatchEvent(new Event("close")));
    expect(transcription.get().lightboxPicture).toBeNull();
    await click(findButton("Fortsetzung zeigen"));
    await click(getSheet().querySelector('button[aria-label="Groß ansehen"]'));
    // Then: it opens at the page of the continuation
    expect(document.querySelector("dialog[open] output")!.textContent).toBe("Scanseite 2 von 5 · S. 4–5");
  });

  it("shows an entry framed on a further image of a page", async () => {
    const [scan] = DIARY_TRANSCRIPTION_VIEW.sources.filter((source) => source.sourceKind === "diary" && !source.isPDF);
    const withFurtherImage: SessionView = {
      ...getViewWithChangedDiaryEntries(DIARY_TRANSCRIPTION_VIEW, {
        [OPEN_DIARY_ENTRY_ID]: {
          frames: [
            {
              ...DIARY_TRANSCRIPTION_VIEW.diaryEntries.find(({ id }) => id === OPEN_DIARY_ENTRY_ID)!.frames[0]!,
              sourceId: "part",
              scanPageIndex: 0,
            },
          ],
        },
      }),
      sources: [...DIARY_TRANSCRIPTION_VIEW.sources, { ...scan!, id: "part", mainImageId: scan!.id }],
    };
    await openSheet(OPEN_DIARY_ENTRY_ID, withFurtherImage);
    expect(getSheet().querySelector("img")).not.toBeNull();
    await click(getSheet().querySelector('input[role="switch"]'));
    expect(getSheet().textContent).toContain("Weiteres Bild der Seite · der Eintrag ist umrahmt");
  });
});

function findButton(text: string, within: Element = getSheet()) {
  return [...within.querySelectorAll<HTMLButtonElement>("button")].find((button) =>
    button.textContent.startsWith(text),
  );
}

function getSheet() {
  return document.querySelector("main nav ~ section")!;
}

function findDiaryEntryModeButton(text: string) {
  return [...getSheet().querySelectorAll<HTMLElement>('[role="radio"], input[type="radio"]')].find(
    (choice) => (choice.closest("label") ?? choice).textContent === text,
  )!;
}
function findMenuItem(text: string) {
  return [...document.querySelectorAll<HTMLElement>('[role="menuitem"]')].find((menuItem) =>
    menuItem.textContent.startsWith(text),
  );
}
function getMainText() {
  return document.querySelector("main")!.textContent;
}

function getTiles() {
  return [...getSheet().querySelectorAll<HTMLButtonElement>('nav[aria-label="Einträge dieses Scans"] button')];
}

/** Opens the room at a diary entry, with the stand-ins of the sheet's calls watched. */
async function openSheet(
  diaryEntryId: string = OPEN_DIARY_ENTRY_ID,
  sessionView: SessionView = DIARY_TRANSCRIPTION_VIEW,
  calls: Partial<Platform> = {},
) {
  const standIns = createDiaryStandIns(sessionView);
  const watched = {
    patchDiaryEntry: vi.fn(standIns.patchDiaryEntry),
    setDiaryEntryTranscribed: vi.fn(standIns.setDiaryEntryTranscribed),
    setDiaryEntryRefs: vi.fn(standIns.setDiaryEntryRefs),
    createContextText: vi.fn(standIns.createContextText),
    deleteDiaryEntry: vi.fn(standIns.deleteDiaryEntry),
  };
  const app = await openApp(`${ROOM}?diaryEntry=${diaryEntryId}`, PROJECT, {
    getSession: async () => sessionView,
    ...standIns,
    ...watched,
    ...calls,
  });
  return { ...app, ...watched };
}

/** What the search over everything gives the navigation to a word it found in the open entry. */
function createDiarySearchHitState(searchQuery: string) {
  return { searchMark: { foundIn: { kind: "diaryEntry", diaryEntryId: OPEN_DIARY_ENTRY_ID }, searchQuery } } as const;
}

/** Presses Esc in a field, as the browser hands it out: to the field first, then to the key binding of the window. */
function pressEscapeIn(field: HTMLElement, init: KeyboardEventInit = {}) {
  return fire(
    field,
    new KeyboardEvent("keydown", { key: "Escape", code: "Escape", bubbles: true, cancelable: true, ...init }),
  );
}

function getSelectedText() {
  const { value, selectionStart, selectionEnd } = getTextField()!;
  return value.slice(selectionStart, selectionEnd);
}

function getTextField() {
  return getSheet().querySelector<HTMLTextAreaElement>("textarea");
}

/** Waits until the pause after typing has passed and the save has answered. */
function waitForTypingPause() {
  return act(() => new Promise<void>((resolve) => setTimeout(resolve, TYPING_PAUSE_DURATION_MS + 150)));
}
