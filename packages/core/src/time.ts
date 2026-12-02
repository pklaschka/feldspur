/**
 * Zeitdarstellung in Feldspur.
 *
 * Alle Uhrzeiten auf der Zeitachse sind „Ortszeit des Einsatzes“: die Wanduhrzeit
 * am Ort, ohne Zeitzone. Intern als Millisekunden gespeichert, so gelesen, als wäre
 * die Ortszeit UTC (`LocalMs`). Damit bleibt die Rechnung innerhalb eines Feldtags
 * einfache Addition, auch über eine Sommerzeit-Umstellung hinweg wird nichts
 * verschoben, was das Gerät angezeigt hat.
 *
 * Grundlage für alles andere: Zeitbelege, Lagen, Episoden und Montage rechnen in `LocalMs`. Nur beim Lesen von
 * UTC-Zeitstempeln und bei Geräten mit eigener Zeitzone wird umgerechnet (`utcToLocal`, `localToUtc`). Ohne Node,
 * auch die Oberfläche nutzt die Datei (`@feldspur/core/time`).
 */
import { bug } from "./errors.ts";

/** Wanduhrzeit am Einsatzort in ms, gelesen als UTC. */
export type LocalMs = number;

const LOCAL_RE = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2})(?:[.,](\d{1,3}))?)?$/;

/**
 * LocalMs als Kalenderdatum mit Uhrzeit, ohne Zone. Der Umweg über UTC ist nur das Lesen der Zahl: `LocalMs` zählt
 * die Wanduhrzeit so, als wäre sie UTC. Bruchteile einer Millisekunde fallen weg (abgeschnitten wie bei `Date`,
 * damit eine Anzeige nicht kurz vor der vollen Sekunde schon die nächste zeigt).
 */
function toPlain(t: LocalMs): Temporal.PlainDateTime {
  return Temporal.Instant.fromEpochMilliseconds(Math.floor(t)).toZonedDateTimeISO("UTC").toPlainDateTime();
}

const MS = { day: 86_400_000, hour: 3_600_000, minute: 60_000, second: 1000 };

/**
 * Datum und Uhrzeit (Monat 1–12) → LocalMs. Prüft nichts; dafür gibt es `isValidLocal`. Felder außerhalb ihres
 * Bereichs laufen über, auch nach unten (Stunde 24 ist 0 Uhr am Folgetag, Stunde −1 ist 23 Uhr am Vortag, der
 * 31. Februar der 3. März, Tag 0 der letzte Tag des Vormonats), damit Rechnungen wie „Stunde plus 1“ ohne Sonderfall
 * auskommen. Bruchteile werden abgeschnitten. Wirft nicht: Ist ein Feld keine endliche Zahl, kommt NaN heraus.
 */
export function localMs(year: number, month: number, day: number, hour = 0, minute = 0, second = 0, ms = 0): LocalMs {
  const fields = [year, month, day, hour, minute, second, ms];
  if (!fields.every(Number.isFinite)) return Number.NaN;
  const [y, mo, d, h, mi, s, f] = fields.map(Math.trunc) as [number, number, number, number, number, number, number];
  // Monate über den Kalender (verschieden lang), alles Kleinere als feste Spanne in Millisekunden.
  const monthStart = new Temporal.PlainDate(y, 1, 1).add({ months: mo - 1 }).toZonedDateTime("UTC").epochMilliseconds;
  return monthStart + (d - 1) * MS.day + h * MS.hour + mi * MS.minute + s * MS.second + f;
}

/** Prüft, ob die Felder ein echtes Datum ergeben (kein 31. Februar). */
export function isValidLocal(year: number, month: number, day: number, hour = 0, minute = 0, second = 0): boolean {
  try {
    Temporal.PlainDateTime.from({ year, month, day, hour, minute, second }, { overflow: "reject" });
    return true;
  } catch {
    return false;
  }
}

/** Prüft ein Kalenderdatum in der Form "2026-09-14" (kein 31. Februar). */
export function isCalendarDate(text: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  return !!m && isValidLocal(Number(m[1]), Number(m[2]), Number(m[3]));
}

/**
 * Mitternacht eines Kalenderdatums ("2026-09-14") als LocalMs. Wirft nicht: Ein Tag, den der Monat nicht hat
 * (31. Februar), läuft über wie in `localMs`; alles andere (Monat 0 oder 13, Tag 0, kein Datum) ergibt NaN. Ältere
 * Projektdateien können solche Daten enthalten.
 */
