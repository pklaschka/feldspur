/**
 * States of the gallery for the room “Zeitachse”: the time axis zoomed
 * in as the design shows it, with a file the address points at, a session in which nothing has a position (with and
 * without files, and with nothing but one entry without a scan), and a
 * long day with as many files as the large test project holds, a session that forms episodes, the legend, and the
 * tasks “Tagebuch” and “Zu entscheiden” in the task panel. The
 * states of the table of clocks, of anchors and of the sidebar live in their own files and are listed here.
 */
import { addDays, toMilliseconds } from "@feldspur/core/time";
import type { DiaryEntryView, SessionView, SourceView } from "../../../shared/api.ts";
import { showAfterSteps, showApp } from "../acting.tsx";
import { SESSION_ID, SESSION_VIEW } from "../fixtures.ts";
import { getSessionPlainDateTimeMs } from "../material/material-fixture.ts";
import type { GalleryState } from "../states.tsx";
import { TIMELINE_CLOCK_STATES } from "./timeline-clocks.tsx";
import { TIMELINE_ANCHOR_STATES } from "./timeline-anchors.tsx";
import { TIMELINE_FINE_ALIGNMENT_STATES } from "./timeline-fine-alignment.tsx";
import { TIMELINE_DIARY_STATES } from "./timeline-diary.tsx";
import { DIARY_ENTRY_WITHOUT_SCAN } from "./timeline-diary-fixture.ts";
import { TIMELINE_DECISION_STATES } from "./timeline-decisions.tsx";
import { TIMELINE_FILE_LIGHTBOX_STATES } from "./timeline-file-lightbox.tsx";
import { showMeasuringAll, TIMELINE_INSPECTOR_STATES } from "./timeline-inspector.tsx";
import { TIMELINE_OPEN_WORK_STATES } from "./timeline-open-work.tsx";

const ROOM = `/session/${SESSION_ID}/timeline`;

/** The slider above the axis that sets the zoom. */
const ZOOM_SLIDER_SELECTOR = 'main input[type="range"]';
/** The field with the time under the playhead. */
const PLAYBACK_TIME_FIELD_SELECTOR = 'main input[inputmode="numeric"]';
/** “Abspielen” above the axis. */
const PLAYBACK_BUTTON_SELECTOR = 'main button[aria-keyshortcuts="Space"]';

const VIEW_WITHOUT_POSITIONS: SessionView = {
  ...SESSION_VIEW,
  sources: SESSION_VIEW.sources.map((source) => ({ ...source, startPlainDateTimeMs: null, endPlainDateTimeMs: null })),
  diaryEntries: [],
};

/** A session in which nothing has been collected yet: no file, no device, no diary (only its title and day). */
const VIEW_WITHOUT_FILES: SessionView = {
  ...SESSION_VIEW,
  analyzedCount: 0,
  recordingWithSoundCount: 0,
  sources: [],
  allDevices: [],
  devices: [],
  anchors: [],
  proposals: [],
  transcriptLines: [],
  diaryEntries: [],
};

/** The diary entry of the empty session, made with “+ Eintrag ohne Scan” and noted at 10:40. */
const DIARY_ENTRY_WITHOUT_SCAN_WITH_TIME: DiaryEntryView = {
  ...DIARY_ENTRY_WITHOUT_SCAN,
  notedAtPlainTimeString: "10:40",
  lookbackRange: {
    startPlainDateTimeMs: getSessionPlainDateTimeMs(10, 25),
    endPlainDateTimeMs: getSessionPlainDateTimeMs(10, 40),
  },
};

/** The session without files once its first entry without a scan has a time: the only thing on the axis. */
const VIEW_WITH_ONLY_DIARY_ENTRY_WITHOUT_SCAN: SessionView = {
  ...VIEW_WITHOUT_FILES,
  diaryEntries: [DIARY_ENTRY_WITHOUT_SCAN_WITH_TIME],
};

/** “Zeichenerklärung” above the axis. */
const LEGEND_BUTTON_SELECTOR = 'main button[aria-haspopup="dialog"]';

