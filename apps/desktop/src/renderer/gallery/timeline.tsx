/**
 * States of the gallery for the room “Zeitachse” (stage 4 of the implementation plan, #251): the time axis zoomed
 * in as the design shows it, with a file the address points at, a session in which nothing has a position, and a
 * long day with as many files as the large test project holds.
 */
import { toMilliseconds } from "@feldspur/core/time";
import type { SessionView, SourceRow } from "../../shared/api.ts";
import { showAfterSteps, showApp } from "./acting.tsx";
import { SESSION_ID, VIEW } from "./fixtures.ts";
import { getSessionPlainDateTimeMs } from "./material-fixture.ts";
import type { GalleryState } from "./states.tsx";

const ROOM = `/session/${SESSION_ID}/timeline`;

/** The slider above the axis that sets the zoom. */
const ZOOM_SLIDER_SELECTOR = 'main input[type="range"]';
/** The field with the time under the playhead. */
const PLAYBACK_TIME_FIELD_SELECTOR = 'main input[inputmode="numeric"]';
/** “Abspielen” above the axis. */
const PLAYBACK_BUTTON_SELECTOR = 'main button[aria-keyshortcuts="Space"]';

const VIEW_WITHOUT_POSITIONS: SessionView = {
  ...VIEW,
  rows: VIEW.rows.map((row) => ({ ...row, startPlainDateTimeMs: null, endPlainDateTimeMs: null })),
  diary: [],
};

/** The 708 files of the large test project by kind: how many, and the device of the fixture they go to. */
const MANY_FILES_BY_KIND = {
  video: { count: 479, deviceId: "tripod" },
  photo: { count: 200, deviceId: "camera" },
  audio: { count: 29, deviceId: "recorder" },
} as const satisfies Record<string, { count: number; deviceId: string }>;
/** The many files lie one after the other over this much of a field day, from 08:00 on. */
const MANY_FILES_DURATION_MS = toMilliseconds({ hours: 8 });

/** The files of one kind for the long day, one after the other from 08:00 on. */
function createManyFileRows(kind: keyof typeof MANY_FILES_BY_KIND): SourceRow[] {
  const templateRow = VIEW.rows.find((row) => row.kind === kind)!;
  const { count, deviceId } = MANY_FILES_BY_KIND[kind];
  const stepDurationMs = MANY_FILES_DURATION_MS / count;
  return Array.from({ length: count }, (_, index) => {
    const startPlainDateTimeMs = getSessionPlainDateTimeMs(8, 0) + index * stepDurationMs;
    return {
      ...templateRow,
      id: `${kind}-${index}`,
      label: `${templateRow.label.slice(0, 1)}-${index + 1}`,
      deviceId,
      startPlainDateTimeMs,
      endPlainDateTimeMs: kind === "photo" ? startPlainDateTimeMs : startPlainDateTimeMs + stepDurationMs * 0.8,
    };
  });
}

/** A long day: 708 files, as the large test project holds them (for measuring and for “Harden”). */
const VIEW_WITH_MANY_FILES: SessionView = {
  ...VIEW,
  rows: [...createManyFileRows("video"), ...createManyFileRows("photo"), ...createManyFileRows("audio")],
};

/** The states of the room “Zeitachse”. */
export const TIMELINE_STATES: GalleryState[] = [
  {
    id: "timeline-zoomed",
    design: "zeitachse",
    group: "rooms/timeline",
    title: "Time axis zoomed in: the frame on the day strip marks the visible part",
    render: showAfterSteps([{ type: "22", into: ZOOM_SLIDER_SELECTOR }], showApp(ROOM)),
  },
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
    title: "Time axis with a recording the address points at",
    render: showApp(`${ROOM}?source=v1`),
  },
  {
    id: "timeline-empty",
    group: "rooms/timeline",
    title: "Time axis of a session in which nothing has a position yet",
    render: showApp(ROOM, { getSession: async () => VIEW_WITHOUT_POSITIONS }),
  },
  {
    id: "timeline-many",
    group: "rooms/timeline",
    title: "Time axis of a long day with 708 files",
    render: showApp(ROOM, { getSession: async () => VIEW_WITH_MANY_FILES }),
  },
];
