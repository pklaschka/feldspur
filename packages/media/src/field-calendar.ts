/**
 * Feldkalender (Issue #205): je Feldtag eine Zeile auf einer gemeinsamen Uhrzeit-Achse, mit Ton, Video, Fotos und
 * Tagebuch als Marken. Feldspur legt die Tage nur untereinander; Muster zu erkennen bleibt bei den Forschenden. Farbe
 * steht für die Art der Quelle, nie für eine Menge.
 *
 * Die Zeiten sind Wanduhrzeiten am Einsatzort (LocalMs). Die Achse rechnet sie auf die Uhrzeit des Tages um, damit
 * Tage mit verschiedenem Datum übereinander liegen.
 *
 * Einordnung: Übersicht aller Einsätze. Die Marken je Einsatz rechnet `packages/media/src/methods-summary.ts`
 * (`calendarMarks`) im Main-Prozess. Die Oberfläche zeichnet daraus den Feldkalender
 * (`apps/desktop/src/renderer/overview/`) und lädt dafür Achse und Beschriftung aus dieser Datei, eingebunden als
 * `@feldspur/media/field-calendar`: Deshalb darf hier nichts stehen, was Node braucht. Dieselbe Darstellung als
 * SVG-Datei schreibt `apps/desktop/src/main/ipc/project.ts` (`fieldCalendarSvg`).
 */
import type { SessionTranscript } from "./session-transcript.ts";

/** Wanduhrzeit am Einsatzort in ms, gelesen als UTC (wie LocalMs im Kern). */
type LocalMs = number;
import { germanDate } from "./methods-table.ts";
import { htmlEscape } from "./xml.ts";
import { dayStartMs } from "@feldspur/core/time";

export type CalendarKind = "audio" | "video" | "photo" | "diary";

/** Eine Marke: Aufnahme (Bereich), Foto oder Tagebucheintrag (Zeitpunkt). */
export interface CalendarMark {
  kind: CalendarKind;
  /** Bei einem Zeitpunkt sind `fromMs` und `toMs` gleich. */
  fromMs: LocalMs;
  toMs: LocalMs;
}

/** Eine Zeile des Feldkalenders: ein Einsatz (`FieldSession`) mit seinen Marken. */
export interface CalendarDay {
  /** Datum des Einsatzes als „JJJJ-MM-TT“. */
  date: string;
  title: string;
  place: string;
  marks: CalendarMark[];
}

/** Arten in der Reihenfolge ihrer Spuren innerhalb einer Zeile (von oben nach unten) und der Legende. */
export const CALENDAR_KINDS: CalendarKind[] = ["audio", "video", "photo", "diary"];
export const CALENDAR_LABEL: Record<CalendarKind, string> = {
  audio: "Ton",
  video: "Video",
  photo: "Fotos",
  diary: "Tagebuch",
};

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

/**
 * Was zum Tag eines Einsatzes gehört: von 12 Uhr am Vortag bis 12 Uhr am Folgetag (Nachtschichten über Mitternacht
 * eingeschlossen). Eine Lage weit außerhalb (Kamerauhr auf 2019 zurückgesetzt, Datum des Einsatzes vertippt) ist
 * fast immer ein Fehler; sie bliebe sonst auf einer Achse über Jahre stehen und machte alle Tage unlesbar (#226).
 */
const NEAR_FROM = -12 * HOUR;
const NEAR_TO = 36 * HOUR;

/** Liegt die Zeit (LocalMs) am Tag des Einsatzes oder in der Nacht davor bzw. danach? */
export const nearDay = (date: string, t: number): boolean => {
  const d = ofDay(date, t);
  return d >= NEAR_FROM && d <= NEAR_TO;
};

/** Quellen auf der Zeitachse, die weit weg vom Datum des Einsatzes liegen (Tagebucheinträge zählen mit ihrer Seite). */
export function farFromDate(transcript: SessionTranscript): number {
  const { input, resolved } = transcript;
  const date = input.session.date;
  let n = 0;
  for (const s of input.sources) {
    const p = s.partOf ? undefined : resolved.placements.get(s.id);
    // Nur, was ganz draußen liegt: Eine Aufnahme über den Rand steht gekappt im Feldkalender.
    if (p && (ofDay(date, p.endMs) < NEAR_FROM || ofDay(date, p.startMs) > NEAR_TO)) n++;
  }
  return n;
}

/**
 * Marken eines Einsatzes. Tagebucheinträge stehen zur Notierzeit, so wie im Einsatztranskript angezeigt. Was weit weg
 * vom Datum liegt (siehe `farFromDate`), bleibt draußen; Bereiche, die über den Rand reichen, werden dort gekappt.
 */
