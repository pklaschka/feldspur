// long-file: the states of one task with the few views they need; split up, a state would lose its view
/**
 * States of the gallery for the task “Zu entscheiden” of the room “Zeitachse”: the list of points, the sidebar of a
 * contradiction in its three states, a group of similar contradictions, and the dialog “Uhrzeit eintragen” opened
 * from a row. Listed by `timeline.tsx` among the room's states.
 */
import type { EvidenceKind } from "@feldspur/core";
import { toMilliseconds } from "@feldspur/core/time";
import type { DecisionView, DeviceView, EvidenceView, SessionView, SourceView } from "../../shared/api.ts";
import { showAfterSteps, showApp } from "./acting.tsx";
import { SESSION_ID, VIEW } from "./fixtures.ts";
import { createSourceView, getSessionPlainDateTimeMs } from "./material-fixture.ts";
import type { GalleryState } from "./states.tsx";
import { withPicturesAndPlayableRecordings } from "./timeline-media.tsx";

const TASK = `/session/${SESSION_ID}/timeline/decisions`;

// Selectors without the UI's words, so the steps act alike in German and in English.
/** The sidebar of the open point, for the steps that act in it: the room's only sidebar. */
const INSPECTOR_SELECTOR = "main aside";
/** The task panel showing “Zu entscheiden”, which holds the list of points. */
const TASK_PANEL_SELECTOR = 'section[data-task="decisions"]';

/** How far the metadata of V-03 lie behind its file name: the video's length, 7:28. */
const CONFLICT_DIFFERENCE_MS = toMilliseconds({ minutes: 7, seconds: 28 });

/** A piece of evidence that names `startPlainDateTimeMs` as the file's start, compared with where the file lies. */
function createComparedEvidence(
  source: SourceView,
  given: { id: string; kind: EvidenceKind; startPlainDateTimeMs: number; chosen?: boolean },
): EvidenceView {
  const chosen = given.chosen ?? false;
  const differenceMs = given.startPlainDateTimeMs - source.startPlainDateTimeMs!;
  return {
    id: given.id,
    kind: given.kind,
    raw: "",
    chosen,
    enabled: true,
    own: false,
    derived: false,
    uncertaintyMs: toMilliseconds({ seconds: 1 }),
    compare: {
      evidenceId: given.id,
      kind: given.kind,
      startPlainDateTimeMs: given.startPlainDateTimeMs,
      uncertaintyMs: toMilliseconds({ seconds: 1 }),
      evidencePlainDateTimeMs: given.startPlainDateTimeMs,
      convertedFromUTC: false,
      correctionMs: 0,
      differenceMs,
      allowedMs: toMilliseconds({ seconds: 2 }),
      verdict: chosen ? "chosen" : differenceMs === 0 ? "agrees" : "conflict",
      ...(chosen || differenceMs === 0 ? {} : { severity: "strong" as const }),
      enabled: true,
    },
  };
}

/** The two pieces of evidence of a phone video: its file name (used) and its metadata, later by the video's length. */
const createFileNameAndMetadata = (source: SourceView): EvidenceView[] => [
  createComparedEvidence(source, {
    id: `ev-${source.id}-filename`,
    kind: "filename",
    startPlainDateTimeMs: source.startPlainDateTimeMs!,
    chosen: true,
  }),
  createComparedEvidence(source, {
    id: `ev-${source.id}-metadata`,
    kind: "metadata",
    startPlainDateTimeMs: source.startPlainDateTimeMs! + (source.durationMs ?? CONFLICT_DIFFERENCE_MS),
  }),
];

/** A confirmation of a photo's place, made on the day after the session. */
const createConfirmation = (sourceId: string, minute: number, reason = ""): DecisionView => ({
  evidenceId: `checked-${sourceId}`,
  at: `2026-09-15T09:${String(minute).padStart(2, "0")}:00Z`,
  reason,
  basisKind: "metadata",
  basisId: null,
});

/** The phone reads its metadata as the start of a recording, so a time at the end stands out as a contradiction. */
const withPhoneReadingStart = (device: DeviceView): DeviceView =>
  device.id === "phone" ? { ...device, detectedStampMeaning: "start" } : device;

/** The three photos of the phone whose place was confirmed. */
const CONFIRMED_PHOTO_IDS = ["f1", "f2", "f3"];

/**
 * The session as the design `zeitachse-pruefen` shows it: V-03 with two pieces of evidence that contradict each
 * other, the photo F-014 without a time, the photos of the unsynced camera uncertain until its clock is synced, and
 * three places confirmed earlier.
 */
