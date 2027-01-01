// @vitest-environment happy-dom
/**
 * Room “Zeitachse”, the task “Tagebuch” with what surrounds the scan: the narrow time axis while the task is open
 * (`focus="diary"`), the sheet “Seitenzählung”, the magnifier, the way back to typing up, and switching the session
 * without leaving the task.
 */
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { PROJECT, SESSION_ID } from "../../../../../../src/renderer/gallery/fixtures/session-fixture.ts";
import {
  DIARY_VIEW,
  DIARY_ENTRY_ON_IMAGE,
  DIARY_ENTRY_REACHING_EDGE,
  PDF_SCAN_ID,
} from "../../../../../../src/renderer/gallery/fixtures/timeline-diary-fixture.ts";
import { getViewWithEveryScanPageDone } from "../../../../../../src/renderer/gallery/timeline/timeline-views.ts";
import { playback, resetRoomStores, type Platform } from "../../../../../../src/renderer/platform/index.ts";
import type { SessionView } from "../../../../../../src/shared/api/index.ts";
import { click, closeApps, fire, openApp, press, settleAfter, type } from "../../../../shell/shell-app.tsx";
import { standInForPlayersAndWebAudio } from "../../../../../stand-in-players.ts";

const DIARY_TASK = `/session/${SESSION_ID}/timeline/diary`;
const SCAN_SPREAD = `${DIARY_TASK}?scan=${PDF_SCAN_ID}&scanPageIndex=0`;

// happy-dom cannot run pdf.js: every PDF page fails to draw, and the page says so in the picture's place.
vi.mock("pdfjs-dist", () => ({
  GlobalWorkerOptions: {},
  getDocument: () => ({ promise: Promise.reject(new TypeError("no pdf.js in tests")) }),
}));

