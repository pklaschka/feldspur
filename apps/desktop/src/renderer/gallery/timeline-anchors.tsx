/**
 * States of the gallery for the room “Zeitachse” that are about anchors: the card of a set anchor on the axis, the
 * flow that sets one by hand, listening to a set anchor, and fine alignment. Listed by `timeline.tsx` among the room's
 * states.
 */
import type { Platform } from "../platform/index.ts";
import type { DeviceView, SessionView } from "../../shared/api.ts";
import { showAfterSteps, showApp, type GalleryStep } from "./acting.tsx";
import { SESSION_ID, SESSION_VIEW } from "./fixtures.ts";
import { createSpeechPeaks } from "./speech-sound.ts";
import type { GalleryState } from "./states.tsx";
import { withPicturesAndPlayableRecordings, withPlayableRecordings } from "./timeline-media.tsx";
import { getViewWithCameraAnchored } from "./timeline-views.ts";
import { PHONE_ROW_SELECTOR, PHOTOS_ROW_SELECTOR, TRIPOD_ROW_SELECTOR } from "./timeline-clocks.tsx";

const ROOM = `/session/${SESSION_ID}/timeline`;

/** The lower mark of the anchor that ties the camera on the tripod to the recorder. */
const ANCHOR_MARK_SELECTOR = 'main li:nth-child(2) button[aria-haspopup="dialog"][aria-expanded]';

const [TRIPOD_FIRST_VIDEO, TRIPOD_SECOND_VIDEO] = ["v1", "v2"].map((sourceId) =>
  SESSION_VIEW.sources.find((source) => source.id === sourceId)!,
);
/** The session with a second anchor that ties the start of the tripod camera's second video to its first one. */
const VIEW_WITH_ANCHOR_ON_ONE_TRACK: SessionView = {
  ...SESSION_VIEW,
  anchors: [
    ...SESSION_VIEW.anchors,
    {
      ...SESSION_VIEW.anchors[0]!,
      id: "anchor-same-track",
      a: { sourceId: "v2", atMediaMs: 0 },
      b: {
        sourceId: "v1",
        atMediaMs: TRIPOD_SECOND_VIDEO!.startPlainDateTimeMs! - TRIPOD_FIRST_VIDEO!.startPlainDateTimeMs!,
      },
    },
  ],
};

/**
 * The session with no suggestion for the phone and its photos without a time of its clock, so that the first file
 * of the phone in “Anker setzen” is its video.
 */
const VIEW_WITH_PHONE_VIDEO_FIRST: SessionView = {
  ...SESSION_VIEW,
  sources: SESSION_VIEW.sources.map((source) =>
    source.deviceId === "phone" && source.sourceKind === "photo"
      ? { ...source, deviceClockStartPlainDateTimeMs: null }
      : source,
  ),
  proposals: [],
};

/** “Anker setzen” in the flow, the button before “Abbrechen”. */
const SET_ANCHOR_BUTTON_SELECTOR = "main section[data-task] button:has(> svg):has(+ button)";

/** The session after the time read in a photo set the photos' clock. */
const VIEW_AFTER_OBSERVED_TIME: SessionView = {
  ...SESSION_VIEW,
  devices: SESSION_VIEW.devices.map(withPhotoClockSetFromObservedTime),
  allDevices: SESSION_VIEW.allDevices.map(withPhotoClockSetFromObservedTime),
};

/** The steps that read a time in the photo the flow shows first. */
const READ_TIME_IN_PHOTO_STEPS = [
  { click: `${PHOTOS_ROW_SELECTOR} td:last-child button:first-of-type` },
  // “Uhrzeit ist zu sehen oder zu hören”
  { click: 'main h3 + div [role="radiogroup"] label:last-child input' },
  { type: "10:20:47", into: 'main h3 + div + div input[inputmode="numeric"]' },
];

/** How far into the tripod camera's first video the anchor for fine alignment lies. */
const CAMERA_ANCHOR_MEDIA_MS = 60_000;

/** How far that anchor misses the moment: well visible at a second, out of view at a fifth of one. */
const ANCHOR_ERROR_MS = 137;

