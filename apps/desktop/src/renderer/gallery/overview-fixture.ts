/**
 * Sample key figures for the project overview in the gallery: the three sessions of `PROJECT`, one with a current
 * export, one that still needs something, one without material.
 */
import { toPlainDateTimeMs, toMilliseconds } from "@feldspur/core/time";
import type { CalendarMarkKind, CalendarMark } from "@feldspur/media/field-calendar";
import type { DatasetInfo } from "@feldspur/core/model";
import type { OverviewSession, ProjectOverview } from "../../shared/api.ts";
import { CITATION, PROJECT } from "./fixtures.ts";

type CalendarMarkTimes = [calendarMarkKind: CalendarMarkKind, from: [number, number], to?: [number, number]];

const SHARED_EXPORT_OUTPUT = { context: 0, montageModeLabel: "Echtzeit", video: true, farFromDate: 0 };

/** Dataset details of a project that has filled them in. */
export const DATASET: DatasetInfo = {
  title: "Zoobesuche: Begegnungen am Gehege",
  creators: "Testperson A, 0000-0002-1825-0097",
  description: "Teilnehmende Beobachtung an drei Tagen im Zoo, September 2026.",
  keywords: "Zoo, Besuch, Ethnografie",
  license: "CC BY-NC-ND 4.0",
  partOf: "Dissertationsprojekt, https://doi.org/10.1234/beispiel",
};

/** The overview as the main process counts it. */
export const OVERVIEW: ProjectOverview = {
  citation: CITATION,
  dataset: DATASET,
  sessions: [
    createOverviewSession(0, {
      presentPersons: [
        { name: "Testperson A", short: "TA" },
        { name: "Testperson B", short: "TB" },
      ],
      sources: 8,
      material: [
        {
          sourceKind: "video",
          device: "Kamera Stativ",
          files: 1,
          durationMs: toMilliseconds({ minutes: 10 }),
          basis: { metadata: 1 },
          correctionsMs: [],
        },
        {
          sourceKind: "audio",
          device: "Rekorder",
          files: 2,
          durationMs: toMilliseconds({ minutes: 100 }),
          basis: { metadata: 2 },
          correctionsMs: [],
        },
        { sourceKind: "photo", device: "Telefon", files: 4, durationMs: 0, basis: { metadata: 4 }, correctionsMs: [] },
        {
          sourceKind: "diary",
          device: "",
          files: 1,
          diaryEntries: 3,
          durationMs: 0,
          basis: { manual: 1 },
          correctionsMs: [],
        },
      ],
      expectedExportOutput: {
        ...SHARED_EXPORT_OUTPUT,
        sessionTranscriptLineCount: 96,
        durationMs: toMilliseconds({ minutes: 78 }),
        montageId: "FS-RBAV-DDHU-CP6G",
        montageVideoId: "FS-RBAV-DDHU",
      },
      exported: "current",
      exportedAt: "2026-09-20T15:02:00Z",
      marks: createCalendarMarks("2026-09-14", [
        ["audio", [10, 0], [10, 50]],
        ["audio", [11, 20], [12, 10]],
        ["video", [10, 20], [10, 30]],
        ["photo", [10, 10]],
        ["photo", [10, 45]],
        ["photo", [11, 55]],
        ["diary", [10, 56]],
      ]),
    }),
    createOverviewSession(1, {
      sources: 23,
      unsynced: 2,
      material: [
        {
          sourceKind: "video",
          device: "Kamera Stativ",
          files: 4,
          durationMs: toMilliseconds({ minutes: 76 }),
          basis: { metadata: 4 },
          correctionsMs: [-90_000],
        },
        {
          sourceKind: "audio",
          device: "Rekorder",
          files: 2,
          durationMs: toMilliseconds({ minutes: 184 }),
          basis: { metadata: 2 },
          correctionsMs: [],
        },
        {
          sourceKind: "photo",
          device: "Telefon",
          files: 15,
          durationMs: 0,
          basis: { metadata: 15 },
          correctionsMs: [],
        },
      ],
      expectedExportOutput: {
        ...SHARED_EXPORT_OUTPUT,
        sessionTranscriptLineCount: 412,
        durationMs: toMilliseconds({ minutes: 225 }),
        montageId: "FS-53SQ-KK2P-9RTA",
        montageVideoId: "FS-53SQ-KK2P",
      },
      exported: "stale",
      exportedAt: "2026-09-18T09:30:00Z",
      marks: createCalendarMarks("2026-09-15", [
        ["audio", [10, 2], [12, 31]],
        ["audio", [13, 5], [13, 40]],
        ["video", [10, 8], [10, 21]],
        ["video", [10, 33], [10, 52]],
        ["video", [11, 44], [12, 10]],
        ["video", [13, 12], [13, 30]],
        ["photo", [9, 57]],
        ["photo", [10, 41]],
        ["photo", [11, 50]],
        ["photo", [13, 20]],
      ]),
    }),
    createOverviewSession(2, {}),
  ],
};

/** Marks of one day from clock times (hours, minutes); a mark without an end is a point in time. */
function createCalendarMarks(date: string, markTimes: readonly CalendarMarkTimes[]): CalendarMark[] {
  const getPlainDateTimeMsAt = ([hour, minute]: [number, number]) =>
    toPlainDateTimeMs(Temporal.PlainDate.from(date).toPlainDateTime({ hour, minute }));
  return markTimes.map(([calendarMarkKind, from, to]) => ({
    calendarMarkKind,
    startPlainDateTimeMs: getPlainDateTimeMsAt(from),
    endPlainDateTimeMs: getPlainDateTimeMsAt(to ?? from),
  }));
}

/** One session's figures; `part` holds what differs from an empty session. */
function createOverviewSession(index: number, part: Partial<OverviewSession>): OverviewSession {
  const session = PROJECT.sessions[index]!;
  return {
    sessionId: session.id,
    title: session.title,
    date: session.date,
    isDateAwaitingMaterial: session.isDateAwaitingMaterial,
    place: index === 2 ? "Elefantenhaus" : session.place,
    presentPersons: [],
    material: [],
    sources: 0,
    unsynced: 0,
    expectedExportOutput: {
      sessionTranscriptLineCount: 0,
      context: 0,
      durationMs: 0,
      montageModeLabel: "Echtzeit",
      montageId: "",
      montageVideoId: "",
      video: true,
      farFromDate: 0,
    },
    exported: "none",
    exportedAt: null,
    marks: [],
    ...part,
  };
}
