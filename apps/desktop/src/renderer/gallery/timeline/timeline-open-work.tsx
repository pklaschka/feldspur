/**
 * States of the gallery for the list “Offen” in the header of a session and the end of the time axis: the list with
 * open work items in every room, the list with nothing open, and the time axis whose three tasks are done. Listed by
 * `timeline.tsx` among the room's states.
 */
import { toMilliseconds } from "@feldspur/core/time";
import type { ExportStatus, SessionView, SourceNoteView } from "../../../shared/api.ts";
import { showAfterSteps, showApp } from "../acting.tsx";
import { SESSION_ID } from "../fixtures.ts";
import type { GalleryState } from "../states.tsx";
import { DIARY_VIEW } from "./timeline-diary-fixture.ts";
import {
  getViewWithEveryScanPageDone,
  getViewWithNothingToDecide,
  VIEW_WITH_EVERY_CLOCK_SYNCED,
} from "./timeline-views.ts";

const ROOM = `/session/${SESSION_ID}/timeline/clocks`;

/** The button “10 offen” in the header, which F6 opens too. */
const OPEN_WORK_BUTTON_SELECTOR = 'header button[aria-keyshortcuts="F6"]';

/** The researcher's two work notes, as the design shows them below the list. */
const NOTES: SourceNoteView[] = [
  {
    id: "note-a1",
    sourceId: "a1",
    fromMediaMs: toMilliseconds({ minutes: 12, seconds: 30 }),
    toMediaMs: null,
    text: "noch mitschreiben, Gespräch am Brunnen",
    done: false,
  },
  {
    id: "note-t2",
    sourceId: "t2",
    fromMediaMs: null,
    toMediaMs: null,
    text: "S. 3: Name unleserlich, nachfragen",
    done: false,
  },
];

/** The last export, on 16 September, from before the session changed. */
export const STALE_EXPORT: ExportStatus = {
  lastExport: {
    sessionId: SESSION_ID,
    exportedAt: "2026-09-16T15:00:00.000Z",
    folder: "/Volumes/Feld/Ausgabe",
    files: [],
    durationMs: 0,
    exportSettings: {
      video: true,
      resolve: false,
      mixAudio: true,
      realtime: true,
      deviceTracks: false,
      viewer: true,
      readme: true,
      changeLog: true,
      manifest: true,
      roCrate: false,
      originals: false,
      videoHeight: 720,
      videoFps: 25,
      videoQuality: "balanced",
    },
    fingerprint: { version: 1, content: "", originals: {} },
    montageId: "",
    tookDurationMs: null,
    newestExportedStepNumber: 0,
    reusableFileKeys: { montageVideo: null, documentVariables: null, companionLog: null },
    fileStamps: {},
    isIncomplete: false,
  },
  staleReasons: [{ staleReasonKind: "contentChanged" }],
  missingFileNames: [],
};

/**
 * The session with something open in every room: two missing originals, two clocks, three scan pages, a contradiction
 * and a file without a time, and its export out of date; with two notes.
 */
export const VIEW_WITH_OPEN_WORK: SessionView = { ...DIARY_VIEW, sourceNotes: NOTES };

/**
 * The session with its time axis done: every clock synced, every scan page done, nothing left to decide. The two
 * originals are still missing and the export out of date, so the header says “3 offen” as in the design.
 */
export const VIEW_WITH_TIMELINE_DONE: SessionView = getViewWithNothingToDecide(
  getViewWithEveryScanPageDone({
    ...VIEW_WITH_EVERY_CLOCK_SYNCED,
    // The diary's scans as the diary shows them.
    sources: VIEW_WITH_EVERY_CLOCK_SYNCED.sources.map((source) =>
      source.sourceKind === "diary"
        ? (DIARY_VIEW.sources.find((diarySource) => diarySource.id === source.id) ?? source)
        : source,
    ),
    diaryEntries: DIARY_VIEW.diaryEntries,
    scanPages: DIARY_VIEW.scanPages,
  }),
);

/** The session with every clock synced, while the diary's scan pages and two decisions still wait. */
const VIEW_WITH_CLOCKS_DONE: SessionView = {
  ...VIEW_WITH_EVERY_CLOCK_SYNCED,
  sources: VIEW_WITH_TIMELINE_DONE.sources.map(
    (source) =>
      VIEW_WITH_EVERY_CLOCK_SYNCED.sources.find(({ id, sourceKind }) => id === source.id && sourceKind !== "diary") ??
      source,
  ),
  diaryEntries: DIARY_VIEW.diaryEntries,
  scanPages: DIARY_VIEW.scanPages,
};

/** The session with its diary done and nothing left to decide, while two clocks still wait. */
const VIEW_WITH_CLOCKS_OPEN: SessionView = getViewWithNothingToDecide(getViewWithEveryScanPageDone(DIARY_VIEW));

/** The same session with nothing open at all: the originals found again, the export never made. */
export const VIEW_WITH_NOTHING_OPEN: SessionView = {
  ...VIEW_WITH_TIMELINE_DONE,
  sources: VIEW_WITH_TIMELINE_DONE.sources.map((source) => ({ ...source, file: "ok" })),
  sourceNotes: NOTES,
};

/** The states of the list “Offen” and of the finished time axis. */
export const TIMELINE_OPEN_WORK_STATES: GalleryState[] = [
  {
    id: "timeline-open-work",
    design: "zeitachse-offen",
    group: "rooms/timeline",
    title:
      "The list “Offen” opened below “10 offen”: open work items of every room, each with its link, and the researcher's notes",
    render: showAfterSteps(
      [{ click: OPEN_WORK_BUTTON_SELECTOR }],
      showApp(ROOM, { getSession: async () => VIEW_WITH_OPEN_WORK, getExportStatus: async () => STALE_EXPORT }),
    ),
  },
  {
    id: "timeline-nothing-open",
    design: "offen-leer",
    group: "rooms/timeline",
    title: "The list “Offen” with nothing open: “Nichts offen.”, the way on to the export, and the notes",
    render: showAfterSteps(
      [{ click: OPEN_WORK_BUTTON_SELECTOR }],
      showApp(ROOM, { getSession: async () => VIEW_WITH_NOTHING_OPEN }),
    ),
  },
  {
    id: "timeline-done",
    design: "zeitachse-fertig",
    group: "rooms/timeline",
    title:
      "All three tasks done: the task says “Die Zeitachse steht.” with what each task got done, and “Weiter zur Transkription” is the main button",
    render: showApp(ROOM, {
      getSession: async () => VIEW_WITH_TIMELINE_DONE,
      getExportStatus: async () => STALE_EXPORT,
    }),
  },
  {
    id: "timeline-clocks-done",
    group: "rooms/timeline",
    title: "Task “Uhren” with every clock synced: it says so and links to the diary and the decisions that still wait",
    render: showApp(ROOM, { getSession: async () => VIEW_WITH_CLOCKS_DONE }),
  },
  {
    id: "timeline-diary-done",
    group: "rooms/timeline",
    title: "Task “Tagebuch” with every scan page sorted, while two clocks still wait",
    render: showApp(`/session/${SESSION_ID}/timeline/diary`, { getSession: async () => VIEW_WITH_CLOCKS_OPEN }),
  },
  {
    id: "timeline-decisions-done",
    group: "rooms/timeline",
    title: "Task “Zu entscheiden” with nothing left to decide, while two clocks still wait",
    render: showApp(`/session/${SESSION_ID}/timeline/decisions`, { getSession: async () => VIEW_WITH_CLOCKS_OPEN }),
  },
];
