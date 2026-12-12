/**
 * Field calendar (issue #205): one row per field day on a common time-of-day axis, with audio, video, photos and diary
 * as marks. Feldspur only stacks the days; recognizing patterns is left to the researchers. Colour stands for the kind
 * of source, never for a quantity.
 *
 * The times are wall-clock times at the session's place (LocalMs). The axis converts them to the time of day, so days
 * with different dates lie on top of each other.
 *
 * Context: overview of all sessions. The marks per session are computed by `packages/media/src/methods-summary.ts`
 * (`calendarMarks`) in the main process. The UI draws the field calendar from them
 * (`apps/desktop/src/renderer/overview/`) and loads axis and labels from this file, imported as
 * `@feldspur/media/field-calendar`: therefore nothing that needs Node may appear here. The same representation as an
 * SVG file is written by `apps/desktop/src/main/ipc/project.ts` (`fieldCalendarSvg`).
 */
import type { SessionTranscript } from "./session-transcript.ts";

/** Wall-clock time at the session's place in ms, read as UTC (like LocalMs in the core). */
type LocalMs = number;
import { germanDate } from "./methods-table.ts";
import { htmlEscape } from "./xml.ts";
import { dayStartMs } from "@feldspur/core/time";

export type CalendarKind = "audio" | "video" | "photo" | "diary";

/** A mark: recording (range), photo or diary entry (point in time). */
export interface CalendarMark {
  kind: CalendarKind;
  /** For a point in time `fromMs` and `toMs` are equal. */
  fromMs: LocalMs;
  toMs: LocalMs;
}

/** One row of the field calendar: a session (`FieldSession`) with its marks. */
export interface CalendarDay {
  /** Date of the session as “YYYY-MM-DD”. */
  date: string;
  title: string;
  place: string;
  marks: CalendarMark[];
}

/** Kinds in the order of their tracks within a row (top to bottom) and of the legend. */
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
 * What belongs to a session's day: from 12:00 on the previous day to 12:00 on the next day (night shifts across
 * midnight included). A position far outside (camera clock reset to 2019, session date mistyped) is almost always an
 * error; otherwise it would stay on an axis spanning years and make all days unreadable (#226).
 */
const NEAR_FROM = -12 * HOUR;
const NEAR_TO = 36 * HOUR;

/** Does the time (LocalMs) lie on the session's day or in the night before or after? */
export const nearDay = (date: string, t: number): boolean => {
  const d = ofDay(date, t);
  return d >= NEAR_FROM && d <= NEAR_TO;
};

/** Sources on the timeline that lie far from the session's date (diary entries count with their page). */
export function farFromDate(transcript: SessionTranscript): number {
  const { input, resolvedTimeline } = transcript;
  const date = input.session.date;
  let n = 0;
  for (const source of input.sources) {
    const placement = source.partOf ? undefined : resolvedTimeline.placements.get(source.id);
    // Only what lies completely outside: a recording across the edge appears clipped in the field calendar.
    if (placement && (ofDay(date, placement.endMs) < NEAR_FROM || ofDay(date, placement.startMs) > NEAR_TO)) n++;
  }
  return n;
}

/**
 * Marks of a session. Diary entries stand at the noted-at time, as shown in the session transcript. What lies far from
 * the date (see `farFromDate`) stays outside; ranges reaching across the edge are clipped there.
 */
export function calendarMarks(transcript: SessionTranscript): CalendarMark[] {
  const { input, resolvedTimeline } = transcript;
  const date = input.session.date;
  const from = dayStart(date) + NEAR_FROM;
  const to = dayStart(date) + NEAR_TO;
  const clip = (m: CalendarMark): CalendarMark[] =>
    m.toMs < from || m.fromMs > to ? [] : [{ ...m, fromMs: Math.max(from, m.fromMs), toMs: Math.min(to, m.toMs) }];
  const marks: CalendarMark[] = [];
  for (const source of input.sources) {
    if (source.partOf || (source.kind !== "audio" && source.kind !== "video" && source.kind !== "photo")) continue;
    const placement = resolvedTimeline.placements.get(source.id);
    if (placement)
      marks.push({
        kind: source.kind,
        fromMs: placement.startMs,
        toMs: source.kind === "photo" ? placement.startMs : placement.endMs,
      });
  }
  for (const diaryPlacement of resolvedTimeline.diary.values())
    marks.push({ kind: "diary", fromMs: diaryPlacement.notedAtMs, toMs: diaryPlacement.notedAtMs });
  // Ranges first so points lie on top; otherwise by time.
  return marks
    .flatMap(clip)
    .sort((a, b) => Number(a.fromMs === a.toMs) - Number(b.fromMs === b.toMs) || a.fromMs - b.fromMs);
}

/** Midnight of the date as LocalMs. */
export const dayStart = (date: string): number => dayStartMs(date);

/** Time of day in ms (larger than 24 h past midnight). */
export const ofDay = (date: string, t: number): number => t - dayStart(date);

/**
 * Axis for all days: full hours around the earliest and latest mark, at least two hours wide. Without marks 8 to 18, so
 * the rows do not stand empty in nowhere.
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

/** “10” for 10:00; past midnight “+1 02”. */
export function hourLabel(ms: number): string {
  const days = Math.floor(ms / DAY);
  const h = Math.floor((ms - days * DAY) / HOUR);
  return `${days > 0 ? `+${days} ` : days < 0 ? `${days} ` : ""}${String(h).padStart(2, "0")}`;
}

/** Colours of the kinds as in the app (light theme), for a graphic on a white background. */
const KIND_FILL: Record<CalendarKind, string> = {
  video: "#3b5d85",
  audio: "#44692f",
  photo: "#7e4877",
  diary: "#8e5524",
};

/** Shorten text to a number of characters; SVG does not wrap and knows no font width. */
const fit = (s: string, max: number) => (s.length > max ? `${s.slice(0, max - 1).trimEnd()}…` : s);

const esc = htmlEscape;

/**
 * The field calendar as an SVG graphic, e.g. for the methods section: time-of-day axis at the top, one row per day with
 * date, title and place, inside it one track per kind. Self-contained (no fonts, no external references).
 */
export function fieldCalendarSvg(days: CalendarDay[]): string {
  const axis = calendarAxis(days);
  // The left column grows with the longest title (roughly 7 px per character), so nothing reaches into the tracks;
  // only very long titles are shortened. The axis always keeps the same width.
  const MAX_CHARS = 56;
  const longest = Math.max(0, ...days.map((d) => Math.max(d.title.length, d.place.length + 13)));
  const LEFT = Math.round(Math.min(Math.max(240, 32 + longest * 7), 32 + MAX_CHARS * 7));
  const W = LEFT + 720;
  // Space on the right for half the label of the last hour.
  const RIGHT = 28;
  const TOP = 44;
  const LANE = 7;
  const ROW = CALENDAR_KINDS.length * LANE + 18;
  const LEGEND = 30;
  const H = TOP + days.length * ROW + LEGEND;
  const x = (ms: number) => LEFT + ((ms - axis.fromMs) / (axis.toMs - axis.fromMs)) * (W - LEFT - RIGHT);
  /** Diamond for a photo, around (cx, cy). */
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
    // Title at the top, date and place below (as in the app); both shortened so nothing reaches into the tracks.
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
