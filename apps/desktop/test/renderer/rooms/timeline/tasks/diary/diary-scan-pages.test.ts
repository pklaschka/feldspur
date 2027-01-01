/**
 * What the task “Tagebuch” shows, worked out from the session's view
 * (`apps/desktop/src/renderer/rooms/timeline/model/diary/scanPages.ts`, `diaryProgress.ts`): scans with their scan pages,
 * the place an address names; and the frames of a scan page (`src/renderer/session/scan`).
 */
import { describe, expect, it } from "vite-plus/test";
import {
  CONTEXT_DIARY_ENTRY_ON_SCAN_SPREAD,
  DIARY_ENTRY_REACHING_EDGE,
  DIARY_ENTRY_WITHOUT_SCAN,
  DIARY_VIEW,
  DIARY_VIEW_WITH_DIARY_ENTRY_WITHOUT_SCAN,
  FIRST_DIARY_ENTRY_ON_SCAN_SPREAD,
  IMAGE_SCAN_ID,
  PDF_SCAN_ID,
} from "../../../../../../src/renderer/gallery/fixtures/timeline-diary-fixture.ts";
import { SESSION_VIEW } from "../../../../../../src/renderer/gallery/fixtures/session-fixture.ts";
import { countOpenScanPages } from "../../../../../../src/renderer/rooms/timeline/model/diary/diaryProgress.ts";
import {
  findDiaryPlace,
  findNeighbourScanPage,
  getDiaryEntriesAtPlace,
  getMarginNoteTargets,
  getScanGroups,
  hasFollowingScansOfDevice,
} from "../../../../../../src/renderer/rooms/timeline/model/diary/scanPages.ts";
import {
  getDiaryEntryFrameFlagText,
  getDiaryEntryFramesOnScanPage,
} from "../../../../../../src/renderer/model/diaryEntryFrames/diaryEntryFramesOnScanPage.ts";

describe("scan pages of a session", () => {
  it("counts the scan pages that are still open", () => {
    expect(countOpenScanPages(DIARY_VIEW)).toBe(3);
    expect(countOpenScanPages(SESSION_VIEW)).toBe(0);
  });

  it("groups the scan pages by their scan", () => {
    expect(
      getScanGroups(DIARY_VIEW).map((scanGroup) => [
        scanGroup.scan.label,
        scanGroup.scanPages.map((scanPage) => scanPage.diaryPageLabel),
      ]),
    ).toEqual([
      ["T-01", ["1"]],
      ["T-02", ["2–3", "4–5", "6–7", "8", "A1"]],
    ]);
  });

  it.each`
    search                                          | place
    ${{}}                                           | ${`${PDF_SCAN_ID}#2`}
    ${{ scan: PDF_SCAN_ID, scanPageIndex: 4 }}      | ${`${PDF_SCAN_ID}#4`}
    ${{ scan: IMAGE_SCAN_ID }}                      | ${`${IMAGE_SCAN_ID}#0`}
    ${{ diaryEntry: DIARY_ENTRY_REACHING_EDGE.id }} | ${`${PDF_SCAN_ID}#0`}
    ${{ scan: "gone", scanPageIndex: 1 }}           | ${`${PDF_SCAN_ID}#2`}
    ${{ diaryEntry: DIARY_ENTRY_WITHOUT_SCAN.id }}  | ${"withoutScan"}
  `("shows $place for the address $search", ({ search, place }) => {
    expect(getPlaceName(findDiaryPlace(DIARY_VIEW_WITH_DIARY_ENTRY_WITHOUT_SCAN, search))).toBe(place);
  });

  it("names where a scan page stands in its scan", () => {
    expect(findDiaryPlace(DIARY_VIEW, { scan: PDF_SCAN_ID, scanPageIndex: 1 })).toMatchObject({
      numberInScan: 2,
      scanPageCount: 5,
    });
  });

  it("shows the first scan page when none is open, and nothing in a session without a diary", () => {
    // Given: every scan page is sorted
    const sortedView = {
      ...DIARY_VIEW,
      scanPages: DIARY_VIEW.scanPages.map((scanPage) => ({ ...scanPage, state: "done" as const })),
    };

    // Then
    expect(getPlaceName(findDiaryPlace(sortedView, {}))).toBe(`${IMAGE_SCAN_ID}#0`);
    expect(findDiaryPlace({ ...SESSION_VIEW, diaryEntries: [] }, {})).toBeNull();
  });

  it("moves from scan page to scan page across the scans and stops at both ends", () => {
    // Given
    const [firstScanPage, secondScanPage] = DIARY_VIEW.scanPages;
    const lastScanPage = DIARY_VIEW.scanPages.at(-1)!;

    // Then
    expect(findNeighbourScanPage(DIARY_VIEW, firstScanPage!, "next")).toBe(secondScanPage);
    expect(findNeighbourScanPage(DIARY_VIEW, firstScanPage!, "previous")).toBeNull();
    expect(findNeighbourScanPage(DIARY_VIEW, lastScanPage, "next")).toBeNull();
  });
});

