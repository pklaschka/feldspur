/**
 * Moving and resizing the frame of a diary entry
 * (`apps/desktop/src/renderer/rooms/timeline/tasks/diary/diaryEntryFrames/diaryEntryFrameEdit.ts`) and turning it with its page
 * (`apps/desktop/src/renderer/session/scan/diaryEntryFrameBox.ts`): pure calculation in fractions of the page.
 */
import { describe, expect, it } from "vite-plus/test";
import {
  editDiaryEntryFrameBox,
  getContinuationDiaryEntryFrameBox,
  getExtraDiaryEntryFrameBox,
  getDiaryEntryFrameBoxBetween,
  isDiaryEntryFrameBoxLargeEnough,
  isSameDiaryEntryFrameBox,
  MIN_DIARY_ENTRY_FRAME_SIZE,
  nudgeDiaryEntryFrameBox,
} from "../../../../../../src/renderer/rooms/timeline/tasks/diary/diaryEntryFrames/diaryEntryFrameEdit.ts";
import {
  getFileDiaryEntryFrameBox,
  getShownDiaryEntryFrameBox,
  type DiaryEntryFrameBox,
} from "../../../../../../src/renderer/session/scan/diaryEntryFrameBox.ts";
import { isDiaryEntryFrameNudgeKey } from "../../../../../../src/renderer/session/scan/diaryEntryFrameEditModes.ts";

const BOX: DiaryEntryFrameBox = { x: 0.2, y: 0.3, width: 0.4, height: 0.2 };

describe("editing a frame", () => {
  it.each`
    mode      | deltaX  | deltaY  | expected
    ${"move"} | ${0.1}  | ${0.1}  | ${{ x: 0.3, y: 0.4, width: 0.4, height: 0.2 }}
    ${"move"} | ${0.9}  | ${-0.9} | ${{ x: 0.6, y: 0, width: 0.4, height: 0.2 }}
    ${"e"}    | ${0.1}  | ${0.5}  | ${{ x: 0.2, y: 0.3, width: 0.5, height: 0.2 }}
    ${"e"}    | ${0.9}  | ${0}    | ${{ x: 0.2, y: 0.3, width: 0.8, height: 0.2 }}
    ${"w"}    | ${-0.1} | ${0}    | ${{ x: 0.1, y: 0.3, width: 0.5, height: 0.2 }}
    ${"n"}    | ${0}    | ${-0.5} | ${{ x: 0.2, y: 0, width: 0.4, height: 0.5 }}
    ${"s"}    | ${0}    | ${0.1}  | ${{ x: 0.2, y: 0.3, width: 0.4, height: 0.3 }}
    ${"se"}   | ${0.1}  | ${0.1}  | ${{ x: 0.2, y: 0.3, width: 0.5, height: 0.3 }}
    ${"nw"}   | ${0.1}  | ${0.1}  | ${{ x: 0.3, y: 0.4, width: 0.3, height: 0.1 }}
  `("$mode by $deltaX, $deltaY stays on the scan page", ({ mode, deltaX, deltaY, expected }) => {
    expect(getRoundedBox(editDiaryEntryFrameBox(BOX, mode, deltaX, deltaY))).toEqual(expected);
  });

  it("never lets a frame get smaller than the smallest one", () => {
    // When: the right edge is dragged far past the left one, the bottom edge past the top one
    const squeezedBox = editDiaryEntryFrameBox(BOX, "se", -0.9, -0.9);

    // Then
    expect(squeezedBox.width).toBeCloseTo(MIN_DIARY_ENTRY_FRAME_SIZE);
    expect(squeezedBox.height).toBeCloseTo(MIN_DIARY_ENTRY_FRAME_SIZE);
    expect(squeezedBox.x).toBe(BOX.x);
  });
});

