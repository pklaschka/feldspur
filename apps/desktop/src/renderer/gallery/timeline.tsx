/**
 * States of the gallery for the room “Zeitachse” (stage 4 of the implementation plan, #251): the time axis zoomed
 * in as the design shows it, with a file the address points at, a session in which nothing has a position, and a
 * long day with as many files as the large test project holds, a session that forms episodes, the legend, and the
 * work area with the table of clocks, and the search for suggestions in the audio tracks (running, and without a
 * match for a device), and the flow that sets an anchor by hand.
 */
import { toMilliseconds } from "@feldspur/core/time";
import type { ReactNode } from "react";
import type { DeviceRow, SessionView, SourceRow } from "../../shared/api.ts";
import { MediaAddressProvider } from "../platform/index.ts";
import { showAfterSteps, showApp } from "./acting.tsx";
import { SESSION_ID, VIEW } from "./fixtures.ts";
import { getSessionPlainDateTimeMs } from "./material-fixture.ts";
import type { GalleryState } from "./states.tsx";

const ROOM = `/session/${SESSION_ID}/timeline`;

/** Long enough for the reference of the suggestion, which is listened to from 22:15 on. */
const SILENT_RECORDING_DURATION_MS = toMilliseconds({ minutes: 23 });
/** The fewest samples a player takes, so the silence stays small. */
const SILENT_RECORDING_SAMPLE_RATE = 3000;

let silentRecordingAddress: string | null = null;

/**
 * The address of a silent WAV file (8 bit, mono) in place of every original, made once: players load it and can
 * play, where the gallery's picture would make them report an error. A `data:` address, as the page's content
 * security policy allows no other for media.
 */
function getSilentRecordingAddress(): string {
  if (silentRecordingAddress) return silentRecordingAddress;
  // One sample goes with the header (44 + 1 bytes, a whole number of base64 groups); the rest are groups of three.
  const groupCount = Math.ceil(((SILENT_RECORDING_DURATION_MS / 1000) * SILENT_RECORDING_SAMPLE_RATE - 1) / 3);
  const sampleCount = 1 + 3 * groupCount;
  const header = new DataView(new ArrayBuffer(45));
  const writeText = (offset: number, text: string) =>
    [...text].forEach((character, index) => header.setUint8(offset + index, character.charCodeAt(0)));
  writeText(0, "RIFF");
  header.setUint32(4, 36 + sampleCount, true);
  writeText(8, "WAVEfmt ");
  header.setUint32(16, 16, true); // size of the format chunk
  header.setUint16(20, 1, true); // PCM
  header.setUint16(22, 1, true); // mono
  header.setUint32(24, SILENT_RECORDING_SAMPLE_RATE, true);
  header.setUint32(28, SILENT_RECORDING_SAMPLE_RATE, true); // bytes per second
  header.setUint16(32, 1, true); // bytes per sample
  header.setUint16(34, 8, true); // bits per sample
  writeText(36, "data");
  header.setUint32(40, sampleCount, true);
  // 128 is the middle of unsigned 8-bit samples: silence. Three of them are “gICA” in base64.
  header.setUint8(44, 128);
  const headerText = String.fromCharCode(...new Uint8Array(header.buffer));
  silentRecordingAddress = `data:audio/wav;base64,${btoa(headerText)}${"gICA".repeat(groupCount)}`;
  return silentRecordingAddress;
}

/** The gallery's picture, in place of every photo. */
const PICTURE_ADDRESS = new URL("./picture.svg", import.meta.url).href;
/** The photos of the session: they show the picture, where a silent recording would show nothing. */
const PHOTO_IDS = new Set(VIEW.rows.filter((row) => row.kind === "photo").map((row) => row.id));

/** Shows the state with photos that show a picture and recordings whose players can be moved. */
function withPicturesAndPlayableRecordings(render: () => ReactNode): () => ReactNode {
  const getAddress = (sourceId: string) => (PHOTO_IDS.has(sourceId) ? PICTURE_ADDRESS : getSilentRecordingAddress());
  return () => <MediaAddressProvider value={getAddress}>{render()}</MediaAddressProvider>;
}