export const VIEW_TO_DECIDE: SessionView = {
  ...VIEW,
  devices: VIEW.devices.map(withPhoneReadingStart),
  allDevices: VIEW.allDevices.map(withPhoneReadingStart),
  sources: VIEW.sources.map((source) => {
    if (source.id === "v3")
      return {
        ...source,
        placementClock: "reference",
        basisKind: "filename",
        evidence: createFileNameAndMetadata(source),
      };
    if (source.deviceId === "camera" && source.startPlainDateTimeMs !== null) return { ...source, status: "check" };
    const confirmedIndex = CONFIRMED_PHOTO_IDS.indexOf(source.id);
    if (confirmedIndex >= 0)
      return {
        ...source,
        basisKind: "checked",
        decision: createConfirmation(
          source.id,
          10 + confirmedIndex,
          confirmedIndex === 0 ? "Am Schatten geprüft." : "",
        ),
      };
    return source;
  }),
};

/** The same session after V-03 was decided: its file name applies, the metadata still disagree. */
export const VIEW_DECIDED: SessionView = {
  ...VIEW_TO_DECIDE,
  sources: VIEW_TO_DECIDE.sources.map((source) =>
    source.id === "v3"
      ? {
          ...source,
          status: "ok",
          basisKind: "checked",
          conflict: { ...source.conflict, state: "decided" },
          decision: {
            evidenceId: "checked-v3",
            at: "2026-09-16T08:30:00Z",
            reason: "Pixel schreibt das Aufnahmeende in die Metadaten.",
            basisKind: "filename",
            basisId: "ev-v3-filename",
          },
        }
      : source,
  ),
};

/** The same session after an announced time was marked in the decided V-03: the decision needs a second look. */
export const VIEW_STALE: SessionView = {
  ...VIEW_DECIDED,
  sources: VIEW_DECIDED.sources.map((source) =>
    source.id === "v3"
      ? {
          ...source,
          status: "check",
          conflict: {
            ...source.conflict,
            state: "stale",
            count: 2,
            staleBecause: [
              {
                evidenceId: "ev-v3-spoken",
                decidedDifferenceMs: null,
                currentDifferenceMs: toMilliseconds({ minutes: 1, seconds: 35 }),
              },
            ],
          },
          evidence: [
            ...source.evidence,
            createComparedEvidence(source, {
              id: "ev-v3-spoken",
              kind: "spoken",
              startPlainDateTimeMs: source.startPlainDateTimeMs! + toMilliseconds({ minutes: 1, seconds: 35 }),
            }),
          ],
        }
      : source,
  ),
};

/** How many videos of the action camera share one contradiction. */
const GROUP_SIZE = 40;

/** Videos of an action camera set to the wrong hour: file name and metadata lie an hour apart in each. */
const GROUP_VIDEOS: SourceView[] = Array.from({ length: GROUP_SIZE }, (_, videoIndex) => {
  const startPlainDateTimeMs = getSessionPlainDateTimeMs(11, videoIndex, 5);
  const video = createSourceView({
    id: `g${videoIndex + 1}`,
    label: `V-${String(videoIndex + 10).padStart(2, "0")}`,
    kind: "video",
    fileName: `GX01${String(videoIndex + 1).padStart(4, "0")}.MP4`,
    deviceId: "phone",
    deviceLabel: "Handy Testperson A",
    startPlainDateTimeMs,
    endPlainDateTimeMs: startPlainDateTimeMs + toMilliseconds({ seconds: 40 }),
    durationMs: toMilliseconds({ seconds: 40 }),
    placementClock: "reference",
    basisKind: "filename",
    status: "check",
    conflict: {
      state: "open",
      severity: "strong",
      worstDifferenceMs: toMilliseconds({ hours: 1 }),
      count: 1,
      staleBecause: [],
    },
  });
  return {
    ...video,
    evidence: [
      createComparedEvidence(video, {
        id: `ev-${video.id}-filename`,
        kind: "filename",
        startPlainDateTimeMs,
        chosen: true,
      }),
      {
        ...createComparedEvidence(video, {
          id: `ev-${video.id}-metadata`,
          kind: "metadata",
          startPlainDateTimeMs: startPlainDateTimeMs + toMilliseconds({ hours: 1 }),
        }),
      },
    ],
  };
});

/** The session with forty videos of one device that contradict themselves alike: one row, one decision for all. */
export const VIEW_WITH_GROUP: SessionView = {
  ...VIEW_TO_DECIDE,
  sources: [...VIEW_TO_DECIDE.sources, ...GROUP_VIDEOS],
  conflictGroups: [
    {
      key: "phone:filename:metadata",
      deviceId: "phone",
      deviceLabel: "Handy Testperson A",
      usedKind: "filename",
      otherKind: "metadata",
      sourceIds: GROUP_VIDEOS.map((video) => video.id),
      differenceMs: toMilliseconds({ hours: 1 }),
      severity: "strong",
      cause: "hours",
    },
  ],
};

