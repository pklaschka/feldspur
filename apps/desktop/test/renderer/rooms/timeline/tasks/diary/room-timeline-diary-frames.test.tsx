// @vitest-environment happy-dom
/**
 * Room “Zeitachse”, the task “Tagebuch”: frames on a scan page with the pointer, and an entry with a further frame on
 * the same scan page (“Weiteren Rahmen ziehen”, Zuri 20.12.2026). Drawing a frame for a new entry and the keys on a
 * flag are in `room-timeline-diary.test.tsx`.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { PROJECT, SESSION_ID } from "../../../../../../src/renderer/gallery/fixtures/session-fixture.ts";
import {
  DIARY_VIEW,
  FIRST_DIARY_ENTRY_ON_SCAN_SPREAD,
  PDF_SCAN_ID,
} from "../../../../../../src/renderer/gallery/fixtures/timeline-diary-fixture.ts";
import { resetRoomStores, type Platform } from "../../../../../../src/renderer/platform/index.ts";
import type { SessionView } from "../../../../../../src/shared/api/index.ts";
import { click, closeApps, fire, openApp, press } from "../../../../shell/shell-app.tsx";
import { standInForPlayersAndWebAudio } from "../../../../../stand-in-players.ts";

// happy-dom cannot run pdf.js: every PDF page fails to draw, and the page says so in the picture's place.
vi.mock("pdfjs-dist", () => ({
  GlobalWorkerOptions: {},
  getDocument: () => ({ promise: Promise.reject(new TypeError("no pdf.js in tests")) }),
}));

const SCAN_SPREAD_WITH_FIRST_DIARY_ENTRY = `/session/${SESSION_ID}/timeline/diary?scan=${PDF_SCAN_ID}&scanPageIndex=0&diaryEntry=${FIRST_DIARY_ENTRY_ON_SCAN_SPREAD.id}`;

/** The view after a further frame of the first entry: it lies on the right page of the double page. */
const VIEW_WITH_EXTRA_FRAME: SessionView = {
  ...DIARY_VIEW,
  diaryEntries: DIARY_VIEW.diaryEntries.map((diaryEntry) =>
    diaryEntry.id === FIRST_DIARY_ENTRY_ON_SCAN_SPREAD.id
      ? {
          ...diaryEntry,
          frames: [
            ...diaryEntry.frames,
            { ...diaryEntry.frames[0]!, x: 0.6, y: 0.1, width: 0.3, height: 0.2, diaryPageLabel: "3" },
          ],
        }
      : diaryEntry,
  ),
};

