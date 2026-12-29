/**
 * Plain date and time (`packages/core/src/time.ts`): reading and writing, durations as text and conversion between UTC
 * and the plain date and time in a time zone.
 */
import { describe, expect, it } from "vite-plus/test";
import {
  addDays,
  countDaysBetween,
  toPlainDateString,
  toPlainDateTimeMs,
  toMilliseconds,
  toPlainDateTime,
  getDayStartPlainDateTimeMs,
  toPlainTimeString,
  formatDuration,
  formatPlainDateTimeMs,
  isPlainDateString,
  isValidPlainDateTime,
  createPlainDateTimeMs,
  getPlainDateTimeMsNear,
  getPlainDateTimeRangeNearPoint,
  isDateUnknown,
  convertPlainDateTimeMsToEpochMs,
  getNowIso,
  parsePlainDateTimeMs,
  convertEpochMsToPlainDateTimeMs,
} from "../src/time.ts";

describe("Plain date and time", () => {
  it("reads and writes plain dates and times without loss", () => {
    const plainDateTimeMs = parsePlainDateTimeMs("2026-09-14T10:15:00");
    expect(plainDateTimeMs).toBe(createPlainDateTimeMs(2026, 9, 14, 10, 15));
    expect(formatPlainDateTimeMs(plainDateTimeMs)).toBe("2026-09-14T10:15:00");
    expect(formatPlainDateTimeMs(parsePlainDateTimeMs("2026-09-14 10:15:00.25"))).toBe("2026-09-14T10:15:00.250");
    expect(toPlainTimeString(plainDateTimeMs)).toBe("10:15:00");
  });

  it("writes a plain time to the minute by cutting off the seconds, as a clock shows it", () => {
    expect(toPlainTimeString(parsePlainDateTimeMs("2026-09-14T10:15:59"), { smallestUnit: "minute" })).toBe("10:15");
  });

  it("rejects impossible dates", () => {
    expect(() => parsePlainDateTimeMs("2026-02-30T10:00:00")).toThrow(/Invalid plain date and time/);
    expect(() => parsePlainDateTimeMs("gestern")).toThrow();
  });

  it.each`
    ms                         | sign     | text
    ${-167_000}                | ${false} | ${"−2:47"}
    ${4_000}                   | ${true}  | ${"+0:04"}
    ${3_723_000}               | ${false} | ${"1:02:03"}
    ${86_400_000 + 7_200_000}  | ${true}  | ${"+1 Tag 2:00:00"}
    ${-3 * 86_400_000 - 5_000} | ${false} | ${"−3 Tage 0:00:05"}
  `("offset $ms ms reads as $text", ({ ms, sign, text }) => {
    expect(formatDuration(ms, { sign })).toBe(text);
  });

  it.each`
    epochMs                         | plainDateTimeText        | season
    ${Date.UTC(2026, 8, 14, 8, 15)} | ${"2026-09-14T10:15:00"} | ${"Sommerzeit"}
    ${Date.UTC(2026, 11, 1, 9, 0)}  | ${"2026-12-01T10:00:00"} | ${"Winterzeit"}
  `("converts UTC into the plain date and time in Berlin ($season) and back", ({ epochMs, plainDateTimeText }) => {
    expect(formatPlainDateTimeMs(convertEpochMsToPlainDateTimeMs(epochMs, "Europe/Berlin"))).toBe(plainDateTimeText);
    expect(convertPlainDateTimeMsToEpochMs(parsePlainDateTimeMs(plainDateTimeText), "Europe/Berlin")).toBe(epochMs);
  });

  it.each`
    scenario                              | plainDateTimeText        | utcText
    ${"repeated hour: the earlier one"}   | ${"2026-10-25T02:30:00"} | ${"2026-10-25T00:30:00.000Z"}
    ${"just before the repeated hour"}    | ${"2026-10-25T01:59:59"} | ${"2026-10-24T23:59:59.000Z"}
    ${"after the repeated hour"}          | ${"2026-10-25T03:00:00"} | ${"2026-10-25T02:00:00.000Z"}
    ${"missing hour: one later"}          | ${"2026-03-29T02:30:00"} | ${"2026-03-29T01:30:00.000Z"}
    ${"just before the missing hour"}     | ${"2026-03-29T01:59:59"} | ${"2026-03-29T00:59:59.000Z"}
    ${"after the missing hour"}           | ${"2026-03-29T03:00:00"} | ${"2026-03-29T01:00:00.000Z"}
    ${"halbe Stunde Abweichung (Indien)"} | ${"2026-09-14T15:45:00"} | ${"2026-09-14T10:15:00.000Z"}
  `("clock change, $scenario: $plainDateTimeText is $utcText", ({ plainDateTimeText, utcText }) => {
    const zone = utcText.endsWith("10:15:00.000Z") ? "Asia/Kolkata" : "Europe/Berlin";
    expect(new Date(convertPlainDateTimeMsToEpochMs(parsePlainDateTimeMs(plainDateTimeText), zone)).toISOString()).toBe(
      utcText,
    );
  });

  it("keeps milliseconds and their fractions when converting", () => {
    const epochMs = Date.UTC(2026, 8, 14, 8, 15, 0, 250) + 0.5;
    expect(convertEpochMsToPlainDateTimeMs(epochMs, "Europe/Berlin")).toBe(epochMs + 2 * 3_600_000);
    expect(convertPlainDateTimeMsToEpochMs(epochMs + 2 * 3_600_000, "Europe/Berlin")).toBe(epochMs);
  });

  it("lets fields outside their range overflow instead of throwing", () => {
    expect(formatPlainDateTimeMs(createPlainDateTimeMs(2026, 9, 14, 24))).toBe("2026-09-15T00:00:00");
    expect(formatPlainDateTimeMs(createPlainDateTimeMs(2026, 2, 31))).toBe("2026-03-03T00:00:00");
    expect(formatPlainDateTimeMs(createPlainDateTimeMs(2026, 9, 14, 10, 15, 0, 1500))).toBe("2026-09-14T10:15:01.500");
  });

  it("lets fields overflow downwards too and truncates fractions", () => {
    expect(formatPlainDateTimeMs(createPlainDateTimeMs(2026, 9, 14, -1))).toBe("2026-09-13T23:00:00");
    expect(formatPlainDateTimeMs(createPlainDateTimeMs(2026, 3, 0))).toBe("2026-02-28T00:00:00");
    expect(formatPlainDateTimeMs(createPlainDateTimeMs(2026, 0, 5))).toBe("2025-12-05T00:00:00");
    expect(formatPlainDateTimeMs(createPlainDateTimeMs(2026, 9, 14, 10, 15, 30.5))).toBe("2026-09-14T10:15:30");
  });

  it("does not throw on nonsense but computes and writes NaN", () => {
    expect(createPlainDateTimeMs(Number.NaN, 9, 14)).toBeNaN();
    expect(toPlainTimeString(Number.NaN)).toBe("NaN:NaN:NaN");
    expect(formatPlainDateTimeMs(Number.POSITIVE_INFINITY)).toBe("NaN-NaN-NaNTNaN:NaN:NaN");
  });

  it("truncates fractions of a millisecond when displaying instead of rounding", () => {
    expect(toPlainTimeString(999.6)).toBe("00:00:00");
    expect(formatPlainDateTimeMs(0.5)).toBe("1970-01-01T00:00:00");
  });

  it("detects dates that do not exist", () => {
    expect(isValidPlainDateTime(2026, 2, 28)).toBe(true);
    expect(isValidPlainDateTime(2026, 2, 29)).toBe(false);
    expect(isValidPlainDateTime(2028, 2, 29)).toBe(true);
    expect(isValidPlainDateTime(2026, 9, 14, 24)).toBe(false);
    expect(isPlainDateString("2026-09-14")).toBe(true);
    expect(isPlainDateString("2026-02-31")).toBe(false);
    expect(isPlainDateString("14.09.2026")).toBe(false);
  });

  it("computes midnight of a calendar date, also for a date that does not exist", () => {
    expect(formatPlainDateTimeMs(getDayStartPlainDateTimeMs("2026-09-14"))).toBe("2026-09-14T00:00:00");
    expect(formatPlainDateTimeMs(getDayStartPlainDateTimeMs("2026-02-31"))).toBe("2026-03-03T00:00:00");
    expect(getDayStartPlainDateTimeMs("gestern")).toBeNaN();
    expect(getDayStartPlainDateTimeMs("2026-00-10")).toBeNaN();
    expect(getDayStartPlainDateTimeMs("2026-13-01")).toBeNaN();
    expect(getDayStartPlainDateTimeMs("2026-02-00")).toBeNaN();
  });

  it("moves a time by whole calendar days and keeps the time of day", () => {
    const at = parsePlainDateTimeMs("2026-03-28T10:15:00.250");
    expect(formatPlainDateTimeMs(addDays(at, 3))).toBe("2026-03-31T10:15:00.250");
    expect(formatPlainDateTimeMs(addDays(at, -28))).toBe("2026-02-28T10:15:00.250");
    expect(toPlainDateString(addDays(at, 400))).toBe("2027-05-02");
  });

  it.each`
    from            | to              | days    | why
    ${"2020-01-01"} | ${"2026-09-14"} | ${2448} | ${"later day, across leap years"}
    ${"2026-09-14"} | ${"2026-09-11"} | ${-3}   | ${"earlier day"}
    ${"2026-09-14"} | ${""}           | ${null} | ${"empty date field"}
    ${"2026-02-31"} | ${"2026-03-03"} | ${null} | ${"a day the month does not have"}
  `("counts the days between two calendar days: $why", ({ from, to, days }) => {
    expect(countDaysBetween(from, to)).toBe(days);
  });

  it("turns a calendar date with time of day into PlainDateTimeMs and back", () => {
    const plain = Temporal.PlainDateTime.from("2026-09-14T10:02:30");
    expect(toPlainDateTimeMs(plain)).toBe(parsePlainDateTimeMs("2026-09-14T10:02:30"));
    expect(toPlainDateTime(toPlainDateTimeMs(plain)).equals(plain)).toBe(true);
  });

  it("writes a span as a Temporal duration", () => {
    expect(toMilliseconds({ minutes: 5 })).toBe(300_000);
    expect(toMilliseconds({ hours: 14, minutes: 15 })).toBe(51_300_000);
  });

  it("stamps now as UTC with milliseconds", () => {
    expect(getNowIso()).toMatch(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/);
  });
});