/** The session with nothing left to decide: no contradiction, every file has a time, every clock is synced. */
export const VIEW_NOTHING_TO_DECIDE: SessionView = {
  ...VIEW,
  sources: VIEW.sources
    .filter((source) => source.status !== "unplaced")
    .map((source) => (source.id === "v3" ? { ...source, status: "ok", conflict: VIEW.sources[0]!.conflict } : source)),
};

const showTask = (search: string, sessionView: SessionView) =>
  showApp(`${TASK}${search}`, { getSession: async () => sessionView });

/** The states of the task “Zu entscheiden”. */
export const TIMELINE_DECISION_STATES: GalleryState[] = [
  {
    id: "timeline-decisions",
    design: "zeitachse-pruefen",
    group: "rooms/timeline",
    title:
      "Task “Zu entscheiden”: the list of points with the contradiction of V-03 open in the sidebar, a reason typed",
    render: withPicturesAndPlayableRecordings(
      showAfterSteps(
        [{ type: "Pixel schreibt das Aufnahmeende in die Metadaten.", into: `${INSPECTOR_SELECTOR} textarea` }],
        showTask("?source=v3", VIEW_TO_DECIDE),
      ),
    ),
  },
  {
    id: "timeline-decisions-time-entry",
    design: "uhrzeit-eintragen",
    group: "rooms/timeline",
    title: "Task “Zu entscheiden”: “Uhrzeit eintragen” for the photo without a time, opened from its row",
    render: withPicturesAndPlayableRecordings(
      showAfterSteps(
        [
          { type: "Pixel schreibt das Aufnahmeende in die Metadaten.", into: `${INSPECTOR_SELECTOR} textarea` },
          { click: `${TASK_PANEL_SELECTOR} li[data-point-id="f14"] button[aria-haspopup="dialog"]` },
          { type: "1105", into: "dialog[open] form input[type=text]" },
        ],
        showTask("?source=v3", VIEW_TO_DECIDE),
      ),
    ),
  },
  {
    id: "timeline-decisions-list",
    group: "rooms/timeline",
    title: "Task “Zu entscheiden”: the list of points with none of them open",
    render: withPicturesAndPlayableRecordings(showTask("", VIEW_TO_DECIDE)),
  },
  {
    id: "timeline-decisions-decided-filter",
    group: "rooms/timeline",
    title: "Task “Zu entscheiden”: the filter “Entschieden” with the decision on V-03 open in the sidebar",
    render: withPicturesAndPlayableRecordings(showTask("?filter=decided&source=v3", VIEW_DECIDED)),
  },
  {
    id: "timeline-decisions-stale",
    group: "rooms/timeline",
    title: "Task “Zu entscheiden”: a decision to look at anew, the sidebar says what changed",
    render: withPicturesAndPlayableRecordings(showTask("?source=v3", VIEW_STALE)),
  },
  {
    id: "timeline-decisions-group",
    group: "rooms/timeline",
    title: "Task “Zu entscheiden”: forty videos of one device with the same contradiction as one row, open",
    render: withPicturesAndPlayableRecordings(showTask("?source=g1", VIEW_WITH_GROUP)),
  },
  {
    id: "timeline-decisions-none-of-them",
    group: "rooms/timeline",
    title: "Task “Zu entscheiden”: “Keine der beiden” chosen, the main button leads to “Uhrzeit eintragen”",
    render: withPicturesAndPlayableRecordings(
      showAfterSteps(
        [{ click: `${INSPECTOR_SELECTOR} fieldset label:last-of-type input` }],
        showTask("?source=v3", VIEW_TO_DECIDE),
      ),
    ),
  },
  {
    id: "timeline-decisions-empty",
    group: "rooms/timeline",
    title: "Task “Zu entscheiden” with nothing left to decide",
    render: withPicturesAndPlayableRecordings(showTask("", VIEW_NOTHING_TO_DECIDE)),
  },
  {
    id: "timeline-decisions-help",
    group: "rooms/timeline",
    title: "Task “Zu entscheiden”: “Wie funktioniert das?” open",
    render: withPicturesAndPlayableRecordings(
      showAfterSteps(
        [{ click: `${TASK_PANEL_SELECTOR} button[aria-haspopup="dialog"]` }],
        showTask("", VIEW_TO_DECIDE),
      ),
    ),
  },
];