/** Start and end of the session's three episodes, as hours and minutes of the day. */
const EPISODE_TIMES = [
  [10, 2, 10, 58],
  [11, 40, 12, 31],
  [13, 5, 13, 40],
] as const;
const EPISODES = EPISODE_TIMES.map(([startHour, startMinute, endHour, endMinute], episodeIndex) => ({
  index: episodeIndex + 1,
  startPlainDateTimeMs: getSessionPlainDateTimeMs(startHour, startMinute),
  endPlainDateTimeMs: getSessionPlainDateTimeMs(endHour, endMinute),
  sourceLabels: ["A-01"],
}));

/**
 * The session with episodes switched on: three episodes, the gaps between them, one loud spot in the middle of each
 * gap.
 */
const VIEW_WITH_EPISODES: SessionView = {
  ...SESSION_VIEW,
  session: { ...SESSION_VIEW.session, episodes: true },
  episodes: EPISODES,
  gaps: EPISODES.slice(1).map((episode, previousEpisodeIndex) => {
    const startPlainDateTimeMs = EPISODES[previousEpisodeIndex]!.endPlainDateTimeMs;
    const endPlainDateTimeMs = episode.startPlainDateTimeMs;
    return {
      startPlainDateTimeMs,
      endPlainDateTimeMs,
      sourceIds: [],
      diaryEntryIds: [],
      loudAtPlainDateTimeMs: [(startPlainDateTimeMs + endPlainDateTimeMs) / 2],
    };
  }),
  episodeEditCount: 1,
};

/** The same session before its sound tracks are measured: no episodes yet. */
const VIEW_WITH_PENDING_EPISODES: SessionView = {
  ...VIEW_WITH_EPISODES,
  episodes: null,
  gaps: [],
  episodeEditCount: 0,
  analyzedCount: 0,
};

/** The same session once one recording is measured, and the others are not. */
const VIEW_WITH_PARTLY_MEASURED_EPISODES: SessionView = { ...VIEW_WITH_EPISODES, analyzedCount: 1 };

/** The 708 files of the large test project by kind: how many, and the device of the fixture they go to. */
const MANY_FILES_BY_KIND = {
  video: { count: 479, deviceId: "tripod" },
  photo: { count: 200, deviceId: "camera" },
  audio: { count: 29, deviceId: "recorder" },
} as const satisfies Record<string, { count: number; deviceId: string }>;
/** The many files lie one after the other over this much of a field day, from 08:00 on. */
const MANY_FILES_DURATION_MS = toMilliseconds({ hours: 8 });

/** A long day: 708 files, as the large test project holds them (for measuring and for “Harden”). */
const VIEW_WITH_MANY_FILES: SessionView = {
  ...SESSION_VIEW,
  sources: [...createManySources("video"), ...createManySources("photo"), ...createManySources("audio")],
};

/**
 * How many days after the session's own the recorder of `VIEW_OVER_YEARS` was used again. A clock that was never set,
 * or one folder for several stays, brings such days into one session.
 */
const LATER_DAY_OFFSETS_DAYS = [1, 180, 730, 1095] as const;

/**
 * A session whose files lie on days far apart, the last one three years after the first (for measuring too). Without an
 * anchor: with the whole axis in sight, all of the first day lies at one place, and the mark of an anchor would lie
 * over the one file Tab reaches, which axe takes for a target too small. That lasts until one zooms in.
 */
const VIEW_OVER_YEARS: SessionView = {
  ...SESSION_VIEW,
  anchors: [],
  sources: [...SESSION_VIEW.sources, ...LATER_DAY_OFFSETS_DAYS.map(createRecordingOnLaterDay)],
};

