// @vitest-environment happy-dom
/**
 * Room “Zeitachse”, the task “Tagebuch”: counting on into the following scans from the sheet “Seitenzählung”, and the
 * help behind “Wie funktioniert das?”. The rest of the sheet is in `room-timeline-diary-tools.test.tsx`.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { PROJECT, SESSION_ID } from "../../../../../../src/renderer/gallery/fixtures/session-fixture.ts";
import {
  DIARY_VIEW,
  IMAGE_SCAN_ID,
  PDF_SCAN_ID,
} from "../../../../../../src/renderer/gallery/fixtures/timeline-diary-fixture.ts";
import { resetRoomStores, type Platform } from "../../../../../../src/renderer/platform/index.ts";
import type { SessionView } from "../../../../../../src/shared/api/index.ts";
import { PageNumberingSheet } from "../../../../../../src/renderer/rooms/timeline/tasks/diary/pageNumbering/PageNumberingSheet.tsx";
import { click, closeApps, openApp } from "../../../../shell/shell-app.tsx";
import { interact, mount } from "../../../../ui/ui-render.tsx";
import { standInForPlayersAndWebAudio } from "../../../../../stand-in-players.ts";

const DIARY_TASK = `/session/${SESSION_ID}/timeline/diary`;
/** The image scan T-01, which the PDF scan T-02 follows. */
const IMAGE_SCAN_PAGE = `${DIARY_TASK}?scan=${IMAGE_SCAN_ID}&scanPageIndex=0`;

// happy-dom cannot run pdf.js: every PDF page fails to draw, and the page says so in the picture's place.
vi.mock("pdfjs-dist", () => ({
  GlobalWorkerOptions: {},
  getDocument: () => ({ promise: Promise.reject(new TypeError("no pdf.js in tests")) }),
}));

/** Both diary scans from the same notebook: the PDF follows the image. */
const VIEW_WITH_ONE_NOTEBOOK = getViewWithNotebooks("notebook", "notebook");