describe("the day of a time without a date", () => {
  const getPlainDateTimeMsOn = (day: number, hour: number, minute: number) =>
    createPlainDateTimeMs(2026, 9, day, hour, minute);
  const at = (plainDateTimeMs: number) => ({
    startPlainDateTimeMs: plainDateTimeMs,
    endPlainDateTimeMs: plainDateTimeMs,
  });

  it.each`
    plainTime                   | near                                    | expectedPlainDateString | case
    ${{ hour: 0, minute: 2 }}   | ${at(getPlainDateTimeMsOn(14, 23, 50))} | ${15}                   | ${"just after midnight, near the evening"}
    ${{ hour: 23, minute: 58 }} | ${at(getPlainDateTimeMsOn(15, 0, 10))}  | ${14}                   | ${"just before midnight, near the night after"}
    ${{ hour: 10, minute: 20 }} | ${at(getPlainDateTimeMsOn(12, 10, 19))} | ${14}                   | ${"near a point days away, which no neighbouring day touches"}
    ${{ hour: 0, minute: 30 }}  | ${null}                                 | ${14}                   | ${"with nothing to be near"}
  `("is the day $expectedPlainDateString for $case", ({ plainTime, near, expectedPlainDateString }) => {
    expect(getPlainDateTimeMsNear("2026-09-14", plainTime, near)).toBe(
      getPlainDateTimeMsOn(expectedPlainDateString, plainTime.hour, plainTime.minute),
    );
  });
});