/** The states of the room “Zeitachse”. */
export const TIMELINE_STATES: GalleryState[] = [
  {
    id: "timeline-zoomed",
    group: "rooms/timeline",
    title: "Time axis zoomed in: the frame on the minimap marks the visible part",
    render: showAfterSteps([{ type: "22", into: ZOOM_SLIDER_SELECTOR }], showApp(ROOM)),
  },
  {
    id: "timeline-episodes",
    design: "zeitachse",
    group: "rooms/timeline",
    title: "Time axis of a session that forms episodes: the episode track with grips, gaps and loud spots",
    render: showApp(ROOM, { getSession: async () => VIEW_WITH_EPISODES }),
  },
  {
    id: "timeline-episodes-pending",
    group: "rooms/timeline",
    title: "Time axis of a session that forms episodes: the sound tracks are not measured yet",
    render: showApp(ROOM, { getSession: async () => VIEW_WITH_PENDING_EPISODES }),
  },
  {
    id: "timeline-episodes-partly-measured",
    group: "rooms/timeline",
    title: "Time axis of a session that forms episodes: the first episodes, and recordings not measured yet",
    render: showApp(ROOM, { getSession: async () => VIEW_WITH_PARTLY_MEASURED_EPISODES }),
  },
  {
    id: "timeline-episodes-measuring",
    group: "rooms/timeline",
    title: "Time axis of a session that forms episodes: every file is being measured",
    render: showAfterSteps(
      [{ click: "main button[data-measure-all]" }],
      showMeasuringAll(VIEW_WITH_PENDING_EPISODES, ROOM),
    ),
  },
  {
    id: "timeline-legend",
    design: "zeichenerklaerung",
    group: "rooms/timeline",
    title: "Time axis with its legend open",
    render: showAfterSteps(
      [{ click: LEGEND_BUTTON_SELECTOR }],
      showApp(ROOM, { getSession: async () => VIEW_WITH_EPISODES }),
    ),
  },
  ...TIMELINE_CLOCK_STATES,
  ...TIMELINE_ANCHOR_STATES,
  ...TIMELINE_FINE_ALIGNMENT_STATES,
  ...TIMELINE_INSPECTOR_STATES,
  ...TIMELINE_FILE_LIGHTBOX_STATES,
  ...TIMELINE_DIARY_STATES,
  ...TIMELINE_DECISION_STATES,
  ...TIMELINE_OPEN_WORK_STATES,
  {
    id: "timeline-playhead",
    group: "rooms/timeline",
    title: "Time axis with the playhead at a typed time",
    render: showAfterSteps(
      [
        { type: "22", into: ZOOM_SLIDER_SELECTOR },
        { type: "103604", into: PLAYBACK_TIME_FIELD_SELECTOR },
        { leave: PLAYBACK_TIME_FIELD_SELECTOR },
      ],
      showApp(ROOM),
    ),
  },
  {
    id: "timeline-playing",
    design: "zeitachse-wiedergabe",
    group: "rooms/timeline",
    title: "Time axis while the recordings under the playhead play",
    render: showAfterSteps(
      [
        { type: "22", into: ZOOM_SLIDER_SELECTOR },
        { type: "102804", into: PLAYBACK_TIME_FIELD_SELECTOR },
        { leave: PLAYBACK_TIME_FIELD_SELECTOR },
        { click: PLAYBACK_BUTTON_SELECTOR },
      ],
      showApp(ROOM),
    ),
  },
  {
    id: "timeline-selected",
    group: "rooms/timeline",
    title: "Time axis with a recording the address points at, and its sidebar",
    // Not the first video: its bar gets narrow beside the sidebar and lies under an anchor's mark.
    render: showApp(`${ROOM}?source=v4`),
  },
  {
    id: "timeline-diary-task",
    group: "rooms/timeline",
    title: "Time axis with the task “Tagebuch” in the task panel: its tab marked, the sentence in the head",
    render: showApp(`${ROOM}/diary`),
  },
  {
    id: "timeline-empty",
    group: "rooms/timeline",
    title: "Time axis of a session whose files have no time yet: the message, below it the task panel",
    render: showApp(ROOM, { getSession: async () => VIEW_WITHOUT_POSITIONS }),
  },
  {
    // No design shows it: Zuri chose it on 20.12.2026 (a diary on paper only, not scanned yet).
    id: "timeline-empty-session",
    group: "rooms/timeline",
    title: "Time axis of a session without any file: the message, below it the task panel, “Uhren” without a device",
    render: showApp(ROOM, { getSession: async () => VIEW_WITHOUT_FILES }),
  },
  {
    id: "timeline-empty-session-diary",
    group: "rooms/timeline",
    title: "Session without any file, task “Tagebuch”: “+ Eintrag ohne Scan” at hand",
    render: showApp(`${ROOM}/diary`, { getSession: async () => VIEW_WITHOUT_FILES }),
  },
  {
    id: "timeline-only-diary-entry-without-scan",
    group: "rooms/timeline",
    title: "Session without any file whose one entry without a scan has a time: it alone lies on the axis",
    render: showApp(`${ROOM}/diary?diaryEntry=${DIARY_ENTRY_WITHOUT_SCAN.id}`, {
      getSession: async () => VIEW_WITH_ONLY_DIARY_ENTRY_WITHOUT_SCAN,
    }),
  },
  {
    id: "timeline-many",
    group: "rooms/timeline",
    title: "Time axis of a long day with 708 files",
    render: showApp(ROOM, { getSession: async () => VIEW_WITH_MANY_FILES }),
  },
  {
    id: "timeline-over-years",
    group: "rooms/timeline",
    title: "Time axis of a session whose files lie on days over three years, as it opens: all of it, with its months",
    render: showApp(ROOM, { getSession: async () => VIEW_OVER_YEARS }),
  },
  {
    id: "timeline-over-years-days",
    group: "rooms/timeline",
    title: "Time axis over three years, zoomed in to its days in the middle",
    render: showAfterSteps(
      [{ type: "40", into: ZOOM_SLIDER_SELECTOR }],
      showApp(ROOM, { getSession: async () => VIEW_OVER_YEARS }),
    ),
  },
  {
    id: "timeline-over-years-closest",
    group: "rooms/timeline",
    title: "Time axis over three years at the closest zoom, at its last file",
    render: showAfterSteps(
      [{ type: "100", into: ZOOM_SLIDER_SELECTOR }, { focus: `[data-item-id="${getLaterDayId(1095)}"]` }],
      showApp(ROOM, { getSession: async () => VIEW_OVER_YEARS }),
    ),
  },
  {
    id: "timeline-over-years-end",
    group: "rooms/timeline",
    title: "Time axis over three years, zoomed in and scrolled to its end: little empty axis after the last file",
    render: showAfterSteps(
      [{ type: "55", into: ZOOM_SLIDER_SELECTOR }, { focus: `[data-item-id="${getLaterDayId(1095)}"]` }],
      showApp(ROOM, { getSession: async () => VIEW_OVER_YEARS }),
    ),
  },
];

