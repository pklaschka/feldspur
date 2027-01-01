/**
 * Field calendar (issue #205): one row per field day on a common time-of-day axis, with audio, video, photos and diary
 * as marks. Feldspur only stacks the days; recognizing patterns is left to the researchers. Color stands for the kind
 * of source, never for a quantity.
 *
 * The times are wall-clock times at the session's place (PlainDateTimeMs). The axis converts them to the time of day,
 * so days with different dates lie on top of each other.
 *
 * Context: overview of all sessions. The marks per session are computed by `packages/media/src/export/documents/methods-numbers.ts`
 * (`getCalendarMarks`) in the main process. The UI draws the field calendar from them
 * (`apps/desktop/src/renderer/project/overview/`) and loads axis and labels from this file, imported as
 * `@feldspur/media/field-calendar`: therefore nothing that needs Node may appear here. The same representation as an
 * SVG file is written by `apps/desktop/src/main/ipc/project.ts` (`createFieldCalendarSvg`).
 */

import { formatDate, getDayStartPlainDateTimeMs, toMilliseconds, type PlainDateTimeMs } from "@feldspur/core/time";
import type { SessionTranscript } from "../session-transcript/index.shared.ts";
import { escapeHtml } from "../xml.shared.ts";
import { OUTPUT_LOCALE } from "../output-locale.shared.ts";

export type CalendarMarkKind = "audio" | "video" | "photo" | "diary";

/** A mark: recording (range), photo or diary entry (point in time). */
export interface CalendarMark {
  calendarMarkKind: CalendarMarkKind;
  /** For a point in time `startPlainDateTimeMs` and `endPlainDateTimeMs` are equal. */
  startPlainDateTimeMs: PlainDateTimeMs;
  endPlainDateTimeMs: PlainDateTimeMs;
}

/** One row of the field calendar: a session (`FieldSession`) with its marks. */
export interface CalendarDay {
  /** Date of the session as “YYYY-MM-DD”. */
  date: string;
  /** The date is not known yet: the row names no day. */
  isDateUnknown: boolean;
  title: string;
  place: string;
  marks: CalendarMark[];
}

/** Kinds in the order of their tracks within a row (top to bottom) and of the legend. */
export const CALENDAR_MARK_KINDS: CalendarMarkKind[] = ["audio", "video", "photo", "diary"];
export const CALENDAR_MARK_KIND_LABEL: Record<CalendarMarkKind, string> = {
  audio: "Ton",
  video: "Video",
  photo: "Fotos",
  diary: "Tagebuch",
};

const HOUR = toMilliseconds({ hours: 1 });
const DAY = toMilliseconds({ hours: 24 });

/**
 * What belongs to a session's day: from 12:00 on the previous day to 12:00 on the next day (night shifts across
 * midnight included). A position far outside (camera clock reset to 2019, session date mistyped) is almost always an
 * error; otherwise it would stay on an axis spanning years and make all days unreadable (#226).
 */
const NEAR_FROM = toMilliseconds({ hours: -12 });
const NEAR_TO = toMilliseconds({ hours: 36 });

/** Colors of the kinds as in the app (light theme), for a graphic on a white background. */
const CALENDAR_MARK_KIND_FILL: Record<CalendarMarkKind, string> = {
  video: "#3b5d85",
  audio: "#44692f",
  photo: "#7e4877",
  diary: "#8e5524",
};

const esc = escapeHtml;

/** Does the time point (`plainDateTimeMs`) lie on the session's day or in the night before or after? */
export function isNearDate(plainDateString: string, plainDateTimeMs: PlainDateTimeMs): boolean {
  const fromDayStartMs = getFromDayStartMs(plainDateString, plainDateTimeMs);
  return fromDayStartMs >= NEAR_FROM && fromDayStartMs <= NEAR_TO;
}

