/**
 * States of the gallery for the room “Zeitachse” that are about anchors: the card of a set anchor on the axis, the
 * flow that sets one by hand, listening to a set anchor, and fine alignment. Listed by `timeline.tsx` among the room's states.
 */
import type { DeviceView, SessionView } from "../../shared/api.ts";
import { showAfterSteps, showApp } from "./acting.tsx";
import { SESSION_ID, VIEW } from "./fixtures.ts";
import type { GalleryState } from "./states.tsx";
import {
  createPeaksWithLoudMoment,
  withPicturesAndPlayableRecordings,
  withPlayableRecordings,
} from "./timeline-media.tsx";

const ROOM = `/session/${SESSION_ID}/timeline`;

/** The lower mark of the anchor that ties the camera on the tripod to the recorder. */
const ANCHOR_MARK_SELECTOR = 'main li:nth-child(2) button[aria-haspopup="dialog"][aria-expanded]';
/** The rows of the table of clocks whose states are shown: the camera on the tripod (synced), the photos (not). */
const TRIPOD_ROW_SELECTOR = "main tbody tr:nth-child(2)";
const CAMERA_ROW_SELECTOR = "main tbody tr:nth-child(4)";

/** “Anker setzen” in the flow, the button before “Abbrechen”. */
const SET_ANCHOR_BUTTON_SELECTOR = 'main section[aria-label="Arbeitsbereich"] button:has(> svg):has(+ button)';

/** The photos with their clock 1:03 behind, as the time read in the photo says. */
const withPhotoClockSetFromObservedTime = (device: DeviceView): DeviceView =>
  device.id === "camera" ? { ...device, offsetMs: -63_000, offsetBasis: "manual" } : device;

/** The session after the time read in a photo set the photos' clock. */
const VIEW_AFTER_OBSERVED_TIME: SessionView = {
  ...VIEW,
  devices: VIEW.devices.map(withPhotoClockSetFromObservedTime),
  allDevices: VIEW.allDevices.map(withPhotoClockSetFromObservedTime),
};

/** The steps that read a time in the photo the flow shows first. */
const READ_TIME_IN_PHOTO_STEPS = [
  { click: `${CAMERA_ROW_SELECTOR} td:last-child button:first-of-type` },
  // “Uhrzeit ist zu sehen oder zu hören”
  { click: 'main h3 + div [role="radiogroup"] label:last-child input' },
  { type: "10:20:47", into: 'main h3 + div + div input[inputmode="numeric"]' },
];

/** The states about anchors, in the order one meets them. */
export const TIMELINE_ANCHOR_STATES: GalleryState[] = [
  {
    id: "timeline-anchor-card",
    design: "anker-detail",
    group: "rooms/timeline",
    title: "Time axis with the card of a set anchor open at its mark",
    render: showAfterSteps([{ click: ANCHOR_MARK_SELECTOR }], showApp(ROOM)),
  },
  {
    id: "timeline-anchor",
    design: "zeitachse-anker",
    group: "rooms/timeline",
    title:
      "Flow that sets an anchor for the photos by hand; the axis shows the first point and where the photos would move",
    render: withPicturesAndPlayableRecordings(
      showAfterSteps(
        [
          { click: `${CAMERA_ROW_SELECTOR} td:last-child button:first-of-type` },
          // The same moment is shown in the tripod's video, so the axis shows where the photos would move.
          { type: "v1", into: 'main section[aria-label="Arbeitsbereich"] select' },
        ],
        showApp(ROOM),
      ),
    ),
  },
  {
    id: "timeline-anchor-listening",
    group: "rooms/timeline",
    title: "Work area while the set anchor of the tripod camera is listened to, opened from the menu of its clock",
    render: withPlayableRecordings(
      showAfterSteps(
        [
          { click: `${TRIPOD_ROW_SELECTOR} button[aria-haspopup="menu"]` },
          { click: `${TRIPOD_ROW_SELECTOR} [role="menuitem"]:nth-of-type(1)` },
        ],
        showApp(ROOM),
      ),
    ),
  },
  {
    id: "timeline-fine-alignment",
    design: "zeitachse-fein",
    group: "rooms/timeline",
    title: "Work area with the fine alignment of the tripod camera's anchor, aligned automatically",
    render: withPlayableRecordings(
      showAfterSteps(
        [
          { click: `${TRIPOD_ROW_SELECTOR} button[aria-haspopup="menu"]` },
          { click: `${TRIPOD_ROW_SELECTOR} [role="menuitem"]:nth-of-type(2)` },
          // “Automatisch ausrichten”, the first button of the row that holds the two players.
          { click: "main div:has(> audio) > button:first-of-type" },
        ],
        showApp(ROOM, {
          // The loud moment of each file lies where the anchor ties it, the camera's a little off.
          waveformPeaks: async (sourceId, fromMediaMs, toMediaMs, bucketCount) =>
            createPeaksWithLoudMoment(fromMediaMs, toMediaMs, bucketCount, sourceId === "a1" ? 370_000 : 300),
          alignRefine: async () => ({ positionInBMediaMs: 300, score: 0.9, distinctness: 2.4 }),
        }),
      ),
    ),
  },
  {
    id: "timeline-fine-alignment-unplayable",
    group: "rooms/timeline",
    title: "Fine alignment whose recordings cannot be played (missing originals): it says so, and “Anhören” rests",
    render: showAfterSteps(
      [
        { click: `${TRIPOD_ROW_SELECTOR} button[aria-haspopup="menu"]` },
        { click: `${TRIPOD_ROW_SELECTOR} [role="menuitem"]:nth-of-type(2)` },
      ],
      showApp(ROOM, {
        waveformPeaks: async (sourceId, fromMediaMs, toMediaMs, bucketCount) =>
          createPeaksWithLoudMoment(fromMediaMs, toMediaMs, bucketCount, sourceId === "a1" ? 370_000 : 300),
      }),
    ),
  },
  {
    id: "timeline-anchor-visible-time",
    group: "rooms/timeline",
    title: "Anchor flow with a time that is read in the photo instead of a second recording",
    render: withPicturesAndPlayableRecordings(showAfterSteps(READ_TIME_IN_PHOTO_STEPS, showApp(ROOM))),
  },
  {
    id: "timeline-anchor-visible-time-set",
    group: "rooms/timeline",
    title: "Table of clocks right after the time read in a photo set the photos' clock: the row says “eben gesetzt”",
    render: withPicturesAndPlayableRecordings(
      showAfterSteps(
        [...READ_TIME_IN_PHOTO_STEPS, { click: SET_ANCHOR_BUTTON_SELECTOR }],
        showApp(ROOM, { addTimeEvidence: async () => VIEW_AFTER_OBSERVED_TIME }),
      ),
    ),
  },
];