/** Shows the state with players that can play (`getSilentRecordingAddress`). */
function withPlayableRecordings(render: () => ReactNode): () => ReactNode {
  return () => <MediaAddressProvider value={getSilentRecordingAddress}>{render()}</MediaAddressProvider>;
}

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

/** The audio tracks were compared and the phone's matched no other recording. */
const VIEW_WITHOUT_PROPOSAL: SessionView = {
  ...VIEW,
  rows: VIEW.rows.map((row) => ({ ...row, hasAudioAnalysis: row.kind === "audio" || row.kind === "video" })),
  proposals: [],
};

/** The audio tracks of the phone matched only weakly: the suggestion is to be listened to first. */
const VIEW_WITH_WEAK_PROPOSAL: SessionView = {
  ...VIEW,
  proposals: VIEW.proposals.map((proposal) => ({ ...proposal, confidence: 0.3 })),
};

/** The phone with its clock twelve seconds ahead, as its suggestion says; every other device as it is. */
const withSyncedPhone = (device: DeviceRow): DeviceRow =>
  device.id === "phone" ? { ...device, offsetMs: 12_000, offsetBasis: "anchor" } : device;

/** The session after the phone's suggestion was accepted: its clock is synced by a second anchor. */
const VIEW_WITH_ACCEPTED_PROPOSAL: SessionView = {
  ...VIEW,
  devices: VIEW.devices.map(withSyncedPhone),
  allDevices: VIEW.allDevices.map(withSyncedPhone),
  anchors: [
    ...VIEW.anchors,
    ...VIEW.proposals.map((proposal) => ({
      id: proposal.anchorId,
      kind: "audio-correlation" as const,
      description: proposal.description,
      note: "",
      conflictDifferenceMs: null,
      a: proposal.a,
      b: proposal.b,
    })),
  ],
  proposals: [],
};
/** The row of the phone in the table of clocks, for which a suggestion waits. */
const PHONE_ROW_SELECTOR = "main tbody tr:nth-child(3)";

/** “Zeichenerklärung” above the axis. */
const LEGEND_BUTTON_SELECTOR = 'main button[aria-haspopup="dialog"]';

/** “Wie funktioniert das?” in the head of the work area. */
const CLOCK_HELP_LINK_SELECTOR = 'main section:last-of-type button[aria-haspopup="dialog"]';
/** The rows of the table of clocks whose states are shown: the camera on the tripod (synced), the photos (not). */
const TRIPOD_ROW_SELECTOR = "main tbody tr:nth-child(2)";
const CAMERA_ROW_SELECTOR = "main tbody tr:nth-child(4)";

/** Start and end of the session's three episodes, as hours and minutes of the day. */
const EPISODE_TIMES = [
  [10, 2, 10, 58],
  [11, 40, 12, 31],
  [13, 5, 13, 40],
] as const;
const EPISODES = EPISODE_TIMES.map(([startHour, startMinute, endHour, endMinute], index) => ({
  index: index + 1,
  startPlainDateTimeMs: getSessionPlainDateTimeMs(startHour, startMinute),
  endPlainDateTimeMs: getSessionPlainDateTimeMs(endHour, endMinute),
  sourceLabels: ["A-01"],
}));