/** Sources on the timeline that lie far from the session's date (diary entries count with their page). */
export function countFarFromDate(sessionTranscript: SessionTranscript): number {
  const { timelineInput, resolvedTimeline } = sessionTranscript;
  const date = timelineInput.session.date;
  let farCount = 0;
  for (const source of timelineInput.sources) {
    const placement = source.mainImageId ? undefined : resolvedTimeline.placements.get(source.id);
    // Only what lies completely outside: a recording across the edge appears clipped in the field calendar.
    if (
      placement &&
      (getFromDayStartMs(date, placement.endPlainDateTimeMs) < NEAR_FROM ||
        getFromDayStartMs(date, placement.startPlainDateTimeMs) > NEAR_TO)
    )
      farCount++;
  }
  return farCount;
}

/**
 * Marks of a session. Diary entries stand at the noted-at time, as shown in the session transcript. What lies far from
 * the date (see `countFarFromDate`) stays outside; ranges reaching across the edge are clipped there.
 */
export function getCalendarMarks(sessionTranscript: SessionTranscript): CalendarMark[] {
  const { timelineInput, resolvedTimeline } = sessionTranscript;
  const date = timelineInput.session.date;
  const from = getDayStart(date) + NEAR_FROM;
  const to = getDayStart(date) + NEAR_TO;
  const clipMark = (mark: CalendarMark): CalendarMark[] =>
    mark.endPlainDateTimeMs < from || mark.startPlainDateTimeMs > to
      ? []
      : [
          {
            ...mark,
            startPlainDateTimeMs: Math.max(from, mark.startPlainDateTimeMs),
            endPlainDateTimeMs: Math.min(to, mark.endPlainDateTimeMs),
          },
        ];
  const marks: CalendarMark[] = [];
  for (const source of timelineInput.sources) {
    if (
      source.mainImageId ||
      (source.sourceKind !== "audio" && source.sourceKind !== "video" && source.sourceKind !== "photo")
    )
      continue;
    const placement = resolvedTimeline.placements.get(source.id);
    if (placement)
      marks.push({
        calendarMarkKind: source.sourceKind,
        startPlainDateTimeMs: placement.startPlainDateTimeMs,
        endPlainDateTimeMs:
          source.sourceKind === "photo" ? placement.startPlainDateTimeMs : placement.endPlainDateTimeMs,
      });
  }
  for (const diaryEntryPlacement of resolvedTimeline.diaryEntryPlacements.values())
    marks.push({
      calendarMarkKind: "diary",
      startPlainDateTimeMs: diaryEntryPlacement.notedAtPlainDateTimeMs,
      endPlainDateTimeMs: diaryEntryPlacement.notedAtPlainDateTimeMs,
    });
  // Ranges first so points lie on top; otherwise by time.
  return marks
    .flatMap(clipMark)
    .sort(
      (a, b) =>
        Number(a.startPlainDateTimeMs === a.endPlainDateTimeMs) -
          Number(b.startPlainDateTimeMs === b.endPlainDateTimeMs) || a.startPlainDateTimeMs - b.startPlainDateTimeMs,
    );
}

/** Midnight of the date as `plainDateTimeMs`. */
export function getDayStart(plainDateString: string): PlainDateTimeMs {
  return getDayStartPlainDateTimeMs(plainDateString);
}

/** Milliseconds from midnight of the date to the time point (more than 24 h past midnight, negative before it). */
export function getFromDayStartMs(plainDateString: string, plainDateTimeMs: PlainDateTimeMs): number {
  return plainDateTimeMs - getDayStart(plainDateString);
}

/**
 * Axis for all days, in ms from midnight of each day: full hours around the earliest and latest mark, at least two
 * hours wide. Without marks 8 to 18, so the rows do not stand empty in nowhere.
 */
