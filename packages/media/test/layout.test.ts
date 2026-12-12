/**
 * Layout of the montage frame (`packages/media/src/layout.ts`): where one to four simultaneous videos go, and what the
 * layout looks like in every selectable resolution (issue #250).
 */
import { describe, expect, it } from "vite-plus/test";
import {
  DEFAULT_FORMAT,
  FRAME_RATES,
  toValidMontageFormat,
  getMontageLayout,
  RESOLUTIONS,
  getVideoTiles,
  type MontageFormat,
} from "../src/layout.ts";

describe("Layout of the montage frame", () => {
  it("one video fills the main area", () => {
    expect(getVideoTiles(1)).toEqual([getMontageLayout().main]);
  });

  it("two videos stand side by side at the same height", () => {
    const two = getVideoTiles(2);
    expect(two).toHaveLength(2);
    expect(two[1]!.x).toBe(two[0]!.x + two[0]!.w);
    expect(two[0]!.y).toBe(two[1]!.y);
  });

  it("in the default format everything stays as before the resolution choice: 1280 × 720, bars 52 and 36 pixels", () => {
    const l = getMontageLayout(DEFAULT_FORMAT);
    expect([l.w, l.h, l.fps, l.u]).toEqual([1280, 720, 25, 1]);
    expect(l.top).toEqual({ x: 0, y: 0, w: 1280, h: 52 });
    expect(l.main).toEqual({ x: 0, y: 52, w: 1280, h: 632 });
    expect(l.bottom).toEqual({ x: 0, y: 684, w: 1280, h: 36 });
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
      const l = getMontageLayout({ height: height, fps: 25 });
      expect(l.w).toBe(width);
      expect([l.top.h, l.bottom.h]).toEqual([header, footer]);
      expect(l.top.h + l.main.h + l.bottom.h).toBe(height);
      expect(l.main.y).toBe(l.top.h);
      expect(l.bottom.y).toBe(l.main.y + l.main.h);
      for (let n = 1; n <= 6; n++)
        for (const b of getVideoTiles(n, l)) {
          expect([b.x, b.y, b.w, b.h].every((v) => v % 2 === 0)).toBe(true);
          expect(b.x + b.w).toBeLessThanOrEqual(l.main.x + l.main.w);
          expect(b.y + b.h).toBeLessThanOrEqual(l.main.y + l.main.h);
        }
    },
  );

  it("below 720 the text does not shrink as far as the image, so time of day and montage ID stay readable", () => {
    expect(getMontageLayout({ height: 360, fps: 25 }).u).toBe(0.8);
    expect(getMontageLayout({ height: 540, fps: 25 }).u).toBe(0.8);
    expect(getMontageLayout({ height: 1080, fps: 25 }).u).toBe(1.5);
  });

  it("at most four videos, with even dimensions and within the main area", () => {
    const main = getMontageLayout().main;
    const four = getVideoTiles(6);
    expect(four).toHaveLength(4);
    for (const b of four) {
      expect(b.w % 2).toBe(0);
      expect(b.h % 2).toBe(0);
      expect(b.x + b.w).toBeLessThanOrEqual(main.x + main.w);
      expect(b.y + b.h).toBeLessThanOrEqual(main.y + main.h);
    }
  });
});

describe("Reading the format from the project file", () => {
  it("every selectable combination stays as it is", () => {
    for (const height of RESOLUTIONS)
      for (const fps of FRAME_RATES) expect(toValidMontageFormat({ height, fps })).toEqual({ height, fps });
  });

  it.each`
    stored                             | yields
    ${null}                            | ${{ height: 720, fps: 25 }}
    ${{ height: 480, fps: 25 }}        | ${{ height: 720, fps: 25 }}
    ${{ height: 360, fps: 24 }}        | ${{ height: 360, fps: 25 }}
    ${{ height: "1080", fps: 30 }}     | ${{ height: 720, fps: 30 }}
    ${{ height: 1080, fps: 30, x: 1 }} | ${{ height: 1080, fps: 30 }}
  `("$stored yields $yields", ({ stored, yields }: { stored: unknown; yields: MontageFormat }) => {
    expect(toValidMontageFormat(stored)).toEqual(yields);
  });
});