/** The session with episodes switched on: three episodes, the gaps between them, one loud spot in the middle of each gap. */
const VIEW_WITH_EPISODES: SessionView = {
  ...VIEW,
  session: { ...VIEW.session, episodes: true },
  episodes: EPISODES,
  gaps: EPISODES.slice(1).map((episode, index) => {
    const startPlainDateTimeMs = EPISODES[index]!.endPlainDateTimeMs;
    const endPlainDateTimeMs = episode.startPlainDateTimeMs;
    return {
      startPlainDateTimeMs,
      endPlainDateTimeMs,
      itemLabels: [],
      loudAtPlainDateTimeMs: [(startPlainDateTimeMs + endPlainDateTimeMs) / 2],
    };
  }),
  episodeEdits: 1,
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
    group: "rooms/timeline",
    title: "Time axis zoomed in: the frame on the day strip marks the visible part",
    render: showAfterSteps([{ type: "22", into: ZOOM_SLIDER_SELECTOR }], showApp(ROOM)),
  },
  {
    id: "timeline-episodes",
    design: "zeitachse",
    group: "rooms/timeline",
    title: "Time axis of a session that forms episodes: the episodes row with grips, gaps and loud spots",
    render: showApp(ROOM, { getSession: async () => VIEW_WITH_EPISODES }),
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
  {
    id: "timeline-clock-menu",
    design: "zeitachse-uhr-menue",
    group: "rooms/timeline",
    title: "Table of clocks with the menu of a synced device open",
    render: showAfterSteps([{ click: `${TRIPOD_ROW_SELECTOR} button[aria-haspopup="menu"]` }], showApp(ROOM)),
  },
  {
    id: "timeline-clock-offset",
    design: "zeitachse-abweichung",
    group: "rooms/timeline",
    title: "Table of clocks while the offset of a device is typed by hand",
    render: showAfterSteps(
      [
        { click: `${CAMERA_ROW_SELECTOR} button[aria-haspopup="menu"]` },
        { click: `${CAMERA_ROW_SELECTOR} [role="menuitem"]` },
        { type: "103", into: `${CAMERA_ROW_SELECTOR} input` },
        // “geht nach”, as in the design.
        { click: `${CAMERA_ROW_SELECTOR} [role="radiogroup"] label:last-child input` },
      ],
      showApp(ROOM),
    ),
  },
  {
    id: "timeline-clock-help",
    design: "zeitachse-hilfe",
    group: "rooms/timeline",
    title: "Work area with “Wie funktioniert das?” open",
    render: showAfterSteps([{ click: CLOCK_HELP_LINK_SELECTOR }], showApp(ROOM)),
  },
  {
    id: "timeline-search-running",
    group: "rooms/timeline",
    title: "Work area while the audio tracks are compared",
    render: showApp(ROOM, {
      getAnalysisRun: async () => ({
        sessionId: SESSION_ID,
        done: 2,
        total: 5,
        fileName: "PXL_20260914_102412.mp4",
        cancelling: false,
      }),
    }),
  },
  {
    id: "timeline-no-proposal",
    design: "zeitachse-kein-treffer",
    group: "rooms/timeline",
    title: "Table of clocks after a search that found no match for a device",
    render: showApp(ROOM, { getSession: async () => VIEW_WITHOUT_PROPOSAL }),
  },
  {
    id: "timeline-proposal-weak",
    design: "zeitachse-unsicher",
    group: "rooms/timeline",
    title: "Table of clocks with a suggestion whose audio tracks matched only weakly",
    render: showApp(ROOM, { getSession: async () => VIEW_WITH_WEAK_PROPOSAL }),
  },
  {
    id: "timeline-proposal-accepted",
    design: "zeitachse-uebernommen",
    group: "rooms/timeline",
    title: "Table of clocks right after a suggestion was accepted",
    render: showAfterSteps(
      [{ click: `${PHONE_ROW_SELECTOR} td:last-child button:first-of-type` }],
      showApp(ROOM, { confirmAnchor: async () => VIEW_WITH_ACCEPTED_PROPOSAL }),
    ),
  },
  {
    id: "timeline-proposal-listening",
    design: "zeitachse-wiedergabe",
    group: "rooms/timeline",
    title: "Work area while the two recordings of a suggestion sound together",
    render: withPlayableRecordings(
      showAfterSteps([{ click: `${PHONE_ROW_SELECTOR} td:last-child button:nth-of-type(2)` }], showApp(ROOM)),
    ),
  },
  {
    id: "timeline-proposal-unplayable",
    group: "rooms/timeline",
    title: "Listening to a suggestion whose phone video cannot be played (missing original)",
    render: showAfterSteps([{ click: `${PHONE_ROW_SELECTOR} td:last-child button:nth-of-type(2)` }], showApp(ROOM)),
  },
  {
    id: "timeline-anchor",
    design: "zeitachse-anker",
    group: "rooms/timeline",
    title: "Work area with the flow that sets an anchor for the photos by hand",
    render: withPicturesAndPlayableRecordings(
      showAfterSteps([{ click: `${CAMERA_ROW_SELECTOR} td:last-child button:first-of-type` }], showApp(ROOM)),
    ),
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