describe("what a time typed for a point is near", () => {
  const getPlainDateTimeMsOn = (day: number, hour: number, minute: number) =>
    createPlainDateTimeMs(2026, 9, day, hour, minute);
  /** The session's files: a recording into the night, a photo, and a diary page placed far away by a typed time. */
  const PLACED_FILES = [
    {
      sourceKind: "video",
      startPlainDateTimeMs: getPlainDateTimeMsOn(14, 22, 0),
      endPlainDateTimeMs: getPlainDateTimeMsOn(15, 0, 40),
    },
    {
      sourceKind: "photo",
      startPlainDateTimeMs: getPlainDateTimeMsOn(14, 21, 30),
      endPlainDateTimeMs: getPlainDateTimeMsOn(14, 21, 30),
    },
    {
      sourceKind: "diary",
      startPlainDateTimeMs: getPlainDateTimeMsOn(13, 8, 0),
      endPlainDateTimeMs: getPlainDateTimeMsOn(13, 8, 0),
    },
    { sourceKind: "audio", startPlainDateTimeMs: null, endPlainDateTimeMs: null },
  ] as const;

  it.each`
    pointPlainDateTimeMs                | placedFiles     | plainTime                  | expectedRange                                                           | expectedPlainDateString | case
    ${getPlainDateTimeMsOn(14, 10, 0)}  | ${PLACED_FILES} | ${{ hour: 0, minute: 30 }} | ${[getPlainDateTimeMsOn(14, 10, 0), getPlainDateTimeMsOn(14, 10, 0)]}   | ${14}                   | ${"a point that lies in the morning"}
    ${getPlainDateTimeMsOn(14, 23, 50)} | ${PLACED_FILES} | ${{ hour: 0, minute: 30 }} | ${[getPlainDateTimeMsOn(14, 23, 50), getPlainDateTimeMsOn(14, 23, 50)]} | ${15}                   | ${"a point that lies late in the evening"}
    ${null}                             | ${PLACED_FILES} | ${{ hour: 0, minute: 30 }} | ${[getPlainDateTimeMsOn(14, 21, 30), getPlainDateTimeMsOn(15, 0, 40)]}  | ${15}                   | ${"a file without a place, among recordings into the night"}
    ${null}                             | ${[]}           | ${{ hour: 0, minute: 30 }} | ${null}                                                                 | ${14}                   | ${"a file without a place, in a session without placed recordings"}
  `(
    "is $expectedRange for $case, so $plainTime means the day $expectedPlainDateString",
    ({ pointPlainDateTimeMs, placedFiles, plainTime, expectedRange, expectedPlainDateString }) => {
      // When
      const near = getPlainDateTimeRangeNearPoint(pointPlainDateTimeMs, placedFiles);

      // Then
      expect(near).toEqual(
        expectedRange && { startPlainDateTimeMs: expectedRange[0], endPlainDateTimeMs: expectedRange[1] },
      );
      expect(getPlainDateTimeMsNear("2026-09-14", plainTime, near)).toBe(
        getPlainDateTimeMsOn(expectedPlainDateString, plainTime.hour, plainTime.minute),
      );
    },
  );
});