describe("diary entries and frames of a place", () => {
  const scanSpreadPlace = findDiaryPlace(DIARY_VIEW, { scan: PDF_SCAN_ID, scanPageIndex: 0 })!;

  it("lists the diary entries of a scan page in reading order, and those without a scan in their own place", () => {
    expect(getDiaryEntriesAtPlace(DIARY_VIEW, scanSpreadPlace).map((diaryEntry) => diaryEntry.label)).toEqual([
      "T-02 · 1",
      "K 2",
      "T-02 · 2",
    ]);
    expect(getDiaryEntriesAtPlace(DIARY_VIEW_WITH_DIARY_ENTRY_WITHOUT_SCAN, { kind: "withoutScan" })).toEqual([
      DIARY_ENTRY_WITHOUT_SCAN,
    ]);
  });

  it("marks the frame after which it is asked whether the diary entry goes on", () => {
    // Given
    if (scanSpreadPlace.kind !== "scanPage") throw new TypeError("expected a scan page");

    // When
    const frames = getDiaryEntryFramesOnScanPage(
      getDiaryEntriesAtPlace(DIARY_VIEW, scanSpreadPlace),
      scanSpreadPlace.scanPage,
    );

    // Then
    expect(frames.map((frame) => [frame.diaryEntry.label, frame.isContinuationAsked])).toEqual([
      ["T-02 · 1", false],
      ["K 2", false],
      ["T-02 · 2", true],
    ]);
    expect(frames.every((frame) => frame.continuedOnDiaryPageLabel === undefined)).toBe(true);
  });

  it("names the diary page a diary entry goes on on once it has a frame there", () => {
    // Given: the entry that reaches the edge got a second frame on the next scan page
    if (scanSpreadPlace.kind !== "scanPage") throw new TypeError("expected a scan page");
    const continuedDiaryEntry = {
      ...DIARY_ENTRY_REACHING_EDGE,
      continuation: null,
      frames: [
        ...DIARY_ENTRY_REACHING_EDGE.frames,
        {
          sourceId: PDF_SCAN_ID,
          scanPageIndex: 1,
          diaryPageNumber: null,
          diaryPageLabel: "4",
          x: 0.1,
          y: 0,
          width: 0.4,
          height: 0.2,
        },
      ],
    };

    // When
    const [frame] = getDiaryEntryFramesOnScanPage([continuedDiaryEntry], scanSpreadPlace.scanPage);

    // Then
    expect(frame).toMatchObject({ frameIndex: 0, continuedOnDiaryPageLabel: "4", isContinuationAsked: false });
  });

  it("offers every other diary entry with a time as the diary entry a margin note hangs on, those of the place first", () => {
    // When
    const targets = getMarginNoteTargets(
      DIARY_VIEW,
      DIARY_ENTRY_REACHING_EDGE,
      getDiaryEntriesAtPlace(DIARY_VIEW, scanSpreadPlace),
    );

    // Then
    expect(targets.map((target) => target.label)).toEqual(["T-02 · 1", "T-01 · 1", "T-02 · 3"]);
  });

  it("writes the diary entry's number on its scan onto the flag of a frame, for context the whole label", () => {
    expect(getDiaryEntryFrameFlagText(FIRST_DIARY_ENTRY_ON_SCAN_SPREAD)).toBe("1");
    expect(getDiaryEntryFrameFlagText(CONTEXT_DIARY_ENTRY_ON_SCAN_SPREAD)).toBe("K 2");
  });

  it("counts a scan as following when the list shows it later, whatever its short label says as text", () => {
    // Given: the image scan is labelled so that it would come before the PDF as text, but is listed after it
    const [imageScan, pdfScan] = [IMAGE_SCAN_ID, PDF_SCAN_ID].map((scanId) =>
      DIARY_VIEW.sources.find((source) => source.id === scanId)!,
    );
    const sameDevice = { deviceId: "diary-device" };
    const view = {
      ...DIARY_VIEW,
      sources: DIARY_VIEW.sources.map((source) =>
        source.id === IMAGE_SCAN_ID
          ? { ...source, ...sameDevice, label: "T-100" }
          : source.id === PDF_SCAN_ID
            ? { ...source, ...sameDevice, label: "T-99" }
            : source,
      ),
      scanPages: [
        ...DIARY_VIEW.scanPages.filter((scanPage) => scanPage.sourceId === PDF_SCAN_ID),
        ...DIARY_VIEW.scanPages.filter((scanPage) => scanPage.sourceId === IMAGE_SCAN_ID),
      ],
    };

    // Then
    expect(hasFollowingScansOfDevice(view, { ...pdfScan!, ...sameDevice, label: "T-99" })).toBe(true);
    expect(hasFollowingScansOfDevice(view, { ...imageScan!, ...sameDevice, label: "T-100" })).toBe(false);
  });
});

/** The scan page a place shows, as “<scan>#<scan page index>”; “Ohne Scan” or nothing otherwise. */
function getPlaceName(place: ReturnType<typeof findDiaryPlace>): string | null {
  if (place === null) return null;
  return place.kind === "scanPage" ? `${place.scanPage.sourceId}#${place.scanPage.scanPageIndex}` : "withoutScan";
}