export function getCalendarAxis(days: CalendarDay[]): {
  startFromDayStartMs: number;
  endFromDayStartMs: number;
  ticks: number[];
} {
  let earliestFromDayStartMs = Infinity;
  let latestFromDayStartMs = -Infinity;
  for (const day of days)
    for (const calendarMark of day.marks) {
      earliestFromDayStartMs = Math.min(
        earliestFromDayStartMs,
        getFromDayStartMs(day.date, calendarMark.startPlainDateTimeMs),
      );
      latestFromDayStartMs = Math.max(
        latestFromDayStartMs,
        getFromDayStartMs(day.date, calendarMark.endPlainDateTimeMs),
      );
    }
  if (!Number.isFinite(earliestFromDayStartMs)) [earliestFromDayStartMs, latestFromDayStartMs] = [8 * HOUR, 18 * HOUR];
  let startFromDayStartMs = Math.floor(earliestFromDayStartMs / HOUR) * HOUR;
  let endFromDayStartMs = Math.ceil(latestFromDayStartMs / HOUR) * HOUR;
  if (endFromDayStartMs - startFromDayStartMs < 2 * HOUR) {
    startFromDayStartMs = Math.max(startFromDayStartMs - HOUR, Math.min(0, startFromDayStartMs));
    endFromDayStartMs = startFromDayStartMs + 2 * HOUR;
  }
  const axisDurationMs = endFromDayStartMs - startFromDayStartMs;
  const step = axisDurationMs > 12 * HOUR ? 3 * HOUR : axisDurationMs > 6 * HOUR ? 2 * HOUR : HOUR;
  const ticks: number[] = [];
  for (
    let tickFromDayStartMs = Math.ceil(startFromDayStartMs / step) * step;
    tickFromDayStartMs <= endFromDayStartMs;
    tickFromDayStartMs += step
  )
    ticks.push(tickFromDayStartMs);
  return { startFromDayStartMs: startFromDayStartMs, endFromDayStartMs: endFromDayStartMs, ticks };
}

/** “10” for 10:00; past midnight “+1 02”. */
export function formatHourLabel(fromDayStartMs: number): string {
  const days = Math.floor(fromDayStartMs / DAY);
  const hours = Math.floor((fromDayStartMs - days * DAY) / HOUR);
  return `${days > 0 ? `+${days} ` : days < 0 ? `${days} ` : ""}${String(hours).padStart(2, "0")}`;
}

/**
 * The field calendar as an SVG graphic, e.g. for the methods section: time-of-day axis at the top, one row per day with
 * date, title and place, inside it one track per kind. Self-contained (no fonts, no external references).
 */