export function calendarMarks(transcript: SessionTranscript): CalendarMark[] {
  const { input, resolved } = transcript;
  const date = input.session.date;
  const from = dayStart(date) + NEAR_FROM;
  const to = dayStart(date) + NEAR_TO;
  const clip = (m: CalendarMark): CalendarMark[] =>
    m.toMs < from || m.fromMs > to ? [] : [{ ...m, fromMs: Math.max(from, m.fromMs), toMs: Math.min(to, m.toMs) }];
  const marks: CalendarMark[] = [];
  for (const s of input.sources) {
    if (s.partOf || (s.kind !== "audio" && s.kind !== "video" && s.kind !== "photo")) continue;
    const p = resolved.placements.get(s.id);
    if (p) marks.push({ kind: s.kind, fromMs: p.startMs, toMs: s.kind === "photo" ? p.startMs : p.endMs });
  }
  for (const d of resolved.diary.values()) marks.push({ kind: "diary", fromMs: d.notedAtMs, toMs: d.notedAtMs });
  // Bereiche zuerst, damit Punkte darüber liegen; sonst nach Zeit.
  return marks
    .flatMap(clip)
    .sort((a, b) => Number(a.fromMs === a.toMs) - Number(b.fromMs === b.toMs) || a.fromMs - b.fromMs);
}

/** Mitternacht des Datums als LocalMs. */
export const dayStart = (date: string): number => dayStartMs(date);

/** Uhrzeit des Tages in ms (über Mitternacht hinaus größer als 24 h). */
export const ofDay = (date: string, t: number): number => t - dayStart(date);

/**
 * Achse für alle Tage: volle Stunden um die früheste und späteste Marke, mindestens zwei Stunden breit. Ohne Marken
 * 8 bis 18 Uhr, damit die Zeilen nicht leer im Nichts stehen.
 */
export function calendarAxis(days: CalendarDay[]): { fromMs: number; toMs: number; ticks: number[] } {
  let lo = Infinity;
  let hi = -Infinity;
  for (const d of days)
    for (const m of d.marks) {
      lo = Math.min(lo, ofDay(d.date, m.fromMs));
      hi = Math.max(hi, ofDay(d.date, m.toMs));
    }
  if (!Number.isFinite(lo)) [lo, hi] = [8 * HOUR, 18 * HOUR];
  let fromMs = Math.floor(lo / HOUR) * HOUR;
  let toMs = Math.ceil(hi / HOUR) * HOUR;
  if (toMs - fromMs < 2 * HOUR) {
    fromMs = Math.max(fromMs - HOUR, Math.min(0, fromMs));
    toMs = fromMs + 2 * HOUR;
  }
  const span = toMs - fromMs;
  const step = span > 12 * HOUR ? 3 * HOUR : span > 6 * HOUR ? 2 * HOUR : HOUR;
  const ticks: number[] = [];
  for (let t = Math.ceil(fromMs / step) * step; t <= toMs; t += step) ticks.push(t);
  return { fromMs, toMs, ticks };
}

/** „10“ für 10 Uhr; über Mitternacht „+1 02“. */
export function hourLabel(ms: number): string {
  const days = Math.floor(ms / DAY);
  const h = Math.floor((ms - days * DAY) / HOUR);
  return `${days > 0 ? `+${days} ` : days < 0 ? `${days} ` : ""}${String(h).padStart(2, "0")}`;
}

/** Farben der Arten wie in der App (helles Thema), für eine Grafik auf weißem Grund. */
const KIND_FILL: Record<CalendarKind, string> = {
  video: "#3b5d85",
  audio: "#44692f",
  photo: "#7e4877",
  diary: "#8e5524",
};

/** Text auf eine Zeichenzahl kürzen; SVG bricht nicht um und kennt keine Breite der Schrift. */
const fit = (s: string, max: number) => (s.length > max ? `${s.slice(0, max - 1).trimEnd()}…` : s);

const esc = htmlEscape;

/**
 * Der Feldkalender als SVG-Grafik, etwa für den Methodenteil: Uhrzeit-Achse oben, je Tag eine Zeile mit Datum, Titel
 * und Ort, darin eine Spur je Art. Eigenständig (keine Schriften, keine Verweise nach außen).
 */
