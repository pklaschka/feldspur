// @vitest-environment happy-dom
/**
 * Room “Zeitachse”, the task “Tagebuch” (`apps/desktop/src/renderer/rooms/timeline/tasks/diary`): the scan pages at the
 * left, the scan page with the frames of its entries, the entries with the card of the selected one, and what each
 * handling asks of the main process.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { PROJECT, SESSION_ID } from "../../../../../../src/renderer/gallery/fixtures/session-fixture.ts";
import {
  CONTEXT_DIARY_ENTRY_ON_SCAN_SPREAD,
  DIARY_VIEW,
  DIARY_VIEW_WITH_DIARY_ENTRY_WITHOUT_SCAN,
  DIARY_ENTRY_REACHING_EDGE,
  DIARY_ENTRY_WITHOUT_SCAN,
  FIRST_DIARY_ENTRY_ON_SCAN_SPREAD,
  IMAGE_SCAN_ID,
  PDF_SCAN_ID,
} from "../../../../../../src/renderer/gallery/fixtures/timeline-diary-fixture.ts";
import { resetRoomStores, type Platform } from "../../../../../../src/renderer/platform/index.ts";
import type { SessionView } from "../../../../../../src/shared/api/index.ts";
import { click, closeApps, fire, leave, openApp, press, type } from "../../../../shell/shell-app.tsx";
import { standInForPlayersAndWebAudio } from "../../../../../stand-in-players.ts";

const DIARY_TASK = `/session/${SESSION_ID}/timeline/diary`;
const SCAN_SPREAD = `${DIARY_TASK}?scan=${PDF_SCAN_ID}&scanPageIndex=0`;

// happy-dom cannot run pdf.js: every PDF page fails to draw, and the page says so in the picture's place.
vi.mock("pdfjs-dist", () => ({
  GlobalWorkerOptions: {},
  getDocument: () => ({ promise: Promise.reject(new TypeError("no pdf.js in tests")) }),
}));

describe("task “Tagebuch”", () => {
  beforeEach(() => standInForPlayersAndWebAudio());
  afterEach(() => {
    closeApps();
    resetRoomStores();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("lists the scan pages of every scan with where each stands (diary entries with a time counted, not context), and counts the open ones on its tab", async () => {
    // When
    await openDiaryTask(DIARY_TASK);

    // Then
    expect(getScanPageButtons().map((button) => button.textContent)).toEqual([
      "S. 11 Eintrag",
      "S. 2–32 Einträge",
      "S. 4–51 Eintrag",
      "S. 6–7noch offen",
      "S. 8noch offen",
      "S. A1noch offen",
    ]);
    expect([...getTaskPanel().querySelectorAll("nav h3")].map((heading) => heading.textContent)).toEqual([
      "T-01 Tagebuch_S1.jpg",
      "T-02 Heft_Markt.pdf",
    ]);
    const diaryTab = getTaskPanel().querySelector('nav[aria-label="Aufgabe"] a[aria-current="page"]')!;
    expect(diaryTab.textContent).toBe("Tagebuch3");
  });

  it("opens at the first scan page that is still open, and at the one the address names", async () => {
    // When
    await openDiaryTask(DIARY_TASK);

    // Then
    expect(getShownScanPageButton()!.textContent).toBe("S. 6–7noch offen");
    expect(getTaskPanel().textContent).toContain("Scanseite 3 von 5 · S. 6–7");

    // When
    closeApps();
    await openDiaryTask(SCAN_SPREAD);

    // Then
    expect(getTaskPanel().textContent).toContain("Scanseite 1 von 5 · S. 2–3");
    expect(getDiaryEntryLines()).toEqual([
      "T-02 · 1notiert 10:23 · bezieht sich auf 10:08 – 10:23",
      "K 2Kontext, ohne Uhrzeit · Lageplan",
      "T-02 · 2notiert 10:56 · bezieht sich auf 10:41 – 10:56",
    ]);
  });

  it("shows a scan page by its line in the list and pages with ›, ‹ and Page Down", async () => {
    // Given
    const { history } = await openDiaryTask(SCAN_SPREAD);

    // When
    await click(getScanPageButtons()[0]);

    // Then
    expect(history.location.search).toBe(`?scan=${IMAGE_SCAN_ID}&scanPageIndex=0`);
    expect(getTaskPanel().textContent).toContain("Scanseite 1 von 1 · S. 1");
    expect(getButton("Vorige Scanseite")!.disabled).toBe(true);

    // When
    await click(getButton("Nächste Scanseite"));
    await press({ key: "PageDown", code: "PageDown" });

    // Then
    expect(history.location.search).toBe(`?scan=${PDF_SCAN_ID}&scanPageIndex=1`);

    // When
    await click(getButton("Vorige Scanseite"));

    // Then
    expect(history.location.search).toBe(`?scan=${PDF_SCAN_ID}&scanPageIndex=0`);
  });

  it("offers the halves of a double page only where the scan page is one", async () => {
    // When
    await openDiaryTask(SCAN_SPREAD);

    // Then
    const sideSwitch = getTaskPanel().querySelector('[role="radiogroup"][aria-label="Gezeigte Seite"]')!;
    expect([...sideSwitch.querySelectorAll("label")].map((label) => label.textContent)).toEqual([
      "Beide Seiten",
      "Links",
      "Rechts",
    ]);

    // When
    await click(sideSwitch.querySelectorAll("input")[2]);

    // Then
    expect(getTaskPanel().textContent).toContain("Rechte Seite in voller Breite. Nach unten rollen für den Rest.");

    // When
    await click(getScanPageButtons()[4]);

    // Then
    expect(getTaskPanel().querySelector('[role="radiogroup"][aria-label="Gezeigte Seite"]')).toBeNull();
  });

  it("turns the scan page by 90 degrees clockwise", async () => {
    // Given
    const setScanPageRotation = createViewCall();
    await openDiaryTask(SCAN_SPREAD, { setScanPageRotation });

    // When
    await click(getButton("Scan um 90° drehen"));

    // Then
    expect(setScanPageRotation).toHaveBeenCalledWith(PDF_SCAN_ID, 0, 90);
  });

  it("selects a diary entry by its line or by the flag of its frame and shows it as a card", async () => {
    // Given
    const { history } = await openDiaryTask(SCAN_SPREAD);
    expect(getDiaryEntryCard()).toBeNull();

    // When
    await click(getDiaryEntryColumn().querySelector("li button"));

    // Then
    expect(history.location.search).toBe(
      `?scan=${PDF_SCAN_ID}&scanPageIndex=0&diaryEntry=${FIRST_DIARY_ENTRY_ON_SCAN_SPREAD.id}`,
    );
    expect(getDiaryEntryCard()!.getAttribute("aria-label")).toBe("Eintrag T-02 · 1");
    expect(getFrameFlag(FIRST_DIARY_ENTRY_ON_SCAN_SPREAD.id)!.getAttribute("aria-pressed")).toBe("true");
    expect(getFieldOfCard("Notiert um").value).toBe("10:23");
    expect(getFieldOfCard("Bezieht sich auf").value).toBe("15");

    // When
    await click(getFrameFlag(CONTEXT_DIARY_ENTRY_ON_SCAN_SPREAD.id));

    // Then
    expect(getDiaryEntryCard()!.getAttribute("aria-label")).toBe("Eintrag K 2");
    expect(getFieldOfCard("Titel").value).toBe("Lageplan");
    expect(getDiaryEntryCard()!.textContent).toContain("Steht für sich, ohne Uhrzeit.");
  });

  it("saves the noted time when the field is left, typed without a colon, and says “Gespeichert”", async () => {
    // Given
    const patchDiaryEntry = createViewCall();
    await openDiaryTask(`${SCAN_SPREAD}&diaryEntry=${DIARY_ENTRY_REACHING_EDGE.id}`, { patchDiaryEntry });
    expect(getDiaryEntryCard()!.textContent).not.toContain("Gespeichert");

    // When
    await type(getFieldOfCard("Notiert um"), "1101");
    await leave(getFieldOfCard("Notiert um"));

    // Then
    expect(patchDiaryEntry).toHaveBeenCalledExactlyOnceWith(DIARY_ENTRY_REACHING_EDGE.id, {
      notedAtPlainTimeString: "11:01",
    });
    expect(getDiaryEntryCard()!.textContent).toContain("Gespeichert");
  });

  it("discards what was typed with Esc and saves nothing", async () => {
    // Given
    const patchDiaryEntry = createViewCall();
    await openDiaryTask(`${SCAN_SPREAD}&diaryEntry=${DIARY_ENTRY_REACHING_EDGE.id}`, { patchDiaryEntry });
    const lookbackField = getFieldOfCard("Bezieht sich auf");

    // When
    await type(lookbackField, "40");
    await fire(lookbackField, new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    await leave(lookbackField);

    // Then
    expect(lookbackField.value).toBe("15");
    expect(patchDiaryEntry).not.toHaveBeenCalled();
  });

  it("Esc leaves “Titel” of a context item for the card and saves what was typed", async () => {
    // Given
    const patchDiaryEntry = createViewCall();
    const diaryEntry = CONTEXT_DIARY_ENTRY_ON_SCAN_SPREAD;
    await openDiaryTask(`${SCAN_SPREAD}&diaryEntry=${diaryEntry.id}`, { patchDiaryEntry });
    await type(getFieldOfCard("Titel"), "Skizze");

    // When
    await fire(
      getFieldOfCard("Titel"),
      new KeyboardEvent("keydown", { key: "Escape", code: "Escape", bubbles: true, cancelable: true }),
    );

    // Then
    expect(patchDiaryEntry).toHaveBeenCalledExactlyOnceWith(diaryEntry.id, { title: "Skizze" });
    expect(document.activeElement).toBe(getDiaryEntryCard());
  });

  it("saves a lookback of its own, and none when it is the session's", async () => {
    // Given
    const patchDiaryEntry = createViewCall();
    await openDiaryTask(`${SCAN_SPREAD}&diaryEntry=${DIARY_ENTRY_REACHING_EDGE.id}`, { patchDiaryEntry });

    // When
    await type(getFieldOfCard("Bezieht sich auf"), "30");
    await leave(getFieldOfCard("Bezieht sich auf"));

    // Then
    expect(patchDiaryEntry).toHaveBeenCalledExactlyOnceWith(DIARY_ENTRY_REACHING_EDGE.id, { lookbackMinutes: 30 });
  });

  it.each`
    field                 | diaryEntry                            | typed       | patch
    ${"Notiert um"}       | ${DIARY_ENTRY_REACHING_EDGE}          | ${"1101"}   | ${{ notedAtPlainTimeString: "11:01" }}
    ${"Bezieht sich auf"} | ${DIARY_ENTRY_REACHING_EDGE}          | ${"30"}     | ${{ lookbackMinutes: 30 }}
    ${"Titel"}            | ${CONTEXT_DIARY_ENTRY_ON_SCAN_SPREAD} | ${"Skizze"} | ${{ title: "Skizze" }}
  `(
    "saves “$field” once on Enter and then leaving it (one step in the history)",
    async ({ field, diaryEntry, typed, patch }) => {
      // Given: the saved value does not come back before the field is left
      const patchDiaryEntry = createViewCall();
      await openDiaryTask(`${SCAN_SPREAD}&diaryEntry=${diaryEntry.id}`, { patchDiaryEntry });
      const input = getFieldOfCard(field);

      // When
      await type(input, typed);
      await fire(input, new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
      await leave(input);

      // Then
      expect(patchDiaryEntry).toHaveBeenCalledExactlyOnceWith(diaryEntry.id, patch);
    },
  );

  it("changes the kind of a diary entry in one step", async () => {
    // Given
    const setDiaryEntryKind = createViewCall();
    await openDiaryTask(`${SCAN_SPREAD}&diaryEntry=${DIARY_ENTRY_REACHING_EDGE.id}`, { setDiaryEntryKind });
    expect(getDiaryEntryCard()!.textContent).toContain("Steht zur Notierzeit auf der Zeitachse.");

    // When
    await click(getKindChoice("Kontext"));
    await click(getKindChoice("Randnotiz"));

    // Then
    expect(setDiaryEntryKind.mock.calls).toEqual([
      [DIARY_ENTRY_REACHING_EDGE.id, "context"],
      [DIARY_ENTRY_REACHING_EDGE.id, "marginNote"],
    ]);
  });

  it("shows a margin note with the diary entry it hangs on, and lets another one be chosen", async () => {
    // Given: T-02 · 2 is a margin note to T-02 · 1
    const marginNote = {
      ...DIARY_ENTRY_REACHING_EDGE,
      diaryEntryKind: "marginNote" as const,
      marginNoteOfDiaryEntryId: FIRST_DIARY_ENTRY_ON_SCAN_SPREAD.id,
      notedAtPlainTimeString: null,
      lookbackRange: null,
      continuation: null,
    };
    const sessionView: SessionView = {
      ...DIARY_VIEW,
      diaryEntries: DIARY_VIEW.diaryEntries.map((diaryEntry) =>
        diaryEntry.id === marginNote.id ? marginNote : diaryEntry,
      ),
    };
    const setDiaryEntryKind = createViewCall(sessionView);
    await openDiaryTask(SCAN_SPREAD, { setDiaryEntryKind }, sessionView);

    // Then
    expect(getDiaryEntryLines()[2]).toBe("T-02 · 2Randnotiz zu T-02 · 1");

    // When
    await click(getFrameFlag(marginNote.id));

    // Then
    expect(getDiaryEntryCard()!.textContent).toContain(
      "Hängt an T-02 · 1 und steht im Einsatztranskript als Zusatz darunter.",
    );
    expect(getDiaryEntryCard()!.querySelector('label[for]:not([class*="segment"])')).not.toBeNull();
    const targetSelect = getDiaryEntryCard()!.querySelector("select")!;
    expect([...targetSelect.options].map((option) => option.textContent)).toEqual([
      "T-02 · 1 · 10:23",
      "T-01 · 1 · 10:08",
      "T-02 · 3 · 11:20",
    ]);

    // When
    await type(targetSelect, "e1");

    // Then
    expect(setDiaryEntryKind).toHaveBeenCalledExactlyOnceWith(marginNote.id, "marginNote", "e1");
  });

  it("does not offer “Randnotiz” while no other diary entry has a time, and says why", async () => {
    // Given: every other entry is context
    const sessionView: SessionView = {
      ...DIARY_VIEW,
      diaryEntries: DIARY_VIEW.diaryEntries.map((diaryEntry) =>
        diaryEntry.id === DIARY_ENTRY_REACHING_EDGE.id
          ? diaryEntry
          : { ...diaryEntry, diaryEntryKind: "context", role: "context" },
      ),
    };

    // When
    await openDiaryTask(`${SCAN_SPREAD}&diaryEntry=${DIARY_ENTRY_REACHING_EDGE.id}`, {}, sessionView);

    // Then
    expect(getKindChoice("Randnotiz").disabled).toBe(true);
    expect(getDiaryEntryCard()!.textContent).toContain(
      "Eine Randnotiz braucht einen Eintrag mit Uhrzeit, an dem sie hängt.",
    );
  });

  it("asks whether a diary entry that reaches the edge goes on, and continues it on the next scan page", async () => {
    // Given
    const addDiaryEntryFrame = createViewCall();
    const { history } = await openDiaryTask(`${SCAN_SPREAD}&diaryEntry=${DIARY_ENTRY_REACHING_EDGE.id}`, {
      addDiaryEntryFrame,
    });
    expect(getDiaryEntryCard()!.textContent).toContain(
      "Der Rahmen reicht bis zum Rand. Geht der Eintrag auf S. 4 weiter?",
    );
    expect(getTaskPanel().textContent).toContain("↪ S. 4?");

    // When
    await click(getButton("Ja, Rahmen auf S. 4 fortsetzen"));

    // Then: a frame at the top of the left page of the next double page, as wide as the column it comes from
    expect(addDiaryEntryFrame).toHaveBeenCalledExactlyOnceWith(DIARY_ENTRY_REACHING_EDGE.id, PDF_SCAN_ID, {
      scanPageIndex: 1,
      x: expect.closeTo(0.077, 3),
      y: 0,
      width: expect.closeTo(0.406, 3),
      height: 0.25,
    });
    expect(history.location.search).toBe(
      `?scan=${PDF_SCAN_ID}&scanPageIndex=1&diaryEntry=${DIARY_ENTRY_REACHING_EDGE.id}`,
    );
  });

  it("notes that a diary entry ends where its frame ends", async () => {
    // Given
    const confirmDiaryEntryEnd = createViewCall();
    await openDiaryTask(`${SCAN_SPREAD}&diaryEntry=${DIARY_ENTRY_REACHING_EDGE.id}`, { confirmDiaryEntryEnd });

    // When
    await click(getButton("Nein, der Eintrag endet hier"));

    // Then
    expect(confirmDiaryEntryEnd).toHaveBeenCalledExactlyOnceWith(DIARY_ENTRY_REACHING_EDGE.id, true);
  });

  it("marks a scan page without a frame as holding no diary entry, and takes that back", async () => {
    // Given
    const scanPageAddress = `${DIARY_TASK}?scan=${PDF_SCAN_ID}&scanPageIndex=3`;
    const markedView: SessionView = {
      ...DIARY_VIEW,
      scanPages: DIARY_VIEW.scanPages.map((scanPage) =>
        scanPage.sourceId === PDF_SCAN_ID && scanPage.scanPageIndex === 3
          ? { ...scanPage, hasNoDiaryEntry: true, state: "done" }
          : scanPage,
      ),
    };
    const setScanPageHasNoDiaryEntry = createViewCall(markedView);
    await openDiaryTask(scanPageAddress, { setScanPageHasNoDiaryEntry });
    expect(getDiaryEntryColumn().textContent).toContain("Zieh auf dem Scan einen Rahmen um den nächsten Eintrag.");

    // When
    await click(getButton("Auf dieser Scanseite steht kein Eintrag"));

    // Then
    expect(setScanPageHasNoDiaryEntry).toHaveBeenLastCalledWith(PDF_SCAN_ID, 3, true);
    expect(getDiaryEntryColumn().textContent).toContain("Als leer markiert · zurücknehmen");
    expect(getShownScanPageButton()!.textContent).toBe("S. 8kein Eintrag");
    expect(getTaskPanel().querySelector('nav[aria-label="Aufgabe"] a[aria-current="page"]')!.textContent).toBe(
      "Tagebuch2",
    );

    // When
    await click(getButton("zurücknehmen"));

    // Then
    expect(setScanPageHasNoDiaryEntry).toHaveBeenLastCalledWith(PDF_SCAN_ID, 3, false);
  });

  it("does not offer “kein Eintrag” on a scan page that has frames", async () => {
    // When
    await openDiaryTask(SCAN_SPREAD);

    // Then
    expect(getButton("Auf dieser Scanseite steht kein Eintrag")).toBeUndefined();
  });

  it("draws a frame with the pointer: a new diary entry, selected, with the focus in “Notiert um”", async () => {
    // Given
    const newDiaryEntry = { ...DIARY_ENTRY_WITHOUT_SCAN, id: "e-new", label: "T-02 · 4" };
    const newFrame = {
      sourceId: PDF_SCAN_ID,
      scanPageIndex: 3,
      diaryPageNumber: null,
      diaryPageLabel: "8",
      x: 0.2,
      y: 0.25,
      width: 0.4,
      height: 0.25,
    };
    const viewWithNewDiaryEntry: SessionView = {
      ...DIARY_VIEW,
      diaryEntries: [...DIARY_VIEW.diaryEntries, { ...newDiaryEntry, frames: [newFrame] }],
      scanPages: DIARY_VIEW.scanPages.map((scanPage) =>
        scanPage.sourceId === PDF_SCAN_ID && scanPage.scanPageIndex === 3
          ? { ...scanPage, diaryEntryIds: ["e-new"] }
          : scanPage,
      ),
    };
    const createDiaryEntry = vi.fn(async () => ({ sessionView: viewWithNewDiaryEntry, diaryEntryId: "e-new" }));
    const { history } = await openDiaryTask(`${DIARY_TASK}?scan=${PDF_SCAN_ID}&scanPageIndex=3`, { createDiaryEntry });
    // happy-dom lays nothing out: the page measures 0 × 0 and counts as 1 × 1, so client coordinates are fractions.
    const page = getTaskPanel().querySelector<HTMLElement>("[data-side] > div > div")!;
    const createPointerEvent = (eventType: string, clientX: number, clientY: number) =>
      new PointerEvent(eventType, { bubbles: true, button: 0, pointerId: 1, clientX, clientY });

    // When
    await fire(page, createPointerEvent("pointerdown", 0.2, 0.25));
    await fire(page, createPointerEvent("pointermove", 0.6, 0.5));
    await fire(page, createPointerEvent("pointerup", 0.6, 0.5));

    // Then
    expect(createDiaryEntry).toHaveBeenCalledExactlyOnceWith(PDF_SCAN_ID, {
      scanPageIndex: 3,
      x: expect.closeTo(0.2),
      y: expect.closeTo(0.25),
      width: expect.closeTo(0.4),
      height: expect.closeTo(0.25),
    });
    expect(history.location.search).toBe(`?scan=${PDF_SCAN_ID}&scanPageIndex=3&diaryEntry=e-new`);
    expect(getDiaryEntryCard()!.getAttribute("aria-label")).toBe("Eintrag T-02 · 4");
    expect(document.activeElement).toBe(getFieldOfCard("Notiert um"));
  });

  it("takes a click without dragging as selecting the frame under the pointer, not as a new frame", async () => {
    // Given
    const createDiaryEntry = vi.fn();
    const { history } = await openDiaryTask(SCAN_SPREAD, { createDiaryEntry });
    const page = getTaskPanel().querySelector<HTMLElement>("[data-side] > div > div")!;

    // When: a click into the frame of the context entry
    for (const eventType of ["pointerdown", "pointerup"])
      await fire(
        page,
        new PointerEvent(eventType, { bubbles: true, button: 0, pointerId: 1, clientX: 0.2, clientY: 0.5 }),
      );

    // Then
    expect(createDiaryEntry).not.toHaveBeenCalled();
    expect(history.location.search).toContain(`diaryEntry=${CONTEXT_DIARY_ENTRY_ON_SCAN_SPREAD.id}`);
  });

  it("moves and resizes a frame with the arrow keys on its flag and saves when the key is let go", async () => {
    // Given
    const moveDiaryEntryFrame = createViewCall();
    await openDiaryTask(SCAN_SPREAD, { moveDiaryEntryFrame });
    const flag = getFrameFlag(FIRST_DIARY_ENTRY_ON_SCAN_SPREAD.id)!;
    const [frame] = FIRST_DIARY_ENTRY_ON_SCAN_SPREAD.frames;

    // When: two steps to the right, then let go
    await fire(flag, new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }));
    await fire(flag, new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }));
    expect(moveDiaryEntryFrame).not.toHaveBeenCalled();
    await fire(flag, new KeyboardEvent("keyup", { key: "ArrowRight", bubbles: true }));

    // Then
    expect(moveDiaryEntryFrame).toHaveBeenCalledExactlyOnceWith(FIRST_DIARY_ENTRY_ON_SCAN_SPREAD.id, 0, {
      scanPageIndex: 0,
      x: expect.closeTo(frame!.x + 0.01),
      y: expect.closeTo(frame!.y),
      width: expect.closeTo(frame!.width),
      height: expect.closeTo(frame!.height),
    });

    // When: with Shift the bottom edge moves
    await fire(flag, new KeyboardEvent("keydown", { key: "ArrowDown", shiftKey: true, bubbles: true }));
    await fire(flag, new KeyboardEvent("keyup", { key: "ArrowDown", shiftKey: true, bubbles: true }));

    // Then
    expect(moveDiaryEntryFrame).toHaveBeenLastCalledWith(
      FIRST_DIARY_ENTRY_ON_SCAN_SPREAD.id,
      0,
      expect.objectContaining({ y: expect.closeTo(frame!.y), height: expect.closeTo(frame!.height + 0.005) }),
    );
  });

  it("removes a frame with Delete on its flag", async () => {
    // Given
    const removeDiaryEntryFrame = createViewCall();
    await openDiaryTask(SCAN_SPREAD, { removeDiaryEntryFrame });

    // When
    await fire(
      getFrameFlag(FIRST_DIARY_ENTRY_ON_SCAN_SPREAD.id)!,
      new KeyboardEvent("keydown", { key: "Delete", bubbles: true }),
    );

    // Then
    expect(removeDiaryEntryFrame).toHaveBeenCalledExactlyOnceWith(FIRST_DIARY_ENTRY_ON_SCAN_SPREAD.id, 0);
  });

  it("deletes a diary entry with its frames from its card and keeps the scan page", async () => {
    // Given
    const deleteDiaryEntry = createViewCall();
    const { history } = await openDiaryTask(`${SCAN_SPREAD}&diaryEntry=${DIARY_ENTRY_REACHING_EDGE.id}`, {
      deleteDiaryEntry,
    });

    // When
    await click(getButton("Eintrag und Rahmen löschen"));

    // Then
    expect(deleteDiaryEntry).toHaveBeenCalledExactlyOnceWith(DIARY_ENTRY_REACHING_EDGE.id);
    expect(history.location.search).toBe(`?scan=${PDF_SCAN_ID}&scanPageIndex=0`);
  });

  it("creates a diary entry without a scan and shows it in its own group, the focus in “Notiert um”", async () => {
    // Given
    const createDiaryEntryWithoutScan = vi.fn(async () => ({
      sessionView: DIARY_VIEW_WITH_DIARY_ENTRY_WITHOUT_SCAN,
      diaryEntryId: DIARY_ENTRY_WITHOUT_SCAN.id,
    }));
    const { history } = await openDiaryTask(SCAN_SPREAD, { createDiaryEntryWithoutScan });

    // When
    await click(getButton("Eintrag ohne Scan"));

    // Then
    expect(createDiaryEntryWithoutScan).toHaveBeenCalledExactlyOnceWith(SESSION_ID);
    expect(history.location.search).toBe(`?diaryEntry=${DIARY_ENTRY_WITHOUT_SCAN.id}`);
    expect(getShownScanPageButton()!.textContent).toBe("1 Eintrag");
    expect(getDiaryEntryColumn().querySelector("h3")!.textContent).toBe("Ohne Scan");
    expect(getDiaryEntryCard()!.getAttribute("aria-label")).toBe("Eintrag T · 1");
    expect(getButton("Eintrag löschen")).toBeDefined();
    expect(document.activeElement).toBe(getFieldOfCard("Notiert um"));
  });

  it("shows on the card what a change could not do", async () => {
    // Given
    const patchDiaryEntry = vi.fn(async () => {
      throw Object.assign(new TypeError("refused"), { code: "main/diary.marginNoteHasNoTime" });
    });
    await openDiaryTask(`${SCAN_SPREAD}&diaryEntry=${DIARY_ENTRY_REACHING_EDGE.id}`, { patchDiaryEntry });

    // When
    await type(getFieldOfCard("Notiert um"), "1101");
    await leave(getFieldOfCard("Notiert um"));

    // Then
    expect(getDiaryEntryCard()!.querySelector('[role="alert"]')).not.toBeNull();
  });

  it("says what went wrong when “+ Eintrag ohne Scan” in the head fails, until the next try or until the task is left", async () => {
    // Given
    const createDiaryEntryWithoutScan = vi
      .fn<Platform["createDiaryEntryWithoutScan"]>()
      .mockRejectedValueOnce(new TypeError("refused"))
      .mockResolvedValueOnce({
        sessionView: DIARY_VIEW_WITH_DIARY_ENTRY_WITHOUT_SCAN,
        diaryEntryId: DIARY_ENTRY_WITHOUT_SCAN.id,
      })
      .mockRejectedValueOnce(new TypeError("refused"));
    await openDiaryTask(SCAN_SPREAD, { createDiaryEntryWithoutScan });

    // When
    await click(getButton("Eintrag ohne Scan"));

    // Then
    expect(getDiaryEntryColumn().querySelectorAll('[role="alert"]')).toHaveLength(1);

    // When: the next try works, then the error is gone
    await click(getButton("Eintrag ohne Scan"));
    expect(getTaskPanel().querySelector('[role="alert"]')).toBeNull();

    // When: it fails again, and the task is left and opened again
    await click(getButton("Eintrag ohne Scan"));
    expect(getTaskPanel().querySelector('[role="alert"]')).not.toBeNull();
    await click(getTaskTab("Uhren"));
    expect(getTaskPanel().querySelector("table")).not.toBeNull();
    await click(getTaskTab("Tagebuch"));

    // Then
    expect(getDiaryEntryColumn()).not.toBeNull();
    expect(getTaskPanel().querySelector('[role="alert"]')).toBeNull();
  });

  it("says so in a session without a diary", async () => {
    // When
    await openDiaryTask(DIARY_TASK, {}, { ...DIARY_VIEW, scanPages: [], diaryEntries: [] });

    // Then
    expect(getTaskPanel().textContent).toContain("Dieser Einsatz hat noch keinen Scan eines Tagebuchs.");
    expect(getButton("Eintrag ohne Scan")).toBeDefined();
  });
});

function getScanPageButtons() {
  return [...getTaskPanel().querySelectorAll('nav[aria-label="Scanseiten"] button')];
}

function getTaskPanel() {
  return document.querySelector('main section[aria-label="Arbeitsbereich"]')!;
}

function getTaskTab(name: string) {
  return [...getTaskPanel().querySelectorAll('nav[aria-label="Aufgabe"] a')].find((tab) =>
    tab.textContent.startsWith(name),
  );
}

function getShownScanPageButton() {
  return getTaskPanel().querySelector('nav[aria-label="Scanseiten"] [aria-current]');
}
function getButton(name: string) {
  return [...getTaskPanel().querySelectorAll("button")].find(
    (button) => button.getAttribute("aria-label") === name || button.textContent === name,
  );
}

function getDiaryEntryLines() {
  return [...getDiaryEntryColumn().querySelectorAll("li")].map((line) => line.textContent);
}

function getDiaryEntryColumn() {
  return getTaskPanel().querySelector("section[aria-labelledby]")!;
}

function getFrameFlag(diaryEntryId: string, frameIndex = 0) {
  return getTaskPanel().querySelector<HTMLButtonElement>(`button[data-frame-key="${diaryEntryId}#${frameIndex}"]`);
}
function getFieldOfCard(label: string) {
  const fieldLabel = [...getDiaryEntryCard()!.querySelectorAll("label")].find((candidate) =>
    candidate.textContent.startsWith(label),
  )!;
  return document.getElementById(fieldLabel.htmlFor) as HTMLInputElement;
}

function getDiaryEntryCard() {
  return getDiaryEntryColumn().querySelector("article");
}

function getKindChoice(name: string) {
  return [...getDiaryEntryCard()!.querySelectorAll("label")]
    .find((label) => label.textContent === name)!
    .querySelector<HTMLInputElement>('input[type="radio"]')!;
}

/** A call of the main process that answers with a session's view, and remembers how it was called. */
function createViewCall(sessionView: SessionView = DIARY_VIEW) {
  return vi.fn(async (..._args: unknown[]) => sessionView);
}

function openDiaryTask(at: string, calls: Partial<Platform> = {}, sessionView: SessionView = DIARY_VIEW) {
  return openApp(at, PROJECT, { getSession: async () => sessionView, ...calls });
}