/** The session with the anchor of the tripod camera inside its video, so the waveforms fill the widest view. */
const VIEW_WITH_ANCHOR_INSIDE_VIDEO: SessionView = {
  ...SESSION_VIEW,
  anchors: SESSION_VIEW.anchors.map((anchor) => ({
    ...anchor,
    b: { ...anchor.b, atMediaMs: CAMERA_ANCHOR_MEDIA_MS },
  })),
};

/** The steps that open fine alignment of the tripod camera from the menu of its clock. */
const OPEN_FINE_ALIGNMENT_STEPS: readonly GalleryStep[] = [
  { click: `${TRIPOD_ROW_SELECTOR} button[aria-haspopup="menu"]` },
  { click: `${TRIPOD_ROW_SELECTOR} [role="menuitem"]:nth-of-type(2)` },
];

/** The row below the waveforms: it holds the two players. */
const CONTROLS_ROW_SELECTOR = "main div:has(> audio)";

/** “Automatisch ausrichten”, the first button of that row. */
const ALIGN_AUTOMATICALLY_STEP: GalleryStep = { click: `${CONTROLS_ROW_SELECTOR} > button:first-of-type` };

/** Where the groups of choices stand in that row, counted from 1. */
const CHOICE_GROUP_POSITIONS = { visibleDuration: 1, scale: 2 } as const;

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
          { click: `${PHOTOS_ROW_SELECTOR} td:last-child button:first-of-type` },
          // The same moment is shown in the tripod's video, so the axis shows where the photos would move.
          { type: "v1", into: "main section[data-task] select" },
        ],
        showApp(ROOM),
      ),
    ),
  },
  {
    id: "timeline-anchor-set",
    design: "zeitachse-anker-gesetzt",
    group: "rooms/timeline",
    title:
      "Right after an anchor set by hand synced the photos' clock: the row says “eben gesetzt”, the photos move into place, a message offers “Rückgängig”",
    render: withPicturesAndPlayableRecordings(
      showAfterSteps(
        [
          { click: `${PHOTOS_ROW_SELECTOR} td:last-child button:first-of-type` },
          { type: "v1", into: "main section[data-task] select" },
          { click: SET_ANCHOR_BUTTON_SELECTOR },
        ],
        showApp(ROOM, getAnchorSettingCalls()),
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
    render: showFineAlignment([ALIGN_AUTOMATICALLY_STEP]),
  },
  {
    id: "timeline-fine-alignment-before",
    group: "rooms/timeline",
    title: "Fine alignment before any move: the peaks of the outline lie beside those of the surface",
    render: showFineAlignment([]),
  },
  {
    id: "timeline-fine-alignment-linear",
    group: "rooms/timeline",
    title: "Fine alignment aligned automatically, the heights as measured (“linear”)",
    render: showFineAlignment([ALIGN_AUTOMATICALLY_STEP, getChoiceStep("scale", 2)]),
  },
  {
    id: "timeline-fine-alignment-closest",
    group: "rooms/timeline",
    title: "Fine alignment aligned automatically at the closest view, a fifth of a second",
    render: showFineAlignment([ALIGN_AUTOMATICALLY_STEP, getChoiceStep("visibleDuration", 1)]),
  },
  {
    id: "timeline-fine-alignment-five-seconds",
    group: "rooms/timeline",
    title: "Fine alignment aligned automatically over five seconds: syllables, pauses and clicks stay apart",
    render: showFineAlignment([ALIGN_AUTOMATICALLY_STEP, getChoiceStep("visibleDuration", 3)]),
  },
  {
    id: "timeline-fine-alignment-widest",
    group: "rooms/timeline",
    title: "Fine alignment aligned automatically at the widest view, half a minute",
    render: showFineAlignment([ALIGN_AUTOMATICALLY_STEP, getChoiceStep("visibleDuration", 4)]),
  },
  {
    id: "timeline-fine-alignment-unplayable",
    group: "rooms/timeline",
    title: "Fine alignment whose recordings cannot be played (missing originals): it says so, and “Anhören” rests",
    render: showAfterSteps(OPEN_FINE_ALIGNMENT_STEPS, showApp(ROOM, getFineAlignmentCalls())),
  },
  {
    id: "timeline-anchor-visible-time",
    group: "rooms/timeline",
    title:
      "Anchor flow with a time that is read in the photo instead of a second recording; “Abspielen” rests, as no pane shows a recording",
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
  {
    id: "timeline-anchor-visible-time-in-video",
    group: "rooms/timeline",
    title: "Anchor flow with a time at a point of a video: asks whether it is seen or heard",
    render: withPicturesAndPlayableRecordings(
      showAfterSteps(
        [
          { click: `${PHONE_ROW_SELECTOR} td:last-child button:first-of-type` },
          // “Uhrzeit ist zu sehen oder zu hören”
          { click: 'main h3 + div [role="radiogroup"] label:last-child input' },
          { type: "10:24:00", into: 'main h3 + div + div input[inputmode="numeric"]' },
        ],
        showApp(ROOM, { getSession: async () => VIEW_WITH_PHONE_VIDEO_FIRST }),
      ),
    ),
  },
  {
    id: "timeline-anchor-same-track",
    group: "rooms/timeline",
    title: "Time axis with an anchor between two videos of the tripod camera: one mark on its track, not two",
    render: showApp(ROOM, { getSession: async () => VIEW_WITH_ANCHOR_ON_ONE_TRACK }),
  },
];

/**
 * The calls of a session in which an anchor gets set for the photos: once it is, the history names the step, so the
 * message with “Rückgängig” appears as in the app.
 */
function getAnchorSettingCalls() {
  let isAnchorSet = false;
  return {
    addAnchor: async () => {
      isAnchorSet = true;
      return getViewWithCameraAnchored(SESSION_VIEW, true);
    },
    getHistoryState: async () =>
      isAnchorSet ? { undo: "Anker gesetzt", redo: null, serial: 1 } : { undo: null, redo: null, serial: 0 },
  };
}

/** The photos with their clock 1:03 behind, as the time read in the photo says. */
function withPhotoClockSetFromObservedTime(device: DeviceView): DeviceView {
  return device.id === "camera" ? { ...device, offsetMs: -63_000, offsetBasis: "manual" } : device;
}

/** Fine alignment of the tripod camera's anchor, whose moment lies a minute into both recordings, after some steps. */
function showFineAlignment(steps: readonly GalleryStep[]) {
  return withPlayableRecordings(
    showAfterSteps([...OPEN_FINE_ALIGNMENT_STEPS, ...steps], showApp(ROOM, getFineAlignmentCalls())),
  );
}

/**
 * The calls of a session whose anchor is off by `ANCHOR_ERROR_MS`: both recordings hold the same speech, the recorder
 * much quieter and with more hiss, and “Automatisch ausrichten” finds where it matches.
 */
function getFineAlignmentCalls(): Partial<Platform> {
  const soundStartInCameraMediaMs = CAMERA_ANCHOR_MEDIA_MS + ANCHOR_ERROR_MS;
  return {
    getSession: async () => VIEW_WITH_ANCHOR_INSIDE_VIDEO,
    getWaveformPeaks: async (sourceId, fromMediaMs, toMediaMs, bucketCount) =>
      createSpeechPeaks(
        fromMediaMs,
        toMediaMs,
        bucketCount,
        sourceId === SESSION_VIEW.anchors[0]!.a.sourceId
          ? { soundStartMediaMs: SESSION_VIEW.anchors[0]!.a.atMediaMs, loudness: 0.06, noiseLevel: 0.012 }
          : { soundStartMediaMs: soundStartInCameraMediaMs, loudness: 0.9, noiseLevel: 0.004 },
      ),
    alignRefine: async () => ({ positionInBMediaMs: soundStartInCameraMediaMs, score: 0.9, distinctness: 2.4 }),
  };
}

/** Picks a choice of the row below the waveforms by its place: the group in the row, and the choice in the group. */
function getChoiceStep(choiceGroup: keyof typeof CHOICE_GROUP_POSITIONS, choicePosition: number): GalleryStep {
  const groupSelector = `${CONTROLS_ROW_SELECTOR} > :nth-child(${CHOICE_GROUP_POSITIONS[choiceGroup]})`;
  return { click: `${groupSelector} label:nth-of-type(${choicePosition}) input` };
}