export function fieldCalendarSvg(days: CalendarDay[]): string {
  const axis = calendarAxis(days);
  // Die linke Spalte wächst mit dem längsten Titel (grob 7 px je Zeichen), damit nichts in die Spuren ragt;
  // erst sehr lange Titel werden gekürzt. Die Achse bleibt immer gleich breit.
  const MAX_CHARS = 56;
  const longest = Math.max(0, ...days.map((d) => Math.max(d.title.length, d.place.length + 13)));
  const LEFT = Math.round(Math.min(Math.max(240, 32 + longest * 7), 32 + MAX_CHARS * 7));
  const W = LEFT + 720;
  // Rechts Platz für die halbe Beschriftung der letzten Stunde.
  const RIGHT = 28;
  const TOP = 44;
  const LANE = 7;
  const ROW = CALENDAR_KINDS.length * LANE + 18;
  const LEGEND = 30;
  const H = TOP + days.length * ROW + LEGEND;
  const x = (ms: number) => LEFT + ((ms - axis.fromMs) / (axis.toMs - axis.fromMs)) * (W - LEFT - RIGHT);
  /** Raute für ein Foto, um (cx, cy). */
  const diamond = (cx: number, cy: number) =>
    `<rect x="${(cx - 3).toFixed(1)}" y="${(cy - 3).toFixed(1)}" width="6" height="6" transform="rotate(45 ${cx.toFixed(1)} ${cy.toFixed(1)})" fill="${KIND_FILL.photo}"/>`;
  const font = `font-family="system-ui, -apple-system, 'Segoe UI', sans-serif"`;
  const out: string[] = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" ${font} font-size="12">`,
    `<title>Feldkalender: ${days.length} ${days.length === 1 ? "Einsatz" : "Einsätze"} auf einer Uhrzeit-Achse</title>`,
    `<rect width="${W}" height="${H}" fill="#ffffff"/>`,
  ];
  for (const t of axis.ticks) {
    out.push(
      `<line x1="${x(t).toFixed(1)}" y1="${TOP - 8}" x2="${x(t).toFixed(1)}" y2="${TOP + days.length * ROW}" stroke="#d7dccf" stroke-width="1"/>`,
      `<text x="${x(t).toFixed(1)}" y="${TOP - 14}" text-anchor="middle" fill="#5b5d53">${hourLabel(t)}:00</text>`,
    );
  }
  days.forEach((d, i) => {
    const y = TOP + i * ROW;
    if (i > 0) out.push(`<line x1="16" y1="${y}" x2="${W - RIGHT}" y2="${y}" stroke="#e6e8df" stroke-width="1"/>`);
    // Titel oben, Datum und Ort darunter (wie in der App); beides gekürzt, damit nichts in die Spuren ragt.
    out.push(
      `<text x="16" y="${y + 15}" fill="#26241f" font-weight="600">${esc(fit(d.title, MAX_CHARS))}</text>`,
      `<text x="16" y="${y + 30}" fill="#5b5d53">${esc(fit(d.place ? `${germanDate(d.date)} · ${d.place}` : germanDate(d.date), MAX_CHARS))}</text>`,
    );
    for (const m of d.marks) {
      const lane = CALENDAR_KINDS.indexOf(m.kind);
      const ly = y + 9 + lane * LANE;
      const x1 = x(ofDay(d.date, m.fromMs));
      const x2 = x(ofDay(d.date, m.toMs));
      out.push(
        m.kind === "photo"
          ? diamond(x1, ly + (LANE - 1) / 2)
          : m.fromMs === m.toMs
            ? `<rect x="${(x1 - 1).toFixed(1)}" y="${ly - 1}" width="2" height="${LANE + 1}" fill="${KIND_FILL[m.kind]}"/>`
            : `<rect x="${x1.toFixed(1)}" y="${ly}" width="${Math.max(2, x2 - x1).toFixed(1)}" height="${LANE - 1}" rx="1" fill="${KIND_FILL[m.kind]}"/>`,
      );
    }
  });
  let lx = LEFT;
  const ly = TOP + days.length * ROW + 20;
  for (const k of CALENDAR_KINDS) {
    out.push(
      k === "photo"
        ? diamond(lx + 6, ly - 4)
        : k === "diary"
          ? `<rect x="${lx + 5}" y="${ly - 10}" width="2" height="11" fill="${KIND_FILL[k]}"/>`
          : `<rect x="${lx}" y="${ly - 7}" width="14" height="6" rx="1" fill="${KIND_FILL[k]}"/>`,
      `<text x="${lx + 19}" y="${ly}" fill="#26241f">${CALENDAR_LABEL[k]}</text>`,
    );
    lx += 17 + CALENDAR_LABEL[k].length * 7 + 22;
  }
  out.push("</svg>");
  return out.join("\n") + "\n";
}
