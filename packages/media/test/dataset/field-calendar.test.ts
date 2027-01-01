/** Field calendar of the overview (`packages/media/src/dataset/field-calendar.shared.ts`): axis, hour labels and the SVG graphic. */
import { describe, expect, it } from "vite-plus/test";
import { toPlainDateTimeMs } from "@feldspur/core/time";
import {
  type CalendarDay,
  createFieldCalendarSvg,
  formatHourLabel,
  getCalendarAxis,
} from "../../src/dataset/field-calendar.shared.ts";

describe("Field calendar", () => {
  it("puts days with different dates on the same time-of-day axis, rounded to full hours", () => {
    const axis = getCalendarAxis([
      createDay("2026-09-14", "A", "09:40", "11:10"),
      createDay("2026-09-15", "B", "10:00", "12:20"),
    ]);
    expect(axis.startFromDayStartMs).toBe(9 * 3_600_000);
    expect(axis.endFromDayStartMs).toBe(13 * 3_600_000);
    expect(axis.ticks.map(formatHourLabel)).toEqual(["09", "10", "11", "12", "13"]);
  });

  it("shows an ordinary working day without marks", () => {
    const axis = getCalendarAxis([{ isDateUnknown: false, date: "2026-09-14", title: "leer", place: "", marks: [] }]);
    expect([axis.startFromDayStartMs, axis.endFromDayStartMs].map(formatHourLabel)).toEqual(["08", "18"]);
  });

  it("writes a self-contained SVG graphic with days, legend and escaped texts", () => {
    const svg = createFieldCalendarSvg([createDay("2026-09-14", "Wochenmarkt & Co", "10:00", "11:00")]);
    expect(svg).toMatch(/^<svg xmlns="http:\/\/www.w3.org\/2000\/svg"/);
    expect(svg).toContain(">Wochenmarkt &amp; Co<");
    expect(svg).toContain(">14.09.2026 · Markt &lt;Ost&gt;<");
    for (const line of ["Ton", "Video", "Fotos", "Tagebuch"]) expect(svg).toContain(`>${line}</text>`);
    expect(svg).not.toMatch(/<script|href=|<image/);
  });

  it("names the place alone in the row of a session whose date is not known yet", () => {
    const day = { ...createDay("2026-09-14", "Neuer Einsatz", "10:00", "11:00"), isDateUnknown: true };
    const svg = createFieldCalendarSvg([day]);
    expect(svg).not.toContain("14.09.2026");
    expect(svg).toContain(">Markt &lt;Ost&gt;<");
  });

  it("gives long titles more room instead of letting them reach into the tracks", () => {
    // Given: a title with 50 characters (at 7 px per character wider than the usual left column)
    const lang = "Sommerfest der Nachbarschaftsinitiative Alter Hafen";
    const svg = createFieldCalendarSvg([createDay("2026-09-19", lang, "10:00", "11:00")]);
    // Then: the title appears unshortened, and the first hour only begins to its right
    expect(svg).toContain(`>${lang}<`);
    const firstHour = Number(/<line x1="([\d.]+)"/.exec(svg)![1]);
    expect(firstHour).toBeGreaterThan(16 + lang.length * 7);
  });

  it("shortens only very long titles and leaves room on the right for the last time of day", () => {
    const svg = createFieldCalendarSvg([createDay("2026-09-19", "Lang ".repeat(30), "10:00", "11:00")]);
    expect(svg).toMatch(/Lang Lang[^<]*…</);
    const width = Number(/width="(\d+)"/.exec(svg)![1]);
    const hours = [...svg.matchAll(/<text x="([\d.]+)" y="\d+" text-anchor="middle"/g)].map((match) =>
      Number(match[1]),
    );
    const lastHour = Math.max(...hours);
    expect(width - lastHour).toBeGreaterThanOrEqual(20);
  });
});

/** Invented days: audio in the morning, a photo, a diary entry. */
function createDay(date: string, title: string, startPlainTimeString: string, endPlainTimeString: string): CalendarDay {
  return {
    date,
    isDateUnknown: false,
    title,
    place: "Markt <Ost>",
    marks: [
      {
        calendarMarkKind: "audio",
        startPlainDateTimeMs: getPlainDateTimeMsAt(date, startPlainTimeString),
        endPlainDateTimeMs: getPlainDateTimeMsAt(date, endPlainTimeString),
      },
      {
        calendarMarkKind: "photo",
        startPlainDateTimeMs: getPlainDateTimeMsAt(date, startPlainTimeString),
        endPlainDateTimeMs: getPlainDateTimeMsAt(date, startPlainTimeString),
      },
      {
        calendarMarkKind: "diary",
        startPlainDateTimeMs: getPlainDateTimeMsAt(date, endPlainTimeString),
        endPlainDateTimeMs: getPlainDateTimeMsAt(date, endPlainTimeString),
      },
    ],
  };
}

function getPlainDateTimeMsAt(plainDateString: string, plainTimeString: string) {
  return toPlainDateTimeMs(Temporal.PlainDate.from(plainDateString).toPlainDateTime(plainTimeString));
}
