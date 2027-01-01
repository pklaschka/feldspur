/**
 * States of the gallery for the room “Zeitachse” that show the fine alignment of an anchor in the task panel: the
 * waveforms at every view, and the strip above them on which another place is chosen, for recordings that share a few
 * seconds, minutes or hours. Listed by `timeline.tsx` among the room's states.
 */
import { toMilliseconds } from "@feldspur/core/time";
import type { ReactNode } from "react";
import type { AutomaticAlignmentResult, SessionView } from "../../../shared/api/index.ts";
import type { Platform } from "../../platform/index.ts";
import { showAfterSteps, showApp, showInWindow, type GalleryStep } from "../acting.tsx";
import { SESSION_ID, SESSION_VIEW } from "../fixtures/index.ts";
import { createSpeechEnvelope, createSpeechPeaks, type SpeechRecording } from "../speech-sound.ts";
import { TRIPOD_ROW_SELECTOR } from "./timeline-clocks.tsx";
import { withPlayableRecordings } from "./timeline-media.tsx";
import type { GalleryState } from "../galleryState.ts";

/** What differs between the states: where the anchor is and how long the two recordings overlap. */
interface FineAlignmentScene {
  /** How far into the tripod camera's first video the anchor is. */
  cameraAnchorMediaMs: number;
  /** The length of that video, if not that of the session. */
  cameraDurationMs?: number;
  /**
   * Where in that video the invented sound has its moment 0, a click; by default a minute in
   * (`SOUND_START_IN_CAMERA_MEDIA_MS`).
   */
  soundStartInCameraMediaMs?: number;
  /** How far the match “Automatisch ausrichten” finds stands out (`AutomaticAlignmentResult.distinctness`). */
  matchDistinctness?: number;
}

const ROOM = `/session/${SESSION_ID}/timeline`;

const ANCHOR = SESSION_VIEW.anchors[0]!;

/** How far the anchor misses the moment: well visible at a second, out of view at a fifth of one. */
const ANCHOR_ERROR_MS = 137;

/**
 * Where in the tripod camera's first video the invented sound has its moment 0, a click. The minute before is quiet at
 * first, as when a camera is switched on before anything happens.
 */
const SOUND_START_IN_CAMERA_MEDIA_MS = 60_000 + ANCHOR_ERROR_MS;

/** The recorder is much quieter and has more hiss than the camera. */
const RECORDER_SOUND = { loudness: 0.06, noiseLevel: 0.012 };
const CAMERA_SOUND = { loudness: 0.9, noiseLevel: 0.004 };

/** The anchor inside the video, so the waveforms fill the widest view. */
const INSIDE_VIDEO: FineAlignmentScene = { cameraAnchorMediaMs: 60_000 };

/** The anchor at the very start of the video, as a search for matches sets it. */
const AT_VIDEO_START: FineAlignmentScene = { cameraAnchorMediaMs: 0 };

/** A video that runs with the recorder for more than two hours. */
const HOURS_SHARED: FineAlignmentScene = {
  cameraAnchorMediaMs: 0,
  cameraDurationMs: toMilliseconds({ hours: 2, minutes: 20 }),
};

/** A video of a few seconds, with words from its first moment on. */
const SECONDS_SHARED: FineAlignmentScene = {
  cameraAnchorMediaMs: 0,
  cameraDurationMs: toMilliseconds({ seconds: 6 }),
  soundStartInCameraMediaMs: 3_000 + ANCHOR_ERROR_MS,
};

/** The smallest window of the app (`SMALLEST_WINDOW_SIZE_PX` in `src/main/window/window-size.ts`). */
const SMALLEST_WINDOW_SIZE_PX = { width: 1280, height: 720 } as const;

/** The steps that open fine alignment of the tripod camera from the menu of its clock. */
const OPEN_FINE_ALIGNMENT_STEPS: readonly GalleryStep[] = [
  { click: `${TRIPOD_ROW_SELECTOR} button[aria-haspopup="menu"]` },
  { click: `${TRIPOD_ROW_SELECTOR} [role="menuitem"]:nth-of-type(2)` },
];

/** The row below the waveforms: it holds the two players. */
const CONTROLS_ROW_SELECTOR = "main div:has(> audio)";

/** “Automatisch ausrichten”, the first button of that row. */
const ALIGN_AUTOMATICALLY_STEP: GalleryStep = { click: `${CONTROLS_ROW_SELECTOR} > button:first-of-type` };

/** The positions of the groups of choices in that row, counted from 1. */
const CHOICE_GROUP_POSITIONS = { visibleDuration: 1, scale: 2 } as const;

/** The strip of the places above the waveforms. */
const PLACE_STRIP_SELECTOR = 'main [role="slider"][data-own-arrow-keys]:has(canvas):has(svg)';

/** A click on the strip next to a bang both recordings have, in the first third of what they share. */
const CHOOSE_PLACE_STEP: GalleryStep = { press: PLACE_STRIP_SELECTOR, atWidthFraction: 0.345 };