describe("task “Tagebuch”: around the scan", () => {
  beforeEach(() => standInForPlayersAndWebAudio());
  afterEach(() => {
    closeApps();
    resetRoomStores();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it.each`
    task           | sessionView                                 | expectedSummary
    ${"clocks"}    | ${DIARY_VIEW}                               | ${/^\d+ Einträge?3 Scanseiten offen$/}
    ${"diary"}     | ${DIARY_VIEW}                               | ${/^\d+ Einträge?3 Scanseiten offen$/}
    ${"decisions"} | ${getViewWithEveryScanPageDone(DIARY_VIEW)} | ${/^\d+ Scanseiten · \d+ Einträge?$/}
  `(
    "says in the diary track's head what is open of its scan pages, in every task ($task)",
    async ({ task, sessionView, expectedSummary }) => {
      // When
      await openApp(`/session/${SESSION_ID}/timeline/${task}`, PROJECT, { getSession: async () => sessionView });

      // Then
      const diaryTrack = [...getTimeline().querySelectorAll("ul > li")].find(
        (track) => track.querySelector("h3")!.textContent === "Tagebuch",
      )!;
      expect(diaryTrack.querySelector("h3 + div")!.textContent).toMatch(expectedSummary);
    },
  );

  it("narrows the time axis to the diary and the recordings to compare while the task is open", async () => {
    // When
    await openDiaryTask(SCAN_SPREAD);

    // Then: no bar above the tracks, the ruler names the stretch in sight, one row of recordings, only the diary
    expect(getPlayButton()).toBeUndefined();
    expect(getTimeline().querySelector("h2")!.textContent).toMatch(/^\d{2}:\d{2} – \d{2}:\d{2}$/);
    const comparisonRow = [...getTimeline().querySelectorAll("h3")].find(
      (heading) => heading.textContent === "Aufnahmen, zum Vergleich",
    );
    expect(comparisonRow).toBeDefined();
    expect(getTimeline().textContent).toMatch(/\d+ Aufnahmen liegen auf der Achse, nur zum Vergleich gezeigt\./);
    const tracks = [...getTimeline().querySelectorAll("ul > li")];
    expect(tracks.map((track) => track.querySelector("h3")!.textContent)).toEqual(["Tagebuch"]);
    expect(tracks[0]!.hasAttribute("data-current")).toBe(true);
    expect(tracks[0]!.textContent).toContain("3 Scanseiten offen");
  });

  it("keeps the row of recordings to compare in a session without recordings, and says so", async () => {
    // Given: a session with only the diary and photos
    const viewWithoutRecordings: SessionView = {
      ...DIARY_VIEW,
      sources: DIARY_VIEW.sources.filter((source) => source.sourceKind !== "audio" && source.sourceKind !== "video"),
    };

    // When
    await openApp(SCAN_SPREAD, PROJECT, { getSession: async () => viewWithoutRecordings });

    // Then: the row is there, empty, and tells screen readers that no recording is on the axis
    const comparisonRow = [...getTimeline().querySelectorAll("h3")].find(
      (heading) => heading.textContent === "Aufnahmen, zum Vergleich",
    );
    expect(comparisonRow).toBeDefined();
    expect(comparisonRow!.parentElement!.querySelectorAll("[data-kind]")).toHaveLength(0);
    expect(comparisonRow!.parentElement!.textContent).toContain("Keine Aufnahme auf der Achse.");
  });

  it("shows the whole axis again in another task", async () => {
    // When
    await openDiaryTask(`/session/${SESSION_ID}/timeline/clocks`);

    // Then
    expect(getPlayButton()).toBeDefined();
    expect(getTimeline().querySelector("h2")!.textContent).toBe("Gerät und Uhr");
  });

  it("shows a diary entry clicked on the axis on its scan page, leaving the scan page named before", async () => {
    // Given
    const { history } = await openDiaryTask(`${SCAN_SPREAD}&returnTo=transcription`);

    // When
    await click(getTimeline().querySelector(`[data-item-id="diary-entry-${DIARY_ENTRY_ON_IMAGE.id}"]`));

    // Then
    const search = new URLSearchParams(history.location.search);
    expect(search.get("diaryEntry")).toBe(DIARY_ENTRY_ON_IMAGE.id);
    expect(search.has("scan")).toBe(false);
    expect(search.has("page")).toBe(false);
    expect(search.get("returnTo")).toBe("transcription");
    expect(getTaskPanel().querySelector('nav[aria-label="Scanseiten"] [aria-current]')!.textContent).toContain("S. 1");
  });

  it("numbers the scan pages of a scan in the sheet below its link, counting on from what is typed", async () => {
    // Given
    const setScanPageNumbering = createViewCall();
    await openDiaryTask(SCAN_SPREAD, { setScanPageNumbering });

    // When
    await click(getButton("Seitenzählung…"));

    // Then: a row per scan page, entered labels as values, counted ones as placeholders
    expect(getPageNumberingSheet()!.querySelector("h2")!.textContent).toBe("Seitenzählung von Heft_Markt.pdf");
    expect(getDiaryPageLabelInputs().map((input) => input.value || `(${input.placeholder})`)).toEqual([
      "2–3",
      "(4–5)",
      "(6–7)",
      "8",
      "A1",
    ]);

    // When: page 2 is called “10”, a single page
    await type(getDiaryPageLabelInputs()[1]!, "10");

    // Then: the page after it counts on as a single page too
    expect(getDiaryPageLabelInputs()[2]!.placeholder).toBe("11");
    const scanSpreadBoxes = [...getPageNumberingSheet()!.querySelectorAll<HTMLInputElement>('input[type="checkbox"]')];
    expect(scanSpreadBoxes.map((box) => box.checked)).toEqual([true, false, false, false, false]);

    // When
    await click(getButton("Übernehmen"));

    // Then: one call with every scan page; the sheet is gone
    expect(setScanPageNumbering).toHaveBeenCalledWith(PDF_SCAN_ID, [
      { scanPageIndex: 0, ownDiaryPageLabel: "2–3", isScanSpread: null },
      { scanPageIndex: 1, ownDiaryPageLabel: "10", isScanSpread: null },
      { scanPageIndex: 2, ownDiaryPageLabel: null, isScanSpread: null },
      { scanPageIndex: 3, ownDiaryPageLabel: "8", isScanSpread: null },
      { scanPageIndex: 4, ownDiaryPageLabel: "A1", isScanSpread: null },
    ]);
    expect(getPageNumberingSheet()).toBeNull();
  });

  it("counts on from the first diary page with “Fortlaufend ab S. 2 zählen”, and changes nothing on “Abbrechen”", async () => {
    // Given
    const setScanPageNumbering = createViewCall();
    await openDiaryTask(SCAN_SPREAD, { setScanPageNumbering });
    await click(getButton("Seitenzählung…"));

    // When
    await click(getButton("Fortlaufend ab S. 2 zählen"));

    // Then
    expect(getDiaryPageLabelInputs().map((input) => input.value || `(${input.placeholder})`)).toEqual([
      "2–3",
      "(4–5)",
      "(6–7)",
      "(8–9)",
      "(10–11)",
    ]);

    // When
    await click(getButton("Abbrechen"));

    // Then
    expect(getPageNumberingSheet()).toBeNull();
    expect(setScanPageNumbering).not.toHaveBeenCalled();
  });

  it("zooms the scan page with +, out with − and back with 0, and with Ctrl and the wheel", async () => {
    // Given
    await openDiaryTask(SCAN_SPREAD);
    const getZoomFactor = () =>
      getTaskPanel().querySelector<HTMLElement>('[style*="--zoom-factor"]')!.style.getPropertyValue("--zoom-factor");
    expect(getZoomFactor()).toBe("1");

    // When
    await press({ code: "BracketRight", key: "+" });
    const zoomedInOnce = Number(getZoomFactor());
    await press({ code: "BracketRight", key: "+" });

    // Then
    expect(zoomedInOnce).toBeGreaterThan(1);
    expect(Number(getZoomFactor())).toBeGreaterThan(zoomedInOnce);

    // When: − once
    await press({ code: "Slash", key: "-" });

    // Then
    expect(Number(getZoomFactor())).toBeCloseTo(zoomedInOnce);

    // When
    await press({ code: "Digit0", key: "0" });

    // Then
    expect(getZoomFactor()).toBe("1");

    // When: Ctrl and the wheel turned forward over the scan
    const zoomedScanPage = getTaskPanel().querySelector<HTMLElement>('[style*="--zoom-factor"]')!;
    const wheelEvent = new WheelEvent("wheel", { deltaY: -100, bubbles: true, cancelable: true });
    // happy-dom leaves the modifier keys of a `WheelEvent` out of its init.
    Object.defineProperty(wheelEvent, "ctrlKey", { value: true });
    await act(async () => {
      zoomedScanPage.dispatchEvent(wheelEvent);
    });

    // Then
    expect(Number(getZoomFactor())).toBeGreaterThan(1);
  });

  it("leaves the arrow keys to the scan page that has the focus, so they scroll it sideways", async () => {
    // Given: a room, where ← and → move the playhead, and the focus on the area the scan page scrolls in
    await openDiaryTask(SCAN_SPREAD);
    playback.seek(DIARY_VIEW.sources.find((source) => source.startPlainDateTimeMs !== null)!.startPlainDateTimeMs!);
    const { positionPlainDateTimeMs } = playback.get();
    const scrollArea = getTaskPanel().querySelector<HTMLElement>('[style*="--zoom-factor"]')!;
    scrollArea.focus();

    // When
    await press({ code: "ArrowRight", key: "ArrowRight" });

    // Then
    expect(document.activeElement).toBe(scrollArea);
    expect(playback.get().positionPlainDateTimeMs).toBe(positionPlainDateTimeMs);
  });

  it("counts every turn of the wheel, also several before the scan page is drawn anew (a touchpad pinching fast)", async () => {
    // Given
    await openDiaryTask(SCAN_SPREAD);
    const zoomedScanPage = getTaskPanel().querySelector<HTMLElement>('[style*="--zoom-factor"]')!;
    const createCtrlWheelEvent = () => {
      const wheelEvent = new WheelEvent("wheel", { deltaY: -50, bubbles: true, cancelable: true });
      // happy-dom leaves the modifier keys of a `WheelEvent` out of its init.
      Object.defineProperty(wheelEvent, "ctrlKey", { value: true });
      return wheelEvent;
    };
    await act(async () => {
      zoomedScanPage.dispatchEvent(createCtrlWheelEvent());
    });
    const zoomFactorAfterOneTurn = Number(zoomedScanPage.style.getPropertyValue("--zoom-factor"));
    await press({ code: "Digit0", key: "0" });

    // When: two turns before React draws
    await act(async () => {
      zoomedScanPage.dispatchEvent(createCtrlWheelEvent());
      zoomedScanPage.dispatchEvent(createCtrlWheelEvent());
    });

    // Then: twice the step of one turn (as factors, multiplied)
    expect(Number(zoomedScanPage.style.getPropertyValue("--zoom-factor"))).toBeCloseTo(zoomFactorAfterOneTurn ** 2, 3);
  });

  it("switches the magnifier on and off with its button and the key L", async () => {
    // Given
    await openDiaryTask(`${SCAN_SPREAD}&diaryEntry=${DIARY_ENTRY_REACHING_EDGE.id}`);
    const getLens = () => getTaskPanel().querySelector('canvas[aria-hidden="true"]');
    expect(getLens()).toBeNull();
    // And: the button shows its key and says what the magnifier does, as in the design's tooltip
    expect(getButton("Lupe")!.querySelector("kbd")!.textContent).toBe("L");
    expect(getButton("Lupe")!.getAttribute("aria-description")).toBe(
      "Zeigt die Stelle unter dem Zeiger doppelt so groß",
    );

    // When
    await press({ key: "l", code: "KeyL" });

    // Then
    expect(getButton("Lupe")!.getAttribute("aria-pressed")).toBe("true");
    expect(getLens()).not.toBeNull();

    // When
    await click(getButton("Lupe"));

    // Then
    expect(getButton("Lupe")!.getAttribute("aria-pressed")).toBe("false");
    expect(getLens()).toBeNull();
  });

  it("shows no lens on the selected entry's frame without the pointer, but on the frame whose flag the keyboard is at", async () => {
    // Given: an entry is selected, and the pointer is not over the page
    await openDiaryTask(`${SCAN_SPREAD}&diaryEntry=${DIARY_ENTRY_REACHING_EDGE.id}`);
    const getLens = () => getTaskPanel().querySelector<HTMLCanvasElement>('canvas[aria-hidden="true"]')!;
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue({ width: 400, height: 200 } as DOMRect);

    // When, Then
    await press({ key: "l", code: "KeyL" });
    expect(getLens().hidden).toBe(true);

    // When: the keyboard goes to the flag of a frame
    await settleAfter(() => getTaskPanel().querySelector<HTMLElement>("button[data-frame-key]")!.focus());

    // Then
    expect(getLens().hidden).toBe(false);

    // When: it goes on, away from the page
    await settleAfter(() => (getButton("Lupe") as HTMLElement).focus());

    // Then
    expect(getLens().hidden).toBe(true);
  });

  it("Esc switches the magnifier off before anything else: before a field, a further frame and the sidebar of a file", async () => {
    // Given: a file's sidebar, “Weiteren Rahmen ziehen” and the magnifier are open, and a title is half typed
    const { history } = await openDiaryTask(
      `${SCAN_SPREAD}&diaryEntry=${DIARY_ENTRY_REACHING_EDGE.id}&source=${PDF_SCAN_ID}`,
    );
    const isMagnifierOn = () => getButton("Lupe")!.getAttribute("aria-pressed") === "true";
    const isDrawingExtraFrame = () => getButton("Weiteren Rahmen ziehen")!.getAttribute("aria-pressed") === "true";
    await click(getButton("Weiteren Rahmen ziehen"));
    await press({ key: "l", code: "KeyL" });
    const notedAtField = getTaskPanel().querySelector<HTMLInputElement>('input[inputmode="numeric"]')!;
    const savedNotedAt = notedAtField.value;
    await type(notedAtField, "0815");
    const pressEscape = (target: EventTarget) =>
      fire(target, new KeyboardEvent("keydown", { key: "Escape", code: "Escape", bubbles: true, cancelable: true }));

    // When, Then: the first press ends the magnifier and nothing else
    await pressEscape(notedAtField);
    expect(isMagnifierOn()).toBe(false);
    expect(notedAtField.value).toBe("08:15");
    expect(isDrawingExtraFrame()).toBe(true);
    expect(history.location.search).toContain("source=");

    // When, Then: the second one belongs to the field
    await pressEscape(notedAtField);
    expect(notedAtField.value).toBe(savedNotedAt);
    expect(isDrawingExtraFrame()).toBe(true);

    // When, Then: outside the field the third ends the further frame, the fourth closes the sidebar
    await settleAfter(() => notedAtField.blur());
    await pressEscape(document.body);
    expect(isDrawingExtraFrame()).toBe(false);
    expect(history.location.search).toContain("source=");
    await pressEscape(document.body);
    expect(history.location.search).not.toContain("source=");
  });

  it("Esc closes a sheet that lies over the scan before the magnifier", async () => {
    // Given: the magnifier is on, and something is open on top
    await openDiaryTask(SCAN_SPREAD);
    await press({ key: "l", code: "KeyL" });
    const dialog = document.createElement("dialog");
    dialog.setAttribute("open", "");
    document.body.append(dialog);

    // When
    await press({ key: "Escape" });

    // Then
    expect(getButton("Lupe")!.getAttribute("aria-pressed")).toBe("true");

    // When: it is gone
    dialog.remove();
    await press({ key: "Escape" });

    // Then
    expect(getButton("Lupe")!.getAttribute("aria-pressed")).toBe("false");
  });

  it("leaves Esc to a file in the lightbox over it: that one closes, the magnifier on the page stays", async () => {
    // Given: the magnifier is on, and F opens the file of the sidebar in the lightbox
    await openDiaryTask(`${SCAN_SPREAD}&source=${PDF_SCAN_ID}`);
    await press({ key: "l", code: "KeyL" });
    await press({ key: "f", code: "KeyF" });
    const lightbox = document.querySelector<HTMLDialogElement>("dialog[open]")!;
    const escapeKeydown = new KeyboardEvent("keydown", {
      key: "Escape",
      code: "Escape",
      bubbles: true,
      cancelable: true,
    });

    // When
    await fire(lightbox.querySelector("h1")!, escapeKeydown);

    // Then: the key goes on to the browser, which closes the dialog by it
    expect(escapeKeydown.defaultPrevented).toBe(false);
    expect(getButton("Lupe")!.getAttribute("aria-pressed")).toBe("true");
  });

  it("says where someone came from typing up, and leads back to the diary entry there", async () => {
    // Given
    const { history } = await openDiaryTask(
      `${SCAN_SPREAD}&diaryEntry=${DIARY_ENTRY_REACHING_EDGE.id}&returnTo=transcription`,
    );

    // Then
    expect(getTaskPanel().textContent).toContain(
      "Du kommst vom Abtippen. Rück den Rahmen von T-02 · 2 zurecht, dein Text bleibt.",
    );
    expect(getTaskPanel().textContent).not.toContain("Dann das Tagebuch.");

    // When
    await click(getButton("Zurück zum Abtippen"));

    // Then
    expect(history.location.pathname).toBe(`/session/${SESSION_ID}/transcription`);
    expect(new URLSearchParams(history.location.search).get("diaryEntry")).toBe(DIARY_ENTRY_REACHING_EDGE.id);
  });

  it("keeps the task when another session is chosen in the bar", async () => {
    // Given
    const { history } = await openDiaryTask(SCAN_SPREAD);
    const otherSession = PROJECT.sessions[1]!;

    // When
    await click([...document.querySelectorAll("a")].find((link) => link.textContent.includes(otherSession.title)));

    // Then
    expect(history.location.pathname).toBe(`/session/${otherSession.id}/timeline/diary`);
  });
});

function getTimeline() {
  return document.querySelector('main section[aria-label="Zeitachse"]')!;
}
function getTaskPanel() {
  return document.querySelector('main section[aria-label="Arbeitsbereich"]')!;
}
/** A button by its name; a key shown on it does not count. */
function getButton(name: string) {
  return [...document.querySelectorAll("main button")].find(
    (button) =>
      button.getAttribute("aria-label") === name ||
      [...button.childNodes]
        .filter(({ nodeName }) => nodeName !== "KBD")
        .map(({ textContent }) => textContent)
        .join("") === name,
  );
}
/** “Abspielen” at the start of the bar above the tracks; its name ends with the key. */
function getPlayButton() {
  return [...document.querySelectorAll("main button")].find((button) => button.textContent.startsWith("Abspielen"));
}

function getDiaryPageLabelInputs() {
  return [...getPageNumberingSheet()!.querySelectorAll<HTMLInputElement>('input[type="text"]')];
}

function getPageNumberingSheet() {
  return document.querySelector<HTMLDialogElement>("dialog[popover]:has(table)");
}

/** A call of the main process that answers with a session's view, and remembers how it was called. */
function createViewCall(sessionView: SessionView = DIARY_VIEW) {
  return vi.fn(async (..._args: unknown[]) => sessionView);
}

function openDiaryTask(at: string, calls: Partial<Platform> = {}) {
  return openApp(at, PROJECT, { getSession: async () => DIARY_VIEW, ...calls });
}
