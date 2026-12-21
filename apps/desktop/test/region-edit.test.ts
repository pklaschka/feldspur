/**
 * Moving and resizing the frame of a diary entry (`apps/desktop/src/renderer/rooms/timeline/diary/regionEdit.ts`):
 * pure calculation in fractions of the page.
 */
import { describe, expect, it } from "vite-plus/test";
import {
  editRegionBox,
  getContinuationRegionBox,
  getExtraRegionBox,
  getFileRegionBox,
  getRegionBoxBetween,
  getShownRegionBox,
  isRegionBoxLargeEnough,
  isRegionNudgeKey,
  isSameRegionBox,
  MIN_REGION_SIZE,
  nudgeRegionBox,
  type RegionBox,
} from "../src/renderer/rooms/timeline/diary/regionEdit.ts";

const BOX: RegionBox = { x: 0.2, y: 0.3, width: 0.4, height: 0.2 };

/** The box with every value rounded to a tenth of a percent of the page, so sums of fractions compare exactly. */
const getRoundedBox = (box: RegionBox) =>
  Object.fromEntries(Object.entries(box).map(([side, value]) => [side, Math.round(value * 1000) / 1000]));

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
  `("$mode by $deltaX, $deltaY stays on the page", ({ mode, deltaX, deltaY, expected }) => {
    expect(getRoundedBox(editRegionBox(BOX, mode, deltaX, deltaY))).toEqual(expected);
  });

  it("never lets a frame get smaller than the smallest one", () => {
    // When: the right edge is dragged far past the left one, the bottom edge past the top one
    const squeezedBox = editRegionBox(BOX, "se", -0.9, -0.9);

    // Then
    expect(squeezedBox.width).toBeCloseTo(MIN_REGION_SIZE);
    expect(squeezedBox.height).toBeCloseTo(MIN_REGION_SIZE);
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
    expect(getRoundedBox(nudgeRegionBox(BOX, key, isResizing))).toEqual(expected);
  });

  it("knows the arrow keys from every other key", () => {
    expect(isRegionNudgeKey("ArrowLeft")).toBe(true);
    expect(isRegionNudgeKey("Delete")).toBe(false);
  });
});

describe("drawing a frame", () => {
  it("spans the frame between two corners, whichever way it was drawn, and cuts it at the page's edge", () => {
    expect(getRoundedBox(getRegionBoxBetween({ x: 0.6, y: 0.5 }, { x: 0.2, y: 1.4 }))).toEqual({
      x: 0.2,
      y: 0.5,
      width: 0.4,
      height: 0.5,
    });
  });

  it("takes a frame smaller than the smallest one for a click", () => {
    expect(isRegionBoxLargeEnough({ x: 0.1, y: 0.1, width: 0.005, height: 0.3 })).toBe(false);
    expect(isRegionBoxLargeEnough(BOX)).toBe(true);
  });

  it("takes two frames that differ by rounding noise for the same", () => {
    expect(isSameRegionBox(BOX, { ...BOX, x: BOX.x + 0.00001 })).toBe(true);
    expect(isSameRegionBox(BOX, { ...BOX, x: BOX.x + 0.01 })).toBe(false);
  });
});

describe("a frame on a page shown turned", () => {
  it.each`
    pageRotationQuarterTurnsCW | shown
    ${0}                       | ${{ x: 0.2, y: 0.3, width: 0.4, height: 0.2 }}
    ${1}                       | ${{ x: 0.5, y: 0.2, width: 0.2, height: 0.4 }}
    ${2}                       | ${{ x: 0.4, y: 0.5, width: 0.4, height: 0.2 }}
    ${3}                       | ${{ x: 0.3, y: 0.4, width: 0.2, height: 0.4 }}
  `(
    "after $pageRotationQuarterTurnsCW quarter turns lies at $shown, and reads back as stored",
    ({ pageRotationQuarterTurnsCW, shown }) => {
      // When
      const shownBox = getShownRegionBox(BOX, pageRotationQuarterTurnsCW);

      // Then
      expect(getRoundedBox(shownBox)).toEqual(shown);
      expect(getRoundedBox(getFileRegionBox(shownBox, pageRotationQuarterTurnsCW))).toEqual(BOX);
    },
  );
});

describe("continuing an entry on the next scan page", () => {
  const UPRIGHT_PAGE = { pageRotationQuarterTurnsCW: 0, isSpread: false };
  const UPRIGHT_SPREAD = { pageRotationQuarterTurnsCW: 0, isSpread: true };

  it.each`
    case                                  | lastBox                                         | lastPage          | nextPage          | expected
    ${"page to page: same column"}        | ${{ x: 0.2, y: 0.5, width: 0.6, height: 0.5 }}  | ${UPRIGHT_PAGE}   | ${UPRIGHT_PAGE}   | ${{ x: 0.2, y: 0, width: 0.6, height: 0.25 }}
    ${"right page of a spread to a page"} | ${{ x: 0.6, y: 0.5, width: 0.35, height: 0.5 }} | ${UPRIGHT_SPREAD} | ${UPRIGHT_PAGE}   | ${{ x: 0.2, y: 0, width: 0.7, height: 0.25 }}
    ${"spread to spread: the left page"}  | ${{ x: 0.6, y: 0.5, width: 0.35, height: 0.5 }} | ${UPRIGHT_SPREAD} | ${UPRIGHT_SPREAD} | ${{ x: 0.1, y: 0, width: 0.35, height: 0.25 }}
    ${"page to spread: half as wide"}     | ${{ x: 0.2, y: 0.5, width: 0.6, height: 0.5 }}  | ${UPRIGHT_PAGE}   | ${UPRIGHT_SPREAD} | ${{ x: 0.1, y: 0, width: 0.3, height: 0.25 }}
  `("$case", ({ lastBox, lastPage, nextPage, expected }) => {
    expect(getRoundedBox(getContinuationRegionBox(lastBox, lastPage, nextPage))).toEqual(expected);
  });

  it("lies at the top of the page as shown, whatever way the next page is turned", () => {
    for (const pageRotationQuarterTurnsCW of [0, 1, 2, 3]) {
      const fileBox = getContinuationRegionBox(BOX, UPRIGHT_PAGE, { pageRotationQuarterTurnsCW, isSpread: false });
      expect(getRoundedBox(getShownRegionBox(fileBox, pageRotationQuarterTurnsCW))).toEqual({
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
    case                                        | lastBox                                         | page                                                  | expected
    ${"left page of a spread: the right page"}  | ${{ x: 0.1, y: 0.2, width: 0.3, height: 0.2 }}  | ${{ pageRotationQuarterTurnsCW: 0, isSpread: true }}  | ${{ x: 0.6, y: 0.2, width: 0.3, height: 0.2 }}
    ${"right page of a spread: the left page"}  | ${{ x: 0.6, y: 0.5, width: 0.35, height: 0.3 }} | ${{ pageRotationQuarterTurnsCW: 0, isSpread: true }}  | ${{ x: 0.1, y: 0.5, width: 0.35, height: 0.3 }}
    ${"single page: below the frame"}           | ${{ x: 0.2, y: 0.1, width: 0.6, height: 0.3 }}  | ${{ pageRotationQuarterTurnsCW: 0, isSpread: false }} | ${{ x: 0.2, y: 0.42, width: 0.6, height: 0.3 }}
    ${"single page, no room below: at the top"} | ${{ x: 0.2, y: 0.6, width: 0.6, height: 0.39 }} | ${{ pageRotationQuarterTurnsCW: 0, isSpread: false }} | ${{ x: 0.2, y: 0.02, width: 0.6, height: 0.39 }}
    ${"frame as high as the page: fits"}        | ${{ x: 0.2, y: 0, width: 0.6, height: 1 }}      | ${{ pageRotationQuarterTurnsCW: 0, isSpread: false }} | ${{ x: 0.2, y: 0.02, width: 0.6, height: 0.98 }}
  `("$case", ({ lastBox, page, expected }) => {
    expect(getRoundedBox(getExtraRegionBox(lastBox, page))).toEqual(expected);
  });

  it("lies on the other page as shown on a double page turned a quarter", () => {
    const shownBox = { x: 0.1, y: 0.2, width: 0.3, height: 0.2 };
    const fileBox = getExtraRegionBox(getFileRegionBox(shownBox, 1), { pageRotationQuarterTurnsCW: 1, isSpread: true });
    expect(getRoundedBox(getShownRegionBox(fileBox, 1))).toEqual({ x: 0.6, y: 0.2, width: 0.3, height: 0.2 });
  });
});