describe("arrow keys on a frame", () => {
  it.each`
    key             | isResizing | expected
    ${"ArrowRight"} | ${false}   | ${{ x: 0.205, y: 0.3, width: 0.4, height: 0.2 }}
    ${"ArrowUp"}    | ${false}   | ${{ x: 0.2, y: 0.295, width: 0.4, height: 0.2 }}
    ${"ArrowRight"} | ${true}    | ${{ x: 0.2, y: 0.3, width: 0.405, height: 0.2 }}
    ${"ArrowLeft"}  | ${true}    | ${{ x: 0.2, y: 0.3, width: 0.395, height: 0.2 }}
    ${"ArrowDown"}  | ${true}    | ${{ x: 0.2, y: 0.3, width: 0.4, height: 0.205 }}
  `("$key (resizing: $isResizing) gives $expected", ({ key, isResizing, expected }) => {
    expect(getRoundedBox(nudgeDiaryEntryFrameBox(BOX, key, isResizing))).toEqual(expected);
  });

  it("knows the arrow keys from every other key", () => {
    expect(isDiaryEntryFrameNudgeKey("ArrowLeft")).toBe(true);
    expect(isDiaryEntryFrameNudgeKey("Delete")).toBe(false);
  });
});

describe("drawing a frame", () => {
  it("spans the frame between two corners, whichever way it was drawn, and cuts it at the scan page's edge", () => {
    expect(getRoundedBox(getDiaryEntryFrameBoxBetween({ x: 0.6, y: 0.5 }, { x: 0.2, y: 1.4 }))).toEqual({
      x: 0.2,
      y: 0.5,
      width: 0.4,
      height: 0.5,
    });
  });

  it("takes a frame smaller than the smallest one for a click", () => {
    expect(isDiaryEntryFrameBoxLargeEnough({ x: 0.1, y: 0.1, width: 0.005, height: 0.3 })).toBe(false);
    expect(isDiaryEntryFrameBoxLargeEnough(BOX)).toBe(true);
  });

  it("takes two frames that differ by rounding noise for the same", () => {
    expect(isSameDiaryEntryFrameBox(BOX, { ...BOX, x: BOX.x + 0.00001 })).toBe(true);
    expect(isSameDiaryEntryFrameBox(BOX, { ...BOX, x: BOX.x + 0.01 })).toBe(false);
  });
});

describe("a frame on a scan page shown turned", () => {
  it.each`
    rotationDegrees | shown
    ${0}            | ${{ x: 0.2, y: 0.3, width: 0.4, height: 0.2 }}
    ${90}           | ${{ x: 0.5, y: 0.2, width: 0.2, height: 0.4 }}
    ${180}          | ${{ x: 0.4, y: 0.5, width: 0.4, height: 0.2 }}
    ${270}          | ${{ x: 0.3, y: 0.4, width: 0.2, height: 0.4 }}
  `("turned by $rotationDegrees degrees lies at $shown, and reads back as stored", ({ rotationDegrees, shown }) => {
    // When
    const shownDiaryEntryFrameBox = getShownDiaryEntryFrameBox(BOX, rotationDegrees);

    // Then
    expect(getRoundedBox(shownDiaryEntryFrameBox)).toEqual(shown);
    expect(getRoundedBox(getFileDiaryEntryFrameBox(shownDiaryEntryFrameBox, rotationDegrees))).toEqual(BOX);
  });
});

