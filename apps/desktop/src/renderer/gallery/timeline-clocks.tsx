/**
 * States of the gallery for the room “Zeitachse” that are about the task panel with the table of clocks: the menu of
 * a device, an offset typed by hand, the help, the search for suggestions in the audio tracks (running, and without a
 * match for a device), and a suggestion that is weak, accepted, listened to, or cannot be played. Listed by
 * `timeline.tsx` among the room's states.
 */
import type { DeviceView, SessionView } from "../../shared/api.ts";
import { showAfterSteps, showApp } from "./acting.tsx";
import { SESSION_ID, VIEW } from "./fixtures.ts";
import type { GalleryState } from "./states.tsx";
import { withPlayableRecordings } from "./timeline-media.tsx";

const ROOM = `/session/${SESSION_ID}/timeline`;

/** The row of the phone in the table of clocks, for which a suggestion waits. */
const PHONE_ROW_SELECTOR = "main tbody tr:nth-child(3)";

/** “Wie funktioniert das?” in the head of the task panel. */
const CLOCK_HELP_LINK_SELECTOR = 'main section:last-of-type button[aria-haspopup="dialog"]';
/** The rows of the table of clocks whose states are shown: the camera on the tripod (synced), the photos (not). */
const TRIPOD_ROW_SELECTOR = "main tbody tr:nth-child(2)";
const CAMERA_ROW_SELECTOR = "main tbody tr:nth-child(4)";

/** The audio tracks were compared and the phone's matched no other recording. */
const VIEW_WITHOUT_PROPOSAL: SessionView = {
  ...VIEW,
  sources: VIEW.sources.map((source) => ({
    ...source,
    hasAudioAnalysis: source.kind === "audio" || source.kind === "video",
  })),
  proposals: [],
};

/** The audio tracks of the phone matched only weakly: the suggestion is to be listened to first. */
const VIEW_WITH_WEAK_PROPOSAL: SessionView = {
  ...VIEW,
  proposals: VIEW.proposals.map((proposal) => ({ ...proposal, confidence: 0.3 })),
};

/** The phone with its clock twelve seconds ahead, as its suggestion says; every other device as it is. */
const withSyncedPhone = (device: DeviceView): DeviceView =>
  device.id === "phone" ? { ...device, offsetMs: 12_000, offsetBasis: "anchor" } : device;

/**
 * The calls of a session in which the phone's suggestion gets accepted: once it is, the history names the step, so
 * the message with “Rückgängig” appears as in the app.
 */
function getAcceptingCalls() {
  let isAccepted = false;
  return {
    confirmAnchor: async () => {
      isAccepted = true;
      return VIEW_WITH_ACCEPTED_PROPOSAL;
    },
    historyState: async () =>
      isAccepted
        ? { undo: "Vorschlag übernommen: Handy Testperson A", redo: null, serial: 1 }
        : { undo: null, redo: null, serial: 0 },
  };
}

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
      note: "",
      conflictDifferenceMs: null,
      anchorOffsetMs: proposal.anchorOffsetMs,
      a: proposal.a,
      b: proposal.b,
    })),
  ],
  // Its clock goes twelve seconds ahead, so its files lie twelve seconds earlier than before.
  sources: VIEW.sources.map((source) =>
    source.deviceId === "phone" && source.startPlainDateTimeMs !== null && source.endPlainDateTimeMs !== null
      ? {
          ...source,
          startPlainDateTimeMs: source.startPlainDateTimeMs - 12_000,
          endPlainDateTimeMs: source.endPlainDateTimeMs - 12_000,
        }
      : source,
  ),
  // The main process says where they lay before (`placementsBeforeChange`); the axis draws them there as outlines.
  placementsBeforeChange: VIEW.sources.flatMap((source) =>
    source.deviceId === "phone" && source.startPlainDateTimeMs !== null
      ? [{ sourceId: source.id, startPlainDateTimeMs: source.startPlainDateTimeMs }]
      : [],
  ),
  proposals: [],
};
/** The states of the room “Zeitachse” around the table of clocks, in the order the room lists them. */
export const TIMELINE_CLOCK_STATES: GalleryState[] = [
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
      showApp(ROOM, getAcceptingCalls()),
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
];