/** The session's sound recording once more, `dayOffsetDays` days later at the same time of day. */
function createRecordingOnLaterDay(dayOffsetDays: number): SourceView {
  const recording = SESSION_VIEW.sources.find((source) => source.sourceKind === "audio")!;
  return {
    ...recording,
    id: getLaterDayId(dayOffsetDays),
    label: `A-${dayOffsetDays}`,
    startPlainDateTimeMs: addDays(recording.startPlainDateTimeMs!, dayOffsetDays),
    endPlainDateTimeMs: addDays(recording.endPlainDateTimeMs!, dayOffsetDays),
  };
}

/** The id of the recording that lies this many days after the session's own. */
function getLaterDayId(dayOffsetDays: number) {
  return `later-day-${dayOffsetDays}`;
}

/** The files of one kind for the long day, one after the other from 08:00 on. */
function createManySources(kind: keyof typeof MANY_FILES_BY_KIND): SourceView[] {
  const templateSource = SESSION_VIEW.sources.find((source) => source.sourceKind === kind)!;
  const { count, deviceId } = MANY_FILES_BY_KIND[kind];
  const stepDurationMs = MANY_FILES_DURATION_MS / count;
  return Array.from({ length: count }, (_, sourceIndex) => {
    const startPlainDateTimeMs = getSessionPlainDateTimeMs(8, 0) + sourceIndex * stepDurationMs;
    return {
      ...templateSource,
      id: `${kind}-${sourceIndex}`,
      label: `${templateSource.label.slice(0, 1)}-${sourceIndex + 1}`,
      deviceId,
      startPlainDateTimeMs,
      endPlainDateTimeMs: kind === "photo" ? startPlainDateTimeMs : startPlainDateTimeMs + stepDurationMs * 0.8,
    };
  });
}