describe("continuing a diary entry on the next scan page", () => {
  const UPRIGHT_SCAN_PAGE = { rotationDegrees: 0, isScanSpread: false } as const;
  const UPRIGHT_SCAN_SPREAD = { rotationDegrees: 0, isScanSpread: true } as const;

  it.each`
    case                                                         | lastBox                                         | lastScanPage           | nextScanPage           | expected
    ${"scan page to scan page: same column"}                     | ${{ x: 0.2, y: 0.5, width: 0.6, height: 0.5 }}  | ${UPRIGHT_SCAN_PAGE}   | ${UPRIGHT_SCAN_PAGE}   | ${{ x: 0.2, y: 0, width: 0.6, height: 0.25 }}
    ${"right diary page of a scan spread to a single scan page"} | ${{ x: 0.6, y: 0.5, width: 0.35, height: 0.5 }} | ${UPRIGHT_SCAN_SPREAD} | ${UPRIGHT_SCAN_PAGE}   | ${{ x: 0.2, y: 0, width: 0.7, height: 0.25 }}
    ${"scan spread to scan spread: the left diary page"}         | ${{ x: 0.6, y: 0.5, width: 0.35, height: 0.5 }} | ${UPRIGHT_SCAN_SPREAD} | ${UPRIGHT_SCAN_SPREAD} | ${{ x: 0.1, y: 0, width: 0.35, height: 0.25 }}
    ${"scan page to scan spread: half as wide"}                  | ${{ x: 0.2, y: 0.5, width: 0.6, height: 0.5 }}  | ${UPRIGHT_SCAN_PAGE}   | ${UPRIGHT_SCAN_SPREAD} | ${{ x: 0.1, y: 0, width: 0.3, height: 0.25 }}
  `("$case", ({ lastBox, lastScanPage, nextScanPage, expected }) => {
    expect(getRoundedBox(getContinuationDiaryEntryFrameBox(lastBox, lastScanPage, nextScanPage))).toEqual(expected);
  });

  it("lies at the top of the scan page as shown, whatever way the next scan page is turned", () => {
    for (const rotationDegrees of [0, 90, 180, 270] as const) {
      const fileDiaryEntryFrameBox = getContinuationDiaryEntryFrameBox(BOX, UPRIGHT_SCAN_PAGE, {
        rotationDegrees,
        isScanSpread: false,
      });
      expect(getRoundedBox(getShownDiaryEntryFrameBox(fileDiaryEntryFrameBox, rotationDegrees))).toEqual({
        x: 0.2,
        y: 0,
        width: 0.4,
        height: 0.25,
      });
    }
  });
});

describe("a further frame put in with the keyboard", () => {
  it.each`
    case                                                        | lastBox                                         | scanPage                                       | expected
    ${"left diary page of a scan spread: the right diary page"} | ${{ x: 0.1, y: 0.2, width: 0.3, height: 0.2 }}  | ${{ rotationDegrees: 0, isScanSpread: true }}  | ${{ x: 0.6, y: 0.2, width: 0.3, height: 0.2 }}
    ${"right diary page of a scan spread: the left diary page"} | ${{ x: 0.6, y: 0.5, width: 0.35, height: 0.3 }} | ${{ rotationDegrees: 0, isScanSpread: true }}  | ${{ x: 0.1, y: 0.5, width: 0.35, height: 0.3 }}
    ${"single scan page: below the frame"}                      | ${{ x: 0.2, y: 0.1, width: 0.6, height: 0.3 }}  | ${{ rotationDegrees: 0, isScanSpread: false }} | ${{ x: 0.2, y: 0.42, width: 0.6, height: 0.3 }}
    ${"single scan page, no room below: at the top"}            | ${{ x: 0.2, y: 0.6, width: 0.6, height: 0.39 }} | ${{ rotationDegrees: 0, isScanSpread: false }} | ${{ x: 0.2, y: 0.02, width: 0.6, height: 0.39 }}
    ${"frame as high as the scan page: fits"}                   | ${{ x: 0.2, y: 0, width: 0.6, height: 1 }}      | ${{ rotationDegrees: 0, isScanSpread: false }} | ${{ x: 0.2, y: 0.02, width: 0.6, height: 0.98 }}
  `("$case", ({ lastBox, scanPage, expected }) => {
    expect(getRoundedBox(getExtraDiaryEntryFrameBox(lastBox, scanPage))).toEqual(expected);
  });

  it("lies on the other page as shown on a double page turned by 90 degrees", () => {
    const shownDiaryEntryFrameBox = { x: 0.1, y: 0.2, width: 0.3, height: 0.2 };
    const fileDiaryEntryFrameBox = getExtraDiaryEntryFrameBox(getFileDiaryEntryFrameBox(shownDiaryEntryFrameBox, 90), {
      rotationDegrees: 90,
      isScanSpread: true,
    });
    expect(getRoundedBox(getShownDiaryEntryFrameBox(fileDiaryEntryFrameBox, 90))).toEqual({
      x: 0.6,
      y: 0.2,
      width: 0.3,
      height: 0.2,
    });
  });
});

/** The box with every value rounded to a tenth of a percent of the page, so sums of fractions compare exactly. */
function getRoundedBox(box: DiaryEntryFrameBox) {
  return Object.fromEntries(Object.entries(box).map(([side, value]) => [side, Math.round(value * 1000) / 1000]));
}
