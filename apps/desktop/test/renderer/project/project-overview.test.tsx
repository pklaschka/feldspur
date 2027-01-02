// @vitest-environment happy-dom
/**
 * The project overview (`apps/desktop/src/renderer/project/overview/Overview.tsx`): field calendar and key figures, and the
 * arithmetic behind the calendar (`calendar.ts`).
 */
import { getCalendarAxis, getDayStart } from "@feldspur/media/field-calendar";
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { PROJECT } from "../../../src/renderer/gallery/fixtures/session-fixture.ts";
import { OVERVIEW } from "../../../src/renderer/gallery/fixtures/overview-fixture.ts";
import { setLocale } from "../../../src/renderer/i18n/locale.ts";
import {
  formatFromDayStartMsLabel,
  getAxisPercent,
  getCalendarDays,
  getPlainDateTimeMsAt,
  groupSessionsByPlace,
} from "../../../src/renderer/project/model/calendar.ts";
import { click, closeApps, createSessionView, getShowInFolderName, openApp, settle } from "../shell/shell-app.tsx";

const HOUR = 3_600_000;
const [FIRST, SECOND, THIRD] = OVERVIEW.sessions as [
  (typeof OVERVIEW.sessions)[0],
  (typeof OVERVIEW.sessions)[0],
  (typeof OVERVIEW.sessions)[0],
];

beforeEach(() => {
  setLocale("de");
  localStorage.clear();
});
afterEach(closeApps);

describe("arithmetic of the field calendar", () => {
  it("groups the sessions by place, in the order of each place's first day, those without a place last", () => {
    const createSessionAt = (place: string, date: string) => ({ ...FIRST, place, date });
    const groups = groupSessionsByPlace([
      createSessionAt("", "2026-09-01"),
      createSessionAt("Zoo", "2026-09-02"),
      createSessionAt("Hafen", "2026-09-03"),
      createSessionAt(" Zoo ", "2026-09-04"),
    ]);
    expect(groups.map((group) => [group.place, group.sessions.map((session) => session.date)])).toEqual([
      ["Zoo", ["2026-09-02", "2026-09-04"]],
      ["Hafen", ["2026-09-03"]],
      ["", ["2026-09-01"]],
    ]);
  });

  it("labels a time of day, also past midnight", () => {
    expect(formatFromDayStartMsLabel(10 * HOUR + 42 * 60_000)).toBe("10:42");
    expect(formatFromDayStartMsLabel(26 * HOUR + 15 * 60_000)).toBe("+1 02:15");
  });

  it("places a time on the axis in percent", () => {
    const axis = { startFromDayStartMs: 9 * HOUR, endFromDayStartMs: 13 * HOUR, ticks: [] };
    expect(getAxisPercent(axis, 9 * HOUR)).toBe(0);
    expect(getAxisPercent(axis, 10 * HOUR)).toBe(25);
    expect(getAxisPercent(axis, 13 * HOUR)).toBe(100);
  });

  it("reads the clock time of a click from its place in the track; the keyboard gets the first mark", () => {
    const axis = { startFromDayStartMs: 9 * HOUR, endFromDayStartMs: 13 * HOUR, ticks: [] };
    expect(getPlainDateTimeMsAt(FIRST, axis, 0.5)).toBe(getDayStart(FIRST.date) + 11 * HOUR);
    expect(getPlainDateTimeMsAt(FIRST, axis, null)).toBe(getDayStart(FIRST.date) + 10 * HOUR);
    expect(getPlainDateTimeMsAt(THIRD, axis, null)).toBeUndefined();
  });
});