export function createFieldCalendarSvg(days: CalendarDay[]): string {
  const axis = getCalendarAxis(days);
  // The left column grows with the longest title (roughly 7 px per character), so nothing reaches into the tracks;
  // only very long titles are shortened. The axis always keeps the same width.
  const MAX_CHARS = 56;
  const longest = Math.max(0, ...days.map((day) => Math.max(day.title.length, day.place.length + 13)));
  const LEFT = Math.round(Math.min(Math.max(240, 32 + longest * 7), 32 + MAX_CHARS * 7));
  const WIDTH = LEFT + 720;
  // Space on the right for half the label of the last hour.
  const RIGHT = 28;
  const TOP = 44;
  const LANE = 7;
  const ROW = CALENDAR_MARK_KINDS.length * LANE + 18;
  const LEGEND = 30;
  const HEIGHT = TOP + days.length * ROW + LEGEND;
  const toX = (fromDayStartMs: number) =>
    LEFT +
    ((fromDayStartMs - axis.startFromDayStartMs) / (axis.endFromDayStartMs - axis.startFromDayStartMs)) *
      (WIDTH - LEFT - RIGHT);
  /** Diamond for a photo, around (cx, cy). */
  const formatDiamondSvg = (centerX: number, centerY: number) =>
    `<rect x="${(centerX - 3).toFixed(1)}" y="${(centerY - 3).toFixed(1)}" width="6" height="6" transform="rotate(45 ${centerX.toFixed(1)} ${centerY.toFixed(1)})" fill="${CALENDAR_MARK_KIND_FILL.photo}"/>`;
  const font = `font-family="system-ui, -apple-system, 'Segoe UI', sans-serif"`;
  const out: string[] = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${HEIGHT}" viewBox="0 0 ${WIDTH} ${HEIGHT}" ${font} font-size="12">`,
    `<title>Feldkalender: ${days.length} ${days.length === 1 ? "Einsatz" : "Einsätze"} auf einer Uhrzeit-Achse</title>`,
    `<rect width="${WIDTH}" height="${HEIGHT}" fill="#ffffff"/>`,
  ];
  for (const tickFromDayStartMs of axis.ticks) {
    out.push(
      `<line x1="${toX(tickFromDayStartMs).toFixed(1)}" y1="${TOP - 8}" x2="${toX(tickFromDayStartMs).toFixed(1)}" y2="${TOP + days.length * ROW}" stroke="#d7dccf" stroke-width="1"/>`,
      `<text x="${toX(tickFromDayStartMs).toFixed(1)}" y="${TOP - 14}" text-anchor="middle" fill="#5b5d53">${formatHourLabel(tickFromDayStartMs)}:00</text>`,
    );
  }
  days.forEach((day, index) => {
    const rowTop = TOP + index * ROW;
    if (index > 0)
      out.push(`<line x1="16" y1="${rowTop}" x2="${WIDTH - RIGHT}" y2="${rowTop}" stroke="#e6e8df" stroke-width="1"/>`);
    // Title at the top, date and place below (as in the app); both shortened so nothing reaches into the tracks.
    out.push(
      `<text x="16" y="${rowTop + 15}" fill="#26241f" font-weight="600">${esc(fit(day.title, MAX_CHARS))}</text>`,
      `<text x="16" y="${rowTop + 30}" fill="#5b5d53">${esc(fit(formatDateAndPlace(day), MAX_CHARS))}</text>`,
    );
    for (const calendarMark of day.marks) {
      const lane = CALENDAR_MARK_KINDS.indexOf(calendarMark.calendarMarkKind);
      const laneY = rowTop + 9 + lane * LANE;
      const startX = toX(getFromDayStartMs(day.date, calendarMark.startPlainDateTimeMs));
      const endX = toX(getFromDayStartMs(day.date, calendarMark.endPlainDateTimeMs));
      out.push(
        calendarMark.calendarMarkKind === "photo"
          ? formatDiamondSvg(startX, laneY + (LANE - 1) / 2)
          : calendarMark.startPlainDateTimeMs === calendarMark.endPlainDateTimeMs
            ? `<rect x="${(startX - 1).toFixed(1)}" y="${laneY - 1}" width="2" height="${LANE + 1}" fill="${CALENDAR_MARK_KIND_FILL[calendarMark.calendarMarkKind]}"/>`
            : `<rect x="${startX.toFixed(1)}" y="${laneY}" width="${Math.max(2, endX - startX).toFixed(1)}" height="${LANE - 1}" rx="1" fill="${CALENDAR_MARK_KIND_FILL[calendarMark.calendarMarkKind]}"/>`,
      );
    }
  });
  let legendX = LEFT;
  const legendY = TOP + days.length * ROW + 20;
  for (const calendarMarkKind of CALENDAR_MARK_KINDS) {
    out.push(
      calendarMarkKind === "photo"
        ? formatDiamondSvg(legendX + 6, legendY - 4)
        : calendarMarkKind === "diary"
          ? `<rect x="${legendX + 5}" y="${legendY - 10}" width="2" height="11" fill="${CALENDAR_MARK_KIND_FILL[calendarMarkKind]}"/>`
          : `<rect x="${legendX}" y="${legendY - 7}" width="14" height="6" rx="1" fill="${CALENDAR_MARK_KIND_FILL[calendarMarkKind]}"/>`,
      `<text x="${legendX + 19}" y="${legendY}" fill="#26241f">${CALENDAR_MARK_KIND_LABEL[calendarMarkKind]}</text>`,
    );
    legendX += 17 + CALENDAR_MARK_KIND_LABEL[calendarMarkKind].length * 7 + 22;
  }
  out.push("</svg>");
  return out.join("\n") + "\n";
}

/** Shorten text to a number of characters; SVG does not wrap and knows no font width. */
function fit(text: string, max: number) {
  return text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text;
}

/** The second line of a row, “14.09.2026 · Marktplatz”; a date not known yet and a place not entered are left out. */
function formatDateAndPlace({ date, isDateUnknown, place }: CalendarDay): string {
  return [isDateUnknown ? "" : formatDate(date, OUTPUT_LOCALE), place].filter(Boolean).join(" · ");
}