describe("whether a session's date still waits for its material", () => {
  const plainDateTimeMs = parsePlainDateTimeMs("2026-09-14T10:15:00");
  const placed = { startPlainDateTimeMs: plainDateTimeMs, endPlainDateTimeMs: plainDateTimeMs, isDateUnknown: false };

  it.each`
    scenario                                   | isDateFollowingMaterial | placedFile                                                        | isAwaiting
    ${"no recording has a place"}              | ${true}                 | ${{ ...placed, sourceKind: "audio", startPlainDateTimeMs: null }} | ${true}
    ${"a recording lies only by a typed time"} | ${true}                 | ${{ ...placed, sourceKind: "audio", isDateUnknown: true }}        | ${true}
    ${"only a diary page has a place"}         | ${true}                 | ${{ ...placed, sourceKind: "diary" }}                             | ${true}
    ${"a recording says what day it was"}      | ${true}                 | ${{ ...placed, sourceKind: "photo" }}                             | ${false}
    ${"the date was set by hand"}              | ${false}                | ${{ ...placed, sourceKind: "audio", isDateUnknown: true }}        | ${false}
  `("is $isAwaiting when $scenario", ({ isDateFollowingMaterial, placedFile, isAwaiting }) => {
    expect(isDateUnknown({ isDateFollowingMaterial }, [placedFile])).toBe(isAwaiting);
  });
});