describe("field calendar", () => {
  it("shows one row per session with what was counted and what each still needs", async () => {
    await openPage();
    expect(getSectionByHeading("Feldkalender")).toBeDefined();
    expect(getCalendarRows().map((row) => row.textContent)).toEqual([
      expect.stringMatching(/Zoo, erster Tag14\.09\.2026 · Zoo8 Quellen · 96 ZeilenAusgabe aktuell$/),
      expect.stringMatching(
        /Zoo, zweiter Tag15\.09\.2026 · Zoo23 Quellen · 412 Zeilen2 Uhren ohne AbgleichAusgabe veraltet$/,
      ),
      expect.stringMatching(
        /21\.09\.2026 · ElefantenhausNoch nichts auf der ZeitachseNoch kein MaterialMaterial einsammeln$/,
      ),
      "Neuer Einsatz",
    ]);
    // And: beside the badges no links into the rooms, only the session's name leads into it
    const links = [...getCalendarRows()[1]!.querySelectorAll("a")].map((link) => link.getAttribute("href"));
    expect(links).toEqual(["/session/session-2"]);
  });

  it("offers “Neuer Einsatz” below the last session, which creates one like the key does", async () => {
    const createSession = vi.fn(async () => PROJECT);
    await openPage({ createSession });
    await click(getButton("Neuer Einsatz"));
    expect(createSession).toHaveBeenCalledWith({ title: "Neuer Einsatz", plainDateString: null, place: "" });
  });

  it("draws the marks of a day into its track", async () => {
    await openPage();
    const track = getCalendarRows()[0]!.querySelector("button")!;
    expect(track.getAttribute("aria-label")).toBe(
      "14.09.2026 Zoo, erster Tag: Zeitachse an der angeklickten Uhrzeit öffnen",
    );
    expect(track.querySelectorAll('[data-kind="audio"]')).toHaveLength(2);
    expect(track.querySelectorAll('[data-kind="video"]')).toHaveLength(1);
    expect(track.querySelectorAll('[data-kind="photo"]')).toHaveLength(3);
    expect(track.querySelectorAll('[data-kind="diary"]')).toHaveLength(1);
  });

  it("opens the session's timeline at the first mark when the track is chosen with the keyboard", async () => {
    const { history } = await openPage({ getSession: async (sessionId) => createSessionView(sessionId) });
    await click(getCalendarRows()[0]!.querySelector("button"));
    expect(history.location.pathname).toBe("/session/session-1/timeline/clocks");
    expect(history.location.search).toBe(`?plainDateTimeMs=${getDayStart("2026-09-14") + 10 * HOUR}`);
  });

  it("groups by place on request and remembers the choice", async () => {
    await openPage();
    await click(document.querySelector('main [role="switch"]'));
    const placeCaptions = getCalendarRows()
      .filter((li) => !li.querySelector("a, button"))
      .map((li) => li.textContent);
    expect(placeCaptions).toEqual(["Zoo2 Einsätze", "Elefantenhaus1 Einsatz"]);
    closeApps();
    await openPage();
    expect(document.querySelector<HTMLInputElement>('main [role="switch"]')?.checked).toBe(true);
  });

  it("saves the sessions with a tick as a graphic and says where", async () => {
    const saveFieldCalendar = vi.fn(async () => "/Bilder/Feldkalender.svg");
    await openPage({ saveFieldCalendar });
    await click(getCalendarRows()[2]!.querySelector('input[type="checkbox"]'));
    await click(getButton("Als Grafik speichern…"));
    expect(saveFieldCalendar).toHaveBeenCalledWith(getCalendarDays([FIRST, SECOND]));
    expect(getStatuses()).toEqual([`Gespeichert als Feldkalender.svg${getShowInFolderName()}`]);
  });

  it("keeps the axis over all days", () => {
    expect(getCalendarAxis(getCalendarDays(OVERVIEW.sessions))).toMatchObject({
      startFromDayStartMs: 9 * HOUR,
      endFromDayStartMs: 14 * HOUR,
    });
  });
});

