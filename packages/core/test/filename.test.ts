/**
 * Reading times of day from file names (`packages/core/src/filename.ts`): built-in patterns of common devices and
 * custom patterns per device. Part of collecting.
 */
import { describe, expect, it } from "vite-plus/test";
import { compileFilenamePattern, parseTimeFromFilename, parseYearlessTimeFromFilename } from "../src/filename.ts";
import { formatPlainDateTimeMs, toPlainDateTimeMs } from "../src/time.ts";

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

  it.each`
    file                              | metadata                 | clock
    ${"21. Sept. um 11-42.m4a"}       | ${"2026-09-21T09:43:54"} | ${"2026-09-21T11:42:30"}
    ${"Aufnahme 2. März um 9.07.m4a"} | ${"2026-03-02T09:08:00"} | ${"2026-03-02T09:07:30"}
    ${"21. Sept. um 11-42.3gp"}       | ${"2026-09-21T09:43:54"} | ${"2026-09-21T11:42:30"}
    ${"21 Sep at 11-42.m4a"}          | ${"2026-09-21T11:43:54"} | ${"2026-09-21T11:42:30"}
    ${"Sep 21 at 5-42 PM.m4a"}        | ${"2026-09-21T17:43:54"} | ${"2026-09-21T17:42:30"}
    ${"31. Dez. um 23-59.m4a"}        | ${"2027-01-01T00:01:00"} | ${"2026-12-31T23:59:30"}
  `("$file with metadata of $metadata yields $clock ± 30 s", ({ file, metadata, clock }) => {
    const parsed = parseYearlessTimeFromFilename(file, toPlainDateTimeMs(Temporal.PlainDateTime.from(metadata)));
    expect(parsed && formatPlainDateTimeMs(parsed.plainDateTimeMs)).toBe(clock);
    expect(parsed?.uncertaintyMs).toBe(30_000);
  });

  it.each`
    file                          | reason
    ${"21. Sept. um 11-42.m4a"}   | ${"the metadata lie days away, so the year would be a guess"}
    ${"20. Markt um 11-42.m4a"}   | ${"no month"}
    ${"20. Sept. um 25-42.m4a"}   | ${"no such hour"}
    ${"20. Sept. um 11-4245.m4a"} | ${"more digits than a time has"}
    ${"20. Sept..m4a"}            | ${"no time of day"}
  `("$file yields no time without a year ($reason)", ({ file }) => {
    expect(
      parseYearlessTimeFromFilename(file, toPlainDateTimeMs(Temporal.PlainDateTime.from("2026-09-24T11:43:54"))),
    ).toBeNull();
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

function parseAt(name: string, pattern?: string) {
  const parsed = parseTimeFromFilename(name, pattern);
  return parsed && { time: formatPlainDateTimeMs(parsed.plainDateTimeMs), unc: parsed.uncertaintyMs };
}
