/**
 * Layout of the montage frame (`packages/media/src/montage/layout.shared.ts`): where one to four simultaneous videos go, and what the
 * layout looks like in every selectable resolution (issue #250).
 */
import { describe, expect, it } from "vite-plus/test";
import { MONTAGE_QUALITIES } from "../../src/montage/layout.shared.ts";
import {
  DEFAULT_FORMAT,
  FRAME_RATES,
  getMontageLayout,
  getVideoTiles,
  type MontageFormat,
  RESOLUTIONS,
  toValidMontageFormat,
} from "../../src/montage/layout.shared.ts";

describe("Layout of the montage frame", () => {
  it("one video fills the main area", () => {
    expect(getVideoTiles(1)).toEqual([getMontageLayout().main]);
  });

  it("two videos stand side by side at the same height", () => {
    const two = getVideoTiles(2);
    expect(two).toHaveLength(2);
    expect(two[1]!.x).toBe(two[0]!.x + two[0]!.width);
    expect(two[0]!.y).toBe(two[1]!.y);
  });

  it("in the default format everything stays as before the resolution choice: 1280 × 720, bars 52 and 36 pixels", () => {
    const layout = getMontageLayout(DEFAULT_FORMAT);
    expect([layout.width, layout.height, layout.fps, layout.unit]).toEqual([1280, 720, 25, 1]);
    expect(layout.top).toEqual({ x: 0, y: 0, width: 1280, height: 52 });
    expect(layout.main).toEqual({ x: 0, y: 52, width: 1280, height: 632 });
    expect(layout.bottom).toEqual({ x: 0, y: 684, width: 1280, height: 36 });
  });

  it.each`
    height  | width   | header | footer
    ${360}  | ${640}  | ${42}  | ${28}
    ${540}  | ${960}  | ${42}  | ${28}
    ${720}  | ${1280} | ${52}  | ${36}
    ${1080} | ${1920} | ${78}  | ${54}
  `(
    "$width × $height: header $header, footer $footer pixels, everything gapless and with even dimensions",
    ({ height, width, header, footer }: { height: number; width: number; header: number; footer: number }) => {
      const layout = getMontageLayout({ height, fps: 25, quality: "balanced" });
      expect(layout.width).toBe(width);
      expect([layout.top.height, layout.bottom.height]).toEqual([header, footer]);
      expect(layout.top.height + layout.main.height + layout.bottom.height).toBe(height);
      expect(layout.main.y).toBe(layout.top.height);
      expect(layout.bottom.y).toBe(layout.main.y + layout.main.height);
      for (let tileCount = 1; tileCount <= 6; tileCount++)
        for (const tile of getVideoTiles(tileCount, layout)) {
          expect([tile.x, tile.y, tile.width, tile.height].every((value) => value % 2 === 0)).toBe(true);
          expect(tile.x + tile.width).toBeLessThanOrEqual(layout.main.x + layout.main.width);
          expect(tile.y + tile.height).toBeLessThanOrEqual(layout.main.y + layout.main.height);
        }
    },
  );

  it("below 720 the text does not shrink as far as the image, so time of day and montage ID stay readable", () => {
    expect(getMontageLayout({ height: 360, fps: 25, quality: "balanced" }).unit).toBe(0.8);
    expect(getMontageLayout({ height: 540, fps: 25, quality: "balanced" }).unit).toBe(0.8);
    expect(getMontageLayout({ height: 1080, fps: 25, quality: "balanced" }).unit).toBe(1.5);
  });

  it("at most four videos, with even dimensions and within the main area", () => {
    const main = getMontageLayout().main;
    const tiles = getVideoTiles(6);
    expect(tiles).toHaveLength(4);
    for (const tile of tiles) {
      expect(tile.width % 2).toBe(0);
      expect(tile.height % 2).toBe(0);
      expect(tile.x + tile.width).toBeLessThanOrEqual(main.x + main.width);
      expect(tile.y + tile.height).toBeLessThanOrEqual(main.y + main.height);
    }
  });
});

describe("Reading the format from the project file", () => {
  it("every selectable combination stays as it is", () => {
    for (const height of RESOLUTIONS)
      for (const fps of FRAME_RATES)
        for (const quality of Object.keys(MONTAGE_QUALITIES))
          expect(toValidMontageFormat({ height, fps, quality })).toEqual({ height, fps, quality });
  });

  it.each`
    stored                                              | yields
    ${null}                                             | ${{ height: 720, fps: 25, quality: "balanced" }}
    ${{ height: 480, fps: 25 }}                         | ${{ height: 720, fps: 25, quality: "balanced" }}
    ${{ height: 360, fps: 24 }}                         | ${{ height: 360, fps: 25, quality: "balanced" }}
    ${{ height: "1080", fps: 30 }}                      | ${{ height: 720, fps: 30, quality: "balanced" }}
    ${{ height: 1080, fps: 30, quality: "high", x: 1 }} | ${{ height: 1080, fps: 30, quality: "high" }}
  `("$stored yields $yields", ({ stored, yields }: { stored: unknown; yields: MontageFormat }) => {
    expect(toValidMontageFormat(stored)).toEqual(yields);
  });
});