describe("task “Tagebuch”: sheets", () => {
  beforeEach(() => standInForPlayersAndWebAudio());
  afterEach(() => {
    closeApps();
    resetRoomStores();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("takes the numbering over and counts on into the following scans of the notebook with one button", async () => {
    // Given
    const calls: string[] = [];
    const setScanPageNumbering = vi.fn(async (sourceId: string) => {
      calls.push(`setScanPageNumbering ${sourceId}`);
      return VIEW_WITH_ONE_NOTEBOOK;
    });
    const continueScanPageNumbering = vi.fn(async (sourceId: string) => {
      calls.push(`continueScanPageNumbering ${sourceId}`);
      return VIEW_WITH_ONE_NOTEBOOK;
    });
    await openDiaryTask(IMAGE_SCAN_PAGE, VIEW_WITH_ONE_NOTEBOOK, { setScanPageNumbering, continueScanPageNumbering });
    await click(getButton("Seitenzählung…"));

    // When
    await click(getButton("In den folgenden Scans weiterzählen"));

    // Then: first the numbering of this scan, then counting on from it; the sheet is gone
    expect(calls).toEqual([`setScanPageNumbering ${IMAGE_SCAN_ID}`, `continueScanPageNumbering ${IMAGE_SCAN_ID}`]);
    expect(getPageNumberingSheet()).toBeNull();
  });

  it.each`
    scenario                                 | at                                                     | sessionView
    ${"the last scan of the notebook"}       | ${`${DIARY_TASK}?scan=${PDF_SCAN_ID}&scanPageIndex=0`} | ${VIEW_WITH_ONE_NOTEBOOK}
    ${"a scan whose next is another device"} | ${IMAGE_SCAN_PAGE}                                     | ${getViewWithNotebooks("first", "second")}
    ${"a scan without device"}               | ${IMAGE_SCAN_PAGE}                                     | ${getViewWithNotebooks(null, null)}
  `("offers no counting on into following scans for $scenario", async ({ at, sessionView }) => {
    // Given
    await openDiaryTask(at, sessionView);

    // When
    await click(getButton("Seitenzählung…"));

    // Then
    expect(getPageNumberingSheet()).not.toBeNull();
    expect(getButton("In den folgenden Scans weiterzählen")).toBeUndefined();
  });

  it("explains the task behind “Wie funktioniert das?” and leads on to its section of the handbook", async () => {
    // Given
    const openCitationLink = vi.fn(async () => undefined);
    await openDiaryTask(IMAGE_SCAN_PAGE, DIARY_VIEW, { openCitationLink });
    const helpLink = getButton("Wie funktioniert das?")!;

    // Then: the link opens the sheet it names, which explains the task
    const help = document.getElementById(helpLink.getAttribute("commandfor")!)!;
    expect(helpLink.getAttribute("aria-haspopup")).toBe("dialog");
    expect(help.querySelector("h2")!.textContent).toBe("So ordnest du das Tagebuch ein");
    expect(help.textContent).toContain("Zieh um jeden Eintrag einen Rahmen");

    // When
    await click(
      [...help.querySelectorAll("button")].find((button) => button.textContent === "Im Handbuch weiterlesen")!,
    );

    // Then
    expect(openCitationLink).toHaveBeenCalledExactlyOnceWith(expect.stringContaining("#sec-tagebuch"));
  });
});

describe("sheet “Seitenzählung” on its own", () => {
  afterEach(() => vi.restoreAllMocks());

  it.each`
    button
    ${"Abbrechen"}
    ${"Übernehmen"}
  `("says once that it closed on “$button”, although the browser reports the closing as well", async ({ button }) => {
    // Given: a browser that reports closing a popover with `toggle`, as Chromium does
    vi.spyOn(HTMLElement.prototype, "showPopover").mockImplementation(() => {});
    vi.spyOn(HTMLElement.prototype, "togglePopover").mockImplementation(function (this: HTMLElement) {
      this.dispatchEvent(Object.assign(new Event("toggle"), { newState: "closed" }));
      return false;
    });
    const onClose = vi.fn();
    const scan = DIARY_VIEW.sources.find((source) => source.id === PDF_SCAN_ID)!;
    const scanPages = DIARY_VIEW.scanPages.filter((scanPage) => scanPage.sourceId === PDF_SCAN_ID);
    const sheet = await mount(
      <PageNumberingSheet
        scan={scan}
        scanPages={scanPages}
        link={document.body}
        hasFollowingScans={false}
        onChange={() => {}}
        onClose={onClose}
      />,
    );

    // When
    const shownButton = [...sheet.host.querySelectorAll("button")].find((element) => element.textContent === button)!;
    await interact(() => shownButton.click());

    // Then
    expect(onClose).toHaveBeenCalledOnce();
    sheet.unmount();
  });

  it("leaves the document without closing a popover that is no longer in it", async () => {
    // Given: a browser that refuses `togglePopover` on an element outside the page, as Chromium does
    vi.spyOn(HTMLElement.prototype, "showPopover").mockImplementation(() => {});
    const togglePopover = vi.spyOn(HTMLElement.prototype, "togglePopover").mockImplementation(function (
      this: HTMLElement,
    ) {
      if (!this.isConnected) throw new DOMException("Invalid on disconnected popover elements.", "InvalidStateError");
      return false;
    });
    const scan = DIARY_VIEW.sources.find((source) => source.id === PDF_SCAN_ID)!;
    const scanPages = DIARY_VIEW.scanPages.filter((scanPage) => scanPage.sourceId === PDF_SCAN_ID);
    const sheet = await mount(
      <PageNumberingSheet
        scan={scan}
        scanPages={scanPages}
        link={document.body}
        hasFollowingScans={false}
        onChange={() => {}}
        onClose={() => {}}
      />,
    );

    // When: the sheet is taken away while it is open (another scan, another task)
    sheet.unmount();

    // Then: no call reached the element after it left the page
    expect(togglePopover.mock.results.every((result) => result.type === "return")).toBe(true);
  });
});

/** The session with its two diary scans from the given notebooks (devices). */
function getViewWithNotebooks(imageNotebook: string | null, pdfNotebook: string | null): SessionView {
  return {
    ...DIARY_VIEW,
    sources: DIARY_VIEW.sources.map((source) =>
      source.id === IMAGE_SCAN_ID
        ? { ...source, deviceId: imageNotebook }
        : source.id === PDF_SCAN_ID
          ? { ...source, deviceId: pdfNotebook }
          : source,
    ),
  };
}

function getButton(name: string) {
  return [...document.querySelectorAll("main button")].find(
    (button) => button.getAttribute("aria-label") === name || button.textContent === name,
  );
}
function getPageNumberingSheet() {
  return document.querySelector<HTMLDialogElement>("dialog[popover]:has(table)");
}

function openDiaryTask(at: string, sessionView: SessionView, calls: Partial<Platform> = {}) {
  return openApp(at, PROJECT, { getSession: async () => sessionView, ...calls });
}