export function dayStartMs(date: string): LocalMs {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!m) return Number.NaN;
  const [year, month, day] = [Number(m[1]), Number(m[2]), Number(m[3])];
  return month >= 1 && month <= 12 && day >= 1 && day <= 31 ? localMs(year, month, day) : Number.NaN;
}

/** "2026-09-14T10:15:00" oder "2026-09-14 10:15:00.250" → LocalMs. */
export function parseLocal(text: string): LocalMs {
  const m = LOCAL_RE.exec(text.trim());
  if (!m) throw bug("core/time", `Keine Ortszeit: "${text}"`);
  const [y, mo, d, h, mi, s = "0", frac = "0"] = m.slice(1) as string[];
  const parts = [y, mo, d, h, mi, s].map(Number) as [number, number, number, number, number, number];
  if (!isValidLocal(...parts)) throw bug("core/time", `Ungültige Ortszeit: "${text}"`);
  return localMs(...parts, Number(frac.padEnd(3, "0")));
}

const pad = (n: number, w = 2) => String(n).padStart(w, "0");

// Keine Zeit (NaN, unendlich): Die Anzeige schreibt das hin, statt zu werfen, wie zuvor mit `Date`.
const NO_CLOCK = "NaN:NaN:NaN";
const NO_TIME = "NaN-NaN-NaN";

/** LocalMs → "2026-09-14T10:15:00" (mit `.sss`, wenn nötig oder gewünscht). */
export function formatLocal(t: LocalMs, opts: { ms?: boolean } = {}): string {
  if (!Number.isFinite(t)) return `${NO_TIME}T${NO_CLOCK}`;
  const p = toPlain(t);
  return p.toString({ fractionalSecondDigits: opts.ms || p.millisecond ? 3 : 0 });
}

/** LocalMs → "10:15:00". */
export function formatClock(t: LocalMs): string {
  if (!Number.isFinite(t)) return NO_CLOCK;
  return toPlain(t).toPlainTime().toString({ fractionalSecondDigits: 0 });
}

/** Dauer in ms → "−2:47" / "+0:04" / "1:02:03". */
export function formatDuration(ms: number, opts: { sign?: boolean } = {}): string {
  const sign = ms < 0 ? "−" : opts.sign ? "+" : "";
  let s = Math.round(Math.abs(ms) / 1000);
  const d = Math.floor(s / 86_400);
  s -= d * 86_400;
  const h = Math.floor(s / 3600);
  s -= h * 3600;
  const m = Math.floor(s / 60);
  s -= m * 60;
  // Ab einem Tag (falsch gestellte Uhren): „+3 Tage 2:00:00“.
  if (d) return `${sign}${d} ${d === 1 ? "Tag" : "Tage"} ${h}:${pad(m)}:${pad(s)}`;
  return h ? `${sign}${h}:${pad(m)}:${pad(s)}` : `${sign}${m}:${pad(s)}`;
}

/**
 * Echte UTC-Zeit → Wanduhrzeit in der Zeitzone (IANA, z. B. "Europe/Berlin"). Bruchteile einer Millisekunde bleiben
 * erhalten: Gerechnet wird nur die Abweichung der Zone zu diesem Zeitpunkt.
 */
export function utcToLocal(utcMs: number, timeZone: string): LocalMs {
  const at = Temporal.Instant.fromEpochMilliseconds(Math.floor(utcMs)).toZonedDateTimeISO(timeZone);
  return utcMs + at.offsetNanoseconds / 1e6;
}

/**
 * Wanduhrzeit in der Zeitzone → UTC. Die Zeitumstellung ist ausdrücklich geregelt:
 *
 * - **Doppelte Stunde** (Ende der Sommerzeit, 02:30 gibt es zweimal): Die frühere gewinnt.
 * - **Fehlende Stunde** (Beginn der Sommerzeit, 02:30 gibt es nicht): Die Uhrzeit wird mit der Abweichung vor der
 *   Umstellung gelesen und landet damit eine Stunde später auf der Wanduhr (02:30 wird 03:30 Sommerzeit). Das ist
 *   die Zeit, die eine nicht umgestellte Uhr in diesem Moment zeigt.
 *
 * Beides entspricht `disambiguation: "compatible"` von Temporal.
 */
export function localToUtc(t: LocalMs, timeZone: string): number {
  const whole = Math.floor(t);
  const utc = toPlain(whole).toZonedDateTime(timeZone, { disambiguation: "compatible" }).epochMilliseconds;
  return utc + (t - whole);
}

/** Jetzt als UTC-Zeitstempel für die Projektdatei und die Ausgabe: "2026-09-14T08:15:00.123Z". */
export function nowIso(): string {
  return Temporal.Now.instant().toString({ fractionalSecondDigits: 3 });
}