describe("key figures", () => {
  it("shows the two tables over all sessions and the line that names the software", async () => {
    await openPage();
    const metrics = getSectionByHeading("Kennwerte für den Methodenteil");
    expect(metrics.textContent).toContain("zu allen 3 Einsätzen");
    expect(metrics.querySelectorAll("table")).toHaveLength(2);
    // And: the captions name the tables without standing between them, and sound is “Ton”
    expect(
      [...metrics.querySelectorAll("caption")].map((caption) => caption.hasAttribute("data-visually-hidden")),
    ).toEqual([true, true]);
    expect([...metrics.querySelectorAll("tbody td:first-child")].map((cell) => cell.textContent)).toContain("Ton");
    expect(metrics.textContent).toContain("FS-RBAV-DDHU-CP6G");
    expect(metrics.textContent).toContain("Zusammengeführt und ausgegeben mit Feldspur, Version 0.6.0");
  });

  it("says below the input table who was in the field (= „Forschende im Feld“)", async () => {
    await openPage();
    const metrics = getSectionByHeading("Kennwerte für den Methodenteil");
    expect(metrics.textContent).toMatch(/Forschende im Feld: \d\d\.\d\d\.: TA, TB/);
  });

  it("counts only the sessions with a tick", async () => {
    await openPage();
    await click(getCalendarRows()[1]!.querySelector('input[type="checkbox"]'));
    const metrics = getSectionByHeading("Kennwerte für den Methodenteil");
    expect(metrics.textContent).toContain("zu 2 von 3 Einsätzen mit Häkchen");
    expect(metrics.textContent).not.toContain("FS-53SQ-KK2P-9RTA");
    await click(getCalendarRows()[0]!.querySelector('input[type="checkbox"]'));
    await click(getCalendarRows()[2]!.querySelector('input[type="checkbox"]'));
    expect(metrics.querySelectorAll("table")).toHaveLength(0);
    expect(metrics.textContent).toContain("Kein Einsatz hat ein Häkchen.");
    expect(getButton("Als Tabelle für Word kopieren")?.hasAttribute("disabled")).toBe(true);
  });

  it("copies the tables as HTML with text, or as Markdown, and says so", async () => {
    const copyTable = vi.fn(async (_html: string, _text: string) => {});
    const copyText = vi.fn(async (_text: string) => {});
    await openPage({ copyTable, copyText });
    await click(getButton("Als Tabelle für Word kopieren"));
    expect(copyTable.mock.calls[0]![0]).toContain("<table");
    expect(copyTable.mock.calls[0]![1]).toContain("FS-RBAV-DDHU-CP6G");
    expect(getStatuses()).toEqual(["Kopiert. Einfügen ergibt in Word, LibreOffice und Pages echte Tabellen."]);
    await click(getButton("Als Markdown kopieren"));
    expect(copyText.mock.calls[0]![0]).toContain("| ");
    expect(getStatuses()).toEqual(["Als Markdown kopiert."]);
  });

  it("says when copying failed", async () => {
    await openPage({ copyTable: () => Promise.reject(new Error("no clipboard")) });
    await click(getButton("Als Tabelle für Word kopieren"));
    expect(getStatuses()).toEqual(["Kopieren hat nicht geklappt. Markiere die Tabellen und kopiere sie von Hand."]);
  });
});

describe("overview while counting", () => {
  it("says that the sessions are being counted", async () => {
    await openPage({ getProjectOverview: () => new Promise(() => {}) });
    expect(getStatuses()).toEqual(["Die Einsätze werden gezählt …"]);
  });

  it("shows the error when counting fails", async () => {
    await openPage({ getProjectOverview: () => Promise.reject(new Error("kaputt")) });
    await act(settle);
    expect(document.querySelector("main")?.textContent).toContain("Das hat nicht geklappt");
  });
});

function openPage(calls: Parameters<typeof openApp>[2] = {}) {
  return openApp("/overview", PROJECT, { getProjectOverview: async () => OVERVIEW, ...calls });
}
/**
 * The rows of the field calendar: the items of the first list on the page (the legend's list comes after it), the
 * entry “Neuer Einsatz” at its end included.
 */
function getCalendarRows() {
  return [
    ...(document.querySelector("main ul")?.querySelectorAll<HTMLElement>(":scope > li:not([aria-hidden])") ?? []),
  ];
}
function getSectionByHeading(heading: string) {
  return [...document.querySelectorAll("main section")].find(
    (section) => section.querySelector("h2")?.textContent === heading,
  )!;
}
function getButton(name: string) {
  return [...document.querySelectorAll("main button")].find((button) => button.textContent === name);
}
function getStatuses() {
  return [...document.querySelectorAll('main :is(output, [role="status"])')]
    .map((status) => status.textContent)
    .filter(Boolean);
}
