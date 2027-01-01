/**
 * States of the gallery for the room “Zeitachse” that are about the task panel with the table of clocks: the menu of
 * a device, an offset typed by hand, the help, the search for suggestions in the audio tracks (running, without a match
 * for a device, and with nothing to compare), and a suggestion that is weak, is shown beside an estimate, is accepted,
 * listened to, or cannot be played. Listed by `timeline.tsx` among the room's states.
 */
import type { SessionView } from "../../../shared/api/index.ts";
import { showAfterSteps, showApp } from "../acting.tsx";
import { SESSION_ID, SESSION_VIEW } from "../fixtures/index.ts";
import { withPlayableRecordings } from "./timeline-media.tsx";
import { VIEW_WITH_ACCEPTED_PROPOSAL } from "./timeline-views.ts";
import type { GalleryState } from "../galleryState.ts";

const ROOM = `/session/${SESSION_ID}/timeline`;

/** The row of the camera on the tripod in the table of clocks, whose clock is synced by an anchor. */
export const TRIPOD_ROW_SELECTOR = "main tbody tr:nth-child(2)";
/** The row of the phone in the table of clocks, for which a suggestion waits. */
export const PHONE_ROW_SELECTOR = "main tbody tr:nth-child(3)";
/** The row of the photos (“Fotos Gehege”) in the table of clocks, whose clock is not synced. */
export const PHOTOS_ROW_SELECTOR = "main tbody tr:nth-child(4)";

/** “Wie funktioniert das?” in the head of the task panel. */
const CLOCK_HELP_LINK_SELECTOR = 'main section:last-of-type button[aria-haspopup="dialog"]';

/** The audio tracks were compared and the phone's matched no other recording. */
const VIEW_WITHOUT_PROPOSAL: SessionView = {
  ...SESSION_VIEW,
  sources: SESSION_VIEW.sources.map((source) => ({
    ...source,
    hasAudioAnalysis: source.sourceKind === "audio" || source.sourceKind === "video",
  })),
  proposals: [],
};

/** The audio tracks of the phone matched only weakly: the suggestion is to be listened to first. */
const VIEW_WITH_WEAK_PROPOSAL: SessionView = {
  ...SESSION_VIEW,
  proposals: SESSION_VIEW.proposals.map((proposal) => ({ ...proposal, confidence: 0.3 })),
};

/**
 * “Uhr stimmt” for the phone, for which the search then found an offset: the suggestion is shown beside the estimate.
 */
const VIEW_WITH_PROPOSAL_BESIDE_ESTIMATE: SessionView = {
  ...SESSION_VIEW,
  devices: SESSION_VIEW.devices.map((device) =>
    device.id === "phone" ? { ...device, offsetMs: 0, offsetBasis: "manual" } : device,
  ),
};

/** “Vorschläge aus den Tonspuren suchen”, the first button in the tools of the task panel's head. */
const SEARCH_BUTTON_SELECTOR = "main section:last-of-type header button:has(> svg)";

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
        { click: `${PHOTOS_ROW_SELECTOR} button[aria-haspopup="menu"]` },
        // “Abweichung von Hand eintragen”, after “Anker setzen…” and “Uhr stimmt” of a clock not synced yet.
        { click: `${PHOTOS_ROW_SELECTOR} [role="menuitem"]:nth-of-type(3)` },
        { type: "103", into: `${PHOTOS_ROW_SELECTOR} input` },
        // “geht nach”, as in the design.
        { click: `${PHOTOS_ROW_SELECTOR} [role="radiogroup"] label:last-child input` },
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
    id: "timeline-search-nothing-to-compare",
    group: "rooms/timeline",
    title: "Message of a search that had nothing to compare: the recorder has no time of day yet, and what helps",
    render: showAfterSteps(
      [{ click: SEARCH_BUTTON_SELECTOR }],
      showApp(ROOM, {
        analyze: async () => ({
          sessionView: SESSION_VIEW,
          analyzed: 0,
          failed: null,
          anchorSearchIssue: { issueKind: "referenceUntimed", sourceIds: ["a1"] },
        }),
      }),
    ),
  },
  {
    id: "timeline-proposal-beside-estimate",
    group: "rooms/timeline",
    title: "Table of clocks with a suggestion beside an offset that was only estimated by hand",
    render: showApp(ROOM, { getSession: async () => VIEW_WITH_PROPOSAL_BESIDE_ESTIMATE }),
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
    getHistoryState: async () =>
      isAccepted
        ? { undo: "Vorschlag übernommen: Handy Testperson A", redo: null, serial: 1 }
        : { undo: null, redo: null, serial: 0 },
  };
}