/** The states about fine alignment, in the order one meets them. */
export const TIMELINE_FINE_ALIGNMENT_STATES: GalleryState[] = [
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
    render: showAfterSteps(OPEN_FINE_ALIGNMENT_STEPS, showApp(ROOM, getFineAlignmentCalls(INSIDE_VIDEO))),
  },
  {
    id: "timeline-fine-alignment-start",
    group: "rooms/timeline",
    title:
      "Fine alignment of an anchor at the very start of the video: half the view is empty, the result column points to the strip",
    render: showFineAlignment([], AT_VIDEO_START),
  },
  {
    id: "timeline-fine-alignment-ambiguous",
    group: "rooms/timeline",
    title: "Fine alignment there after a search without a clear match: the anchor does not count as exact",
    render: showFineAlignment([ALIGN_AUTOMATICALLY_STEP], { ...AT_VIDEO_START, matchDistinctness: 1.1 }),
  },
  {
    id: "timeline-fine-alignment-place",
    group: "rooms/timeline",
    title: "Fine alignment after a click on the strip: another place, at a bang, the recordings lying as before",
    render: showFineAlignment([CHOOSE_PLACE_STEP], AT_VIDEO_START),
  },
  {
    id: "timeline-fine-alignment-place-aligned",
    group: "rooms/timeline",
    title: "Fine alignment aligned automatically at another place: the anchor with the place it had and the way back",
    render: showFineAlignment([CHOOSE_PLACE_STEP, ALIGN_AUTOMATICALLY_STEP], AT_VIDEO_START),
  },
  {
    id: "timeline-fine-alignment-hours",
    group: "rooms/timeline",
    title: "Fine alignment of two recordings that share more than two hours: the frame keeps a width one can grab",
    render: showFineAlignment([CHOOSE_PLACE_STEP], HOURS_SHARED),
  },
  {
    id: "timeline-fine-alignment-seconds",
    group: "rooms/timeline",
    title: "Fine alignment of two recordings that share six seconds",
    render: showFineAlignment([], SECONDS_SHARED),
  },
  {
    id: "timeline-fine-alignment-shorter-than-view",
    group: "rooms/timeline",
    title: "Fine alignment of the same recordings at half a minute: the frame takes the whole strip",
    render: showFineAlignment([getChoiceStep("visibleDuration", 4)], SECONDS_SHARED),
  },
  {
    id: "timeline-fine-alignment-smallest-window",
    group: "rooms/timeline",
    title: "Fine alignment at another place in the smallest window (1280 × 720)",
    render: showInWindow(SMALLEST_WINDOW_SIZE_PX, showFineAlignment([CHOOSE_PLACE_STEP], AT_VIDEO_START)),
  },
];

/** Fine alignment of the tripod camera's anchor after some steps. */
function showFineAlignment(steps: readonly GalleryStep[], scene: FineAlignmentScene = INSIDE_VIDEO): () => ReactNode {
  return withPlayableRecordings(
    showAfterSteps([...OPEN_FINE_ALIGNMENT_STEPS, ...steps], showApp(ROOM, getFineAlignmentCalls(scene))),
  );
}

/**
 * The calls of a session whose anchor is off by `ANCHOR_ERROR_MS`: both recordings hold the same speech, the recorder
 * much quieter and with more hiss, and “Automatisch ausrichten” finds where it matches.
 */
function getFineAlignmentCalls(scene: FineAlignmentScene): Partial<Platform> {
  const sessionView = getSceneView(scene);
  const getDurationMs = (sourceId: string) =>
    sessionView.sources.find((source) => source.id === sourceId)?.durationMs ?? 0;
  const camera: SpeechRecording = {
    ...CAMERA_SOUND,
    soundStartMediaMs: scene.soundStartInCameraMediaMs ?? SOUND_START_IN_CAMERA_MEDIA_MS,
    durationMs: getDurationMs(ANCHOR.b.sourceId),
  };
  const recorder: SpeechRecording = {
    ...RECORDER_SOUND,
    // Where the same sound is in the recorder's file, measured from where the anchor should be.
    soundStartMediaMs: ANCHOR.a.atMediaMs + camera.soundStartMediaMs - ANCHOR_ERROR_MS - scene.cameraAnchorMediaMs,
    durationMs: getDurationMs(ANCHOR.a.sourceId),
  };
  return {
    getSession: async () => sessionView,
    getEnvelopes: async () => ({
      [ANCHOR.a.sourceId]: createSpeechEnvelope(recorder),
      [ANCHOR.b.sourceId]: createSpeechEnvelope(camera),
    }),
    getWaveformPeaks: async (sourceId, fromMediaMs, toMediaMs, bucketCount) =>
      createSpeechPeaks(fromMediaMs, toMediaMs, bucketCount, sourceId === ANCHOR.a.sourceId ? recorder : camera),
    findAutomaticAlignment: async ({ positionInAMediaMs }): Promise<AutomaticAlignmentResult> => ({
      positionInBMediaMs: positionInAMediaMs - recorder.soundStartMediaMs + camera.soundStartMediaMs,
      score: 0.9,
      distinctness: scene.matchDistinctness ?? 2.4,
    }),
  };
}

/** The session with the anchor and the tripod camera's first video as the scene has them. */
function getSceneView({ cameraAnchorMediaMs, cameraDurationMs }: FineAlignmentScene): SessionView {
  return {
    ...SESSION_VIEW,
    anchors: SESSION_VIEW.anchors.map((anchor) => ({
      ...anchor,
      b: { ...anchor.b, atMediaMs: cameraAnchorMediaMs },
    })),
    sources: SESSION_VIEW.sources.map((source) =>
      source.id === ANCHOR.b.sourceId && cameraDurationMs ? { ...source, durationMs: cameraDurationMs } : source,
    ),
  };
}

/** Picks a choice of the row below the waveforms by its place: the group in the row, and the choice in the group. */
function getChoiceStep(choiceGroup: keyof typeof CHOICE_GROUP_POSITIONS, choicePosition: number): GalleryStep {
  const groupSelector = `${CONTROLS_ROW_SELECTOR} > :nth-child(${CHOICE_GROUP_POSITIONS[choiceGroup]})`;
  return { click: `${groupSelector} label:nth-of-type(${choicePosition}) input` };
}
