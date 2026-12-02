/**
 * Ortszeit (`packages/core/src/time.ts`): lesen und schreiben, Dauern als Text und die Umrechnung zwischen UTC und
 * der Ortszeit einer Zeitzone.
 */
import { describe, expect, it } from "vite-plus/test";
import {
  dayStartMs,
  formatClock,
  formatDuration,
  formatLocal,
  isCalendarDate,
  isValidLocal,
  localMs,
  localToUtc,
  nowIso,
  parseLocal,
  utcToLocal,
} from "../src/time.ts";

describe("Ortszeit", () => {
  it("liest und schreibt Ortszeiten verlustfrei", () => {
    const t = parseLocal("2026-09-14T10:15:00");
    expect(t).toBe(localMs(2026, 9, 14, 10, 15));
    expect(formatLocal(t)).toBe("2026-09-14T10:15:00");
    expect(formatLocal(parseLocal("2026-09-14 10:15:00.25"))).toBe("2026-09-14T10:15:00.250");
    expect(formatClock(t)).toBe("10:15:00");
  });

  it("lehnt unmögliche Daten ab", () => {
    expect(() => parseLocal("2026-02-30T10:00:00")).toThrow(/Ungültig/);
    expect(() => parseLocal("gestern")).toThrow();
  });

  it.each`
    ms                         | vorzeichen | text
    ${-167_000}                | ${false}   | ${"−2:47"}
    ${4_000}                   | ${true}    | ${"+0:04"}
    ${3_723_000}               | ${false}   | ${"1:02:03"}
    ${86_400_000 + 7_200_000}  | ${true}    | ${"+1 Tag 2:00:00"}
    ${-3 * 86_400_000 - 5_000} | ${false}   | ${"−3 Tage 0:00:05"}
  `("Abweichung $ms ms steht als $text", ({ ms, vorzeichen, text }) => {
    expect(formatDuration(ms, { sign: vorzeichen })).toBe(text);
  });

  it.each`
    utc                             | ortszeit                 | jahreszeit
    ${Date.UTC(2026, 8, 14, 8, 15)} | ${"2026-09-14T10:15:00"} | ${"Sommerzeit"}
    ${Date.UTC(2026, 11, 1, 9, 0)}  | ${"2026-12-01T10:00:00"} | ${"Winterzeit"}
  `("rechnet UTC in Berliner Ortszeit um ($jahreszeit) und zurück", ({ utc, ortszeit }) => {
    expect(formatLocal(utcToLocal(utc, "Europe/Berlin"))).toBe(ortszeit);
    expect(localToUtc(parseLocal(ortszeit), "Europe/Berlin")).toBe(utc);
  });

  it.each`
    fall                                  | ortszeit                 | utc
    ${"doppelte Stunde: die frühere"}     | ${"2026-10-25T02:30:00"} | ${"2026-10-25T00:30:00.000Z"}
    ${"kurz vor der doppelten Stunde"}    | ${"2026-10-25T01:59:59"} | ${"2026-10-24T23:59:59.000Z"}
    ${"nach der doppelten Stunde"}        | ${"2026-10-25T03:00:00"} | ${"2026-10-25T02:00:00.000Z"}
    ${"fehlende Stunde: eine später"}     | ${"2026-03-29T02:30:00"} | ${"2026-03-29T01:30:00.000Z"}
    ${"kurz vor der fehlenden Stunde"}    | ${"2026-03-29T01:59:59"} | ${"2026-03-29T00:59:59.000Z"}
    ${"nach der fehlenden Stunde"}        | ${"2026-03-29T03:00:00"} | ${"2026-03-29T01:00:00.000Z"}
    ${"halbe Stunde Abweichung (Indien)"} | ${"2026-09-14T15:45:00"} | ${"2026-09-14T10:15:00.000Z"}
  `("Zeitumstellung, $fall: $ortszeit ist $utc", ({ ortszeit, utc }) => {
    const zone = utc.endsWith("10:15:00.000Z") ? "Asia/Kolkata" : "Europe/Berlin";
    expect(new Date(localToUtc(parseLocal(ortszeit), zone)).toISOString()).toBe(utc);
  });

  it("behält Millisekunden und ihre Bruchteile beim Umrechnen", () => {
    const utc = Date.UTC(2026, 8, 14, 8, 15, 0, 250) + 0.5;
    expect(utcToLocal(utc, "Europe/Berlin")).toBe(utc + 2 * 3_600_000);
    expect(localToUtc(utc + 2 * 3_600_000, "Europe/Berlin")).toBe(utc);
  });

  it("lässt Felder außerhalb ihres Bereichs überlaufen, statt zu werfen", () => {
    expect(formatLocal(localMs(2026, 9, 14, 24))).toBe("2026-09-15T00:00:00");
    expect(formatLocal(localMs(2026, 2, 31))).toBe("2026-03-03T00:00:00");
    expect(formatLocal(localMs(2026, 9, 14, 10, 15, 0, 1500))).toBe("2026-09-14T10:15:01.500");
  });

  it("lässt Felder auch nach unten überlaufen und schneidet Bruchteile ab", () => {
    expect(formatLocal(localMs(2026, 9, 14, -1))).toBe("2026-09-13T23:00:00");
    expect(formatLocal(localMs(2026, 3, 0))).toBe("2026-02-28T00:00:00");
    expect(formatLocal(localMs(2026, 0, 5))).toBe("2025-12-05T00:00:00");
    expect(formatLocal(localMs(2026, 9, 14, 10, 15, 30.5))).toBe("2026-09-14T10:15:30");
  });

  it("wirft bei Unsinn nicht, sondern rechnet und schreibt NaN", () => {
    expect(localMs(Number.NaN, 9, 14)).toBeNaN();
    expect(formatClock(Number.NaN)).toBe("NaN:NaN:NaN");
    expect(formatLocal(Number.POSITIVE_INFINITY)).toBe("NaN-NaN-NaNTNaN:NaN:NaN");
  });

  it("schneidet Bruchteile einer Millisekunde beim Anzeigen ab, statt zu runden", () => {
    expect(formatClock(999.6)).toBe("00:00:00");
    expect(formatLocal(0.5)).toBe("1970-01-01T00:00:00");
  });

  it("erkennt Daten, die es nicht gibt", () => {
    expect(isValidLocal(2026, 2, 28)).toBe(true);
    expect(isValidLocal(2026, 2, 29)).toBe(false);
    expect(isValidLocal(2028, 2, 29)).toBe(true);
    expect(isValidLocal(2026, 9, 14, 24)).toBe(false);
    expect(isCalendarDate("2026-09-14")).toBe(true);
    expect(isCalendarDate("2026-02-31")).toBe(false);
    expect(isCalendarDate("14.09.2026")).toBe(false);
  });

  it("rechnet Mitternacht eines Kalenderdatums, auch für ein Datum, das es nicht gibt", () => {
    expect(formatLocal(dayStartMs("2026-09-14"))).toBe("2026-09-14T00:00:00");
    expect(formatLocal(dayStartMs("2026-02-31"))).toBe("2026-03-03T00:00:00");
    expect(dayStartMs("gestern")).toBeNaN();
    expect(dayStartMs("2026-00-10")).toBeNaN();
    expect(dayStartMs("2026-13-01")).toBeNaN();
    expect(dayStartMs("2026-02-00")).toBeNaN();
  });

  it("stempelt jetzt als UTC mit Millisekunden", () => {
    expect(nowIso()).toMatch(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/);
  });
});
