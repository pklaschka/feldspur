/**
 * States of the gallery for the room “Zeitachse” (stage 4 of the implementation plan, #251): the time axis zoomed
 * in as the design shows it, with a file the address points at, a session in which nothing has a position, and a
 * long day with as many files as the large test project holds.
 */
import type { SessionView, SourceRow } from "../../shared/api.ts";
import { showAfterSteps, showApp } from "./acting.tsx";
import { SESSION_ID, VIEW } from "./fixtures.ts";
import { getSessionPlainDateTimeMs } from "./material-fixture.ts";
import type { GalleryState } from "./states.tsx";

const ROOM = `/session/${SESSION_ID}/timeline`;

/** The slider above the axis that sets the zoom. */
const ZOOM_SELECTOR = 'main input[type="range"]';

const NOTHING_PLACED: SessionView = {
  ...VIEW,
  rows: VIEW.rows.map((row) => ({ ...row, startPlainDateTimeMs: null, endPlainDateTimeMs: null })),
  diary: [],
};

const MINUTE_MS = 60_000;
/** How the 708 files of the large test project spread over kinds. */
const MANY_COUNTS = { video: 479, photo: 200, audio: 29 } as const;
const DEVICE_OF = { video: "tripod", photo: "camera", audio: "recorder" } as const;

/** `count` files of one kind, one after the other over a field day from 08:00 on. */
function createManyRows(kind: keyof typeof MANY_COUNTS): SourceRow[] {
  const template = VIEW.rows.find((row) => row.kind === kind)!;
  const count = MANY_COUNTS[kind];
  const stepMs = (8 * 60 * MINUTE_MS) / count;
  return Array.from({ length: count }, (_, index) => {
    const startPlainDateTimeMs = getSessionPlainDateTimeMs(8, 0) + index * stepMs;
    return {
      ...template,
      id: `${kind}-${index}`,
      label: `${template.label.slice(0, 1)}-${index + 1}`,
      deviceId: DEVICE_OF[kind],
      startPlainDateTimeMs,
      endPlainDateTimeMs: kind === "photo" ? startPlainDateTimeMs : startPlainDateTimeMs + stepMs * 0.8,
    };
  });
}

/** A long day: 708 files, as the large test project holds them (for measuring and for “Harden”). */
const MANY_FILES: SessionView = {
  ...VIEW,
  rows: [...createManyRows("video"), ...createManyRows("photo"), ...createManyRows("audio")],
};

/** The states of the room “Zeitachse”. */
export const TIMELINE_STATES: GalleryState[] = [
  {
    id: "timeline-zoomed",
    design: "zeitachse",
    group: "rooms/timeline",
    title: "Time axis zoomed in: the frame on the day strip marks the visible part",
    render: showAfterSteps([{ type: "22", into: ZOOM_SELECTOR }], showApp(ROOM)),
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
    render: showApp(ROOM, { getSession: async () => NOTHING_PLACED }),
  },
  {
    id: "timeline-many",
    group: "rooms/timeline",
    title: "Time axis of a long day with 708 files",
    render: showApp(ROOM, { getSession: async () => MANY_FILES }),
  },
];