describe("task “Tagebuch”, frames", () => {
  beforeEach(() => standInForPlayersAndWebAudio());
  afterEach(() => {
    closeApps();
    resetRoomStores();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("resizes a frame by dragging the handle at its corner, and moves it by dragging its flag", async () => {
    // Given
    const moveDiaryEntryFrame = vi.fn(async (..._args: unknown[]) => DIARY_VIEW);
    await openDiaryTask({ moveDiaryEntryFrame });
    const frameKey = `${FIRST_DIARY_ENTRY_ON_SCAN_SPREAD.id}#0`;
    const [frame] = FIRST_DIARY_ENTRY_ON_SCAN_SPREAD.frames;
    const getGrip = (editMode: string) =>
      getTaskPanel().querySelector(`[data-frame-key="${frameKey}"][data-frame-edit="${editMode}"]`)!;

    // When: the lower right corner is dragged a tenth to the right and down
    await dragOnScanPage(getGrip("se"), [0.466, 0.337], [0.566, 0.437]);

    // Then: the frame keeps its upper left corner and grows
    expect(moveDiaryEntryFrame).toHaveBeenLastCalledWith(FIRST_DIARY_ENTRY_ON_SCAN_SPREAD.id, 0, {
      scanPageIndex: 0,
      x: expect.closeTo(frame!.x),
      y: expect.closeTo(frame!.y),
      width: expect.closeTo(frame!.width + 0.1),
      height: expect.closeTo(frame!.height + 0.1),
    });

    // When: the flag is dragged a tenth to the left
    await dragOnScanPage(getGrip("move"), [0.07, 0.13], [0.03, 0.13]);

    // Then: the frame moves, as far as the edge of the page lets it, and keeps its size
    expect(moveDiaryEntryFrame).toHaveBeenLastCalledWith(FIRST_DIARY_ENTRY_ON_SCAN_SPREAD.id, 0, {
      scanPageIndex: 0,
      x: expect.closeTo(frame!.x - 0.04),
      y: expect.closeTo(frame!.y),
      width: expect.closeTo(frame!.width),
      height: expect.closeTo(frame!.height),
    });
  });

  it("gives the selected diary entry a further frame on the same scan page after “Weiteren Rahmen ziehen”", async () => {
    // Given
    const addDiaryEntryFrame = vi.fn(async (..._args: unknown[]) => VIEW_WITH_EXTRA_FRAME);
    const createDiaryEntry = vi.fn();
    const { history } = await openDiaryTask({ addDiaryEntryFrame, createDiaryEntry });

    // When
    await click(getExtraFrameLink()!);

    // Then: the scan page says what the next frame does, and the link shows it is on
    expect(getExtraFrameInstruction()!.textContent).toContain("für T-02 · 1. Esc bricht ab.");
    expect(getExtraFrameLink()!.getAttribute("aria-pressed")).toBe("true");

    // When: a frame is drawn on the right page
    const createPointerEvent = (eventType: string, clientX: number, clientY: number) =>
      new PointerEvent(eventType, { bubbles: true, button: 0, pointerId: 1, clientX, clientY });
    await fire(getScanPagePicture(), createPointerEvent("pointerdown", 0.6, 0.1));
    await fire(getScanPagePicture(), createPointerEvent("pointermove", 0.9, 0.3));
    // Then: while it is drawn, its flag carries the entry's number
    expect(getScanPagePicture().querySelector("span > b")!.textContent).toBe("1");
    await fire(getScanPagePicture(), createPointerEvent("pointerup", 0.9, 0.3));

    // Then: it is a frame of that entry, not a new entry, and the entry stays selected
    expect(createDiaryEntry).not.toHaveBeenCalled();
    expect(addDiaryEntryFrame).toHaveBeenCalledExactlyOnceWith(FIRST_DIARY_ENTRY_ON_SCAN_SPREAD.id, PDF_SCAN_ID, {
      scanPageIndex: 0,
      x: expect.closeTo(0.6),
      y: expect.closeTo(0.1),
      width: expect.closeTo(0.3),
      height: expect.closeTo(0.2),
    });
    expect(history.location.search).toContain(`diaryEntry=${FIRST_DIARY_ENTRY_ON_SCAN_SPREAD.id}`);
    expect(
      getTaskPanel().querySelector(`button[data-frame-key="${FIRST_DIARY_ENTRY_ON_SCAN_SPREAD.id}#1"]`)!.textContent,
    ).toBe("1");
    // And: one frame per click, the next one is a new entry again
    expect(getExtraFrameInstruction()).toBeUndefined();
  });

  it("breaks “Weiteren Rahmen ziehen” off with Esc and with “Abbrechen”", async () => {
    // Given
    await openDiaryTask();
    await click(getExtraFrameLink()!);

    // When
    await press({ key: "Escape" });

    // Then
    expect(getExtraFrameInstruction()).toBeUndefined();
    expect(getExtraFrameLink()!.getAttribute("aria-pressed")).toBe("false");

    // When: on again, then “Abbrechen”
    await click(getExtraFrameLink()!);
    await click(getButtonIn(getExtraFrameInstruction()!, "Abbrechen")!);

    // Then
    expect(getExtraFrameInstruction()).toBeUndefined();
  });

  it("puts a further frame in with the keyboard: on the other page of a double page, as large as the diary entry's frame", async () => {
    // Given
    const addDiaryEntryFrame = vi.fn(async (..._args: unknown[]) => VIEW_WITH_EXTRA_FRAME);
    await openDiaryTask({ addDiaryEntryFrame });
    const [frame] = FIRST_DIARY_ENTRY_ON_SCAN_SPREAD.frames;
    await click(getExtraFrameLink()!);

    // When
    await click(getButtonIn(getExtraFrameInstruction()!, "Rahmen einsetzen")!);

    // Then
    expect(addDiaryEntryFrame).toHaveBeenCalledExactlyOnceWith(FIRST_DIARY_ENTRY_ON_SCAN_SPREAD.id, PDF_SCAN_ID, {
      scanPageIndex: 0,
      x: expect.closeTo(frame!.x + 0.5),
      y: expect.closeTo(frame!.y),
      width: expect.closeTo(frame!.width),
      height: expect.closeTo(frame!.height),
    });
  });
});

function getExtraFrameLink() {
  return getButtonIn(getDiaryEntryCard(), "Weiteren Rahmen ziehen");
}

function getDiaryEntryCard() {
  return getTaskPanel().querySelector("section[aria-labelledby] article");
}

function getTaskPanel() {
  return document.querySelector('main section[aria-label="Arbeitsbereich"]')!;
}

function getButtonIn(container: Element | null, name: string) {
  return [...(container?.querySelectorAll("button") ?? [])].find((button) => button.textContent === name);
}

function getExtraFrameInstruction() {
  return [...getTaskPanel().querySelectorAll("p")].find((paragraph) =>
    paragraph.textContent.startsWith("Zieh auf dem Scan einen weiteren Rahmen"),
  );
}

async function dragOnScanPage(target: Element, from: [number, number], to: [number, number]) {
  const createPointerEvent = (eventType: string, [clientX, clientY]: [number, number]) =>
    new PointerEvent(eventType, { bubbles: true, button: 0, pointerId: 1, clientX, clientY });
  await fire(target, createPointerEvent("pointerdown", from));
  await fire(getScanPagePicture(), createPointerEvent("pointermove", to));
  await fire(getScanPagePicture(), createPointerEvent("pointerup", to));
}

// happy-dom lays nothing out: the page measures 0 × 0 and counts as 1 × 1, so client coordinates are fractions.
function getScanPagePicture() {
  return getTaskPanel().querySelector<HTMLElement>("[data-side] > div > div")!;
}

function openDiaryTask(calls: Partial<Platform> = {}) {
  return openApp(SCAN_SPREAD_WITH_FIRST_DIARY_ENTRY, PROJECT, { getSession: async () => DIARY_VIEW, ...calls });
}
