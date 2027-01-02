/**
 * The sessions of the gallery for the task “Zu entscheiden” of the room “Zeitachse”: decision points as the design
 * `zeitachse-pruefen` shows them, the same after V-03 was decided, a decision to look at again, a group of similar
 * contradictions, and nothing left to decide. Shared by the states in `timeline-decisions.tsx` and the tests of the
 * task. All made up.
 */
import type { EvidenceKind } from "@feldspur/core";
import { toMilliseconds } from "@feldspur/core/time";
import type { DecisionView, DeviceView, EvidenceView, SessionView, SourceView } from "../../../shared/api/index.ts";
import { createSourceView, getSessionPlainDateTimeMs, SESSION_VIEW } from "../fixtures/index.ts";

/** How much later the metadata time of V-03 is than the one in its file name: the video's length, 7:28. */
const CONFLICT_DIFFERENCE_MS = toMilliseconds({ minutes: 7, seconds: 28 });

/** The three photos of the phone whose place was confirmed. */
const CONFIRMED_PHOTO_IDS = ["f1", "f2", "f3"];

/**
 * The session as the design `zeitachse-pruefen` shows it: V-03 with two pieces of evidence that contradict each
 * other, the photo F-014 without a time, the photos of the unsynced camera uncertain until its clock is synced, and
 * three places confirmed earlier.
 */
export const VIEW_TO_DECIDE: SessionView = {
  ...SESSION_VIEW,
  devices: SESSION_VIEW.devices.map(withPhoneReadingStart),
  allDevices: SESSION_VIEW.allDevices.map(withPhoneReadingStart),
  sources: SESSION_VIEW.sources.map((source) => {
    if (source.id === "v3")
      return {
        ...source,
        placementClock: "reference",
        placementBasisKind: "filename",
        evidence: createFileNameAndMetadata(source),
      };
    if (source.deviceId === "camera" && source.startPlainDateTimeMs !== null)
      return { ...source, placementStatus: "check" };
    const confirmedIndex = CONFIRMED_PHOTO_IDS.indexOf(source.id);
    if (confirmedIndex >= 0)
      return {
        ...source,
        placementBasisKind: "checked",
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
          placementStatus: "ok",
          placementBasisKind: "checked",
          conflict: { ...source.conflict, state: "decided" },
          decision: {
            evidenceId: "checked-v3",
            at: "2026-09-16T08:30:00Z",
            reason: "Pixel schreibt das Aufnahmeende in die Metadaten.",
            placementBasisKind: "filename",
            placementBasisId: "ev-v3-filename",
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
          placementStatus: "check",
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
              evidenceKind: "spoken",
              startPlainDateTimeMs: source.startPlainDateTimeMs! + toMilliseconds({ minutes: 1, seconds: 35 }),
            }),
          ],
        }
      : source,
  ),
};

/** How many videos of the action camera share one contradiction. */
const GROUP_SIZE = 40;

/** Videos of an action camera set to the wrong hour: file name and metadata are an hour apart in each. */
const GROUP_VIDEOS: SourceView[] = Array.from({ length: GROUP_SIZE }, (_, videoIndex) => {
  const startPlainDateTimeMs = getSessionPlainDateTimeMs(11, videoIndex, 5);
  const video = createSourceView({
    id: `g${videoIndex + 1}`,
    label: `V-${String(videoIndex + 10).padStart(2, "0")}`,
    sourceKind: "video",
    fileName: `GX01${String(videoIndex + 1).padStart(4, "0")}.MP4`,
    deviceId: "phone",
    deviceLabel: "Handy Testperson A",
    startPlainDateTimeMs,
    endPlainDateTimeMs: startPlainDateTimeMs + toMilliseconds({ seconds: 40 }),
    durationMs: toMilliseconds({ seconds: 40 }),
    placementClock: "reference",
    placementBasisKind: "filename",
    placementStatus: "check",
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
        evidenceKind: "filename",
        startPlainDateTimeMs,
        chosen: true,
      }),
      {
        ...createComparedEvidence(video, {
          id: `ev-${video.id}-metadata`,
          evidenceKind: "metadata",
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
      placementBasisKind: "filename",
      otherEvidenceKind: "metadata",
      sourceIds: GROUP_VIDEOS.map((video) => video.id),
      differenceMs: toMilliseconds({ hours: 1 }),
      severity: "strong",
      cause: "hours",
    },
  ],
};

/** The session with nothing left to decide: no contradiction, every file has a time, every clock is synced. */
export const VIEW_NOTHING_TO_DECIDE: SessionView = {
  ...SESSION_VIEW,
  sources: SESSION_VIEW.sources
    .filter((source) => source.placementStatus !== "unplaced")
    .map((source) =>
      source.id === "v3" ? { ...source, placementStatus: "ok", conflict: SESSION_VIEW.sources[0]!.conflict } : source,
    ),
};

/** The two pieces of evidence of a phone video: its file name (used) and its metadata, later by the video's length. */
function createFileNameAndMetadata(source: SourceView): EvidenceView[] {
  return [
    createComparedEvidence(source, {
      id: `ev-${source.id}-filename`,
      evidenceKind: "filename",
      startPlainDateTimeMs: source.startPlainDateTimeMs!,
      chosen: true,
    }),
    createComparedEvidence(source, {
      id: `ev-${source.id}-metadata`,
      evidenceKind: "metadata",
      startPlainDateTimeMs: source.startPlainDateTimeMs! + (source.durationMs ?? CONFLICT_DIFFERENCE_MS),
    }),
  ];
}

/**
 * A piece of evidence that names `startPlainDateTimeMs` as the file's start, compared with where the file is placed.
 */
function createComparedEvidence(
  source: SourceView,
  given: { id: string; evidenceKind: EvidenceKind; startPlainDateTimeMs: number; chosen?: boolean },
): EvidenceView {
  const chosen = given.chosen ?? false;
  const differenceMs = given.startPlainDateTimeMs - source.startPlainDateTimeMs!;
  return {
    id: given.id,
    evidenceKind: given.evidenceKind,
    raw: "",
    chosen,
    enabled: true,
    own: false,
    derived: false,
    uncertaintyMs: toMilliseconds({ seconds: 1 }),
    observedPlainDateTimeMs: given.startPlainDateTimeMs,
    deviceClockOffsetMs: 0,
    compare: {
      evidenceId: given.id,
      evidenceKind: given.evidenceKind,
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

/** A confirmation of a photo's place, made on the day after the session. */
function createConfirmation(sourceId: string, minute: number, reason = ""): DecisionView {
  return {
    evidenceId: `checked-${sourceId}`,
    at: `2026-09-15T09:${String(minute).padStart(2, "0")}:00Z`,
    reason,
    placementBasisKind: "metadata",
    placementBasisId: null,
  };
}

/** The phone reads its metadata as the start of a recording, so a time at the end stands out as a contradiction. */
function withPhoneReadingStart(device: DeviceView): DeviceView {
  return device.id === "phone" ? { ...device, detectedStampMeaning: "start" } : device;
}
