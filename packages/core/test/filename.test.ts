/**
 * Reading times of day from file names (`packages/core/src/filename.ts`): built-in patterns of common devices and
 * custom patterns per device. Part of collecting.
 */
import { describe, expect, it } from "vite-plus/test";
import { compileFilenamePattern, parseTimeFromFilename } from "../src/filename.ts";
import { formatPlainDateTimeMs } from "../src/time.ts";

const parseAt = (name: string, pattern?: string) => {
  const parsed = parseTimeFromFilename(name, pattern);
  return parsed && { time: formatPlainDateTimeMs(parsed.plainDateTimeMs), unc: parsed.uncertaintyMs };
};

describe("time of day from file names", () => {
  it.each`
    file                                       | clock                        | uncertaintyMs
    ${"IMG_20260914_104050.jpg"}               | ${"2026-09-14T10:40:50.500"} | ${500}
    ${"VID_20260914_103200.mp4"}               | ${"2026-09-14T10:32:00.500"} | ${500}
    ${"PXL_20260914_103215123.mp4"}            | ${"2026-09-14T10:32:15.123"} | ${250}
    ${"PXL_20260914_103215123.MP.jpg"}         | ${"2026-09-14T10:32:15.123"} | ${250}
    ${"2026-09-14 10.32.15.jpg"}               | ${"2026-09-14T10:32:15.500"} | ${500}
    ${"signal-2026-09-14-103215.m4a"}          | ${"2026-09-14T10:32:15.500"} | ${500}
    ${"Screenshot 2026-09-14 at 10.32.15.png"} | ${"2026-09-14T10:32:15.500"} | ${500}
    ${"DJI_20260914103215_0001.MP4"}           | ${"2026-09-14T10:32:15.500"} | ${500}
    ${"REC_20260914_1032.m4a"}                 | ${"2026-09-14T10:32:30"}     | ${30_000}
  `("$file yields $clock ± $uncertaintyMs ms", ({ file, clock, uncertaintyMs }) => {
    expect(parseAt(file)).toEqual({ time: clock, unc: uncertaintyMs });
  });

  it.each`
    file                             | timeKind
    ${"PXL_20260907_151441849.mp4"}  | ${"UTC"}
    ${"IMG_20260914_104050.jpg"}     | ${"Ortszeit"}
    ${"XPXL_20260914_103215123.mp4"} | ${"Ortszeit"}
  `("$file carries $timeKind (only real Pixel names carry UTC)", ({ file, timeKind }) => {
    expect(parseTimeFromFilename(file)?.utc ?? false).toBe(timeKind === "UTC");
  });

  it.each`
    file                          | reason
    ${"C0012.MP4"}                | ${"counter only"}
    ${"ZOOM0004.m4a"}             | ${"counter only"}
    ${"IMG_0231.jpg"}             | ${"counter only"}
    ${"PTT-20260914-WA0001.opus"} | ${"date without time of day"}
    ${"IMG_20261340_256199.jpg"}  | ${"Monat 13, Stunde 25"}
  `("$file yields no time of day ($reason)", ({ file }) => {
    expect(parseAt(file)).toBeNull();
  });

  it("a custom pattern on the device takes precedence", () => {
    expect(parseAt("Interview_14.09.2026_1032.wav", "*DD.MM.YYYY_hhmm")).toEqual({
      time: "2026-09-14T10:32:30",
      unc: 30_000,
    });
  });

  it("a pattern without year is rejected", () => {
    expect(() => compileFilenamePattern("REC_hhmm")).toThrow(/YYYY/);
  });
});
