/**
 * Session views of the gallery for the room “Zeitachse” as the clocks get synced: after the phone's suggestion was
 * accepted, after an anchor set by hand synced the photos, and with every clock synced. Shared by the states in
 * `timeline.tsx` and `timeline-anchors.tsx`.
 */
import type { DeviceView, SessionView } from "../../../shared/api/index.ts";
import { SESSION_VIEW } from "../fixtures/index.ts";

/** The session after the phone's suggestion was accepted: its clock is synced by a second anchor. */
export const VIEW_WITH_ACCEPTED_PROPOSAL: SessionView = {
  ...SESSION_VIEW,
  devices: SESSION_VIEW.devices.map(withSyncedPhone),
  allDevices: SESSION_VIEW.allDevices.map(withSyncedPhone),
  anchors: [
    ...SESSION_VIEW.anchors,
    ...SESSION_VIEW.proposals.map((proposal) => ({
      id: proposal.anchorId,
      kind: "audio-correlation" as const,
      note: "",
      matchingSharpSoundCount: null,
      conflictDifferenceMs: null,
      anchorOffsetMs: proposal.anchorOffsetMs,
      // What the audio analysis gives an anchor it finds.
      uncertaintyMs: 50,
      a: proposal.a,
      b: proposal.b,
    })),
  ],
  // Its clock is twelve seconds fast, so its files are twelve seconds earlier than before.
  sources: SESSION_VIEW.sources.map((source) =>
    source.deviceId === "phone" && source.startPlainDateTimeMs !== null && source.endPlainDateTimeMs !== null
      ? {
          ...source,
          startPlainDateTimeMs: source.startPlainDateTimeMs - 12_000,
          endPlainDateTimeMs: source.endPlainDateTimeMs - 12_000,
        }
      : source,
  ),
  // The main process says where they were before (`placementsBeforeChange`); the axis draws them there as outlines.
  placementsBeforeChange: SESSION_VIEW.sources.flatMap((source) =>
    source.deviceId === "phone" && source.startPlainDateTimeMs !== null
      ? [{ sourceId: source.id, startPlainDateTimeMs: source.startPlainDateTimeMs }]
      : [],
  ),
  proposals: [],
};

/** How far the photos' clock runs behind: what the anchor between V-01 and F-009 says, as in the design. */
const CAMERA_ANCHOR_OFFSET_MS = -63_000;
/** Where in V-01 the moment of F-009 is: 10:20:47, 12:37 after the video's start at 10:08:10. */
const CAMERA_ANCHOR_REFERENCE_MEDIA_MS = 757_000;

/**
 * The session once every clock is synced: the phone by its accepted suggestion, the photos by an anchor set by hand.
 * Loaded again, so it names no files that just moved.
 */
export const VIEW_WITH_EVERY_CLOCK_SYNCED: SessionView = getViewWithCameraAnchored(
  {
    ...VIEW_WITH_ACCEPTED_PROPOSAL,
    // With its suggestion accepted, the phone's video is where its clock says and no longer needs checking.
    sources: VIEW_WITH_ACCEPTED_PROPOSAL.sources.map((source) =>
      source.deviceId === "phone"
        ? { ...source, placementStatus: "ok", conflict: SESSION_VIEW.sources[0]!.conflict }
        : source,
    ),
    placementsBeforeChange: [],
  },
  false,
);

/** The moment the gallery's decisions were taken: the evening after the session. */
const DECIDED_AT = "2026-09-14T18:30:00Z";

/** Sources whose place the researcher decided once nothing was left to decide: the contradiction and four photos. */
const DECIDED_SOURCE_IDS = new Set(["v3", "f14", "f1", "f2", "f3"]);

/**
 * The session after an anchor set by hand tied the photo F-009 to the same moment in V-01: the photos' clock is synced,
 * and the photos are 1:03 later than before.
 *
 * @param sessionView The session before the anchor was set.
 * @param isAnswerToChange Whether this is the view that answers setting the anchor: it then names where the photos were
 * before, which the axis draws as outlines (`placementsBeforeChange`); a view read later names nothing.
 */
export function getViewWithCameraAnchored(sessionView: SessionView, isAnswerToChange: boolean): SessionView {
  const cameraSources = sessionView.sources.filter(
    (source) => source.deviceId === "camera" && source.startPlainDateTimeMs !== null,
  );
  return {
    ...sessionView,
    devices: sessionView.devices.map(withCameraAnchored),
    allDevices: sessionView.allDevices.map(withCameraAnchored),
    anchors: [
      ...sessionView.anchors,
      {
        id: "anchor-camera",
        kind: "manual",
        note: "Kiste auf dem Tisch",
        matchingSharpSoundCount: null,
        conflictDifferenceMs: null,
        anchorOffsetMs: CAMERA_ANCHOR_OFFSET_MS,
        // Set to the second (“auf 1 s”), the first choice in “Anker setzen”.
        uncertaintyMs: 1_000,
        a: { sourceId: "v1", atMediaMs: CAMERA_ANCHOR_REFERENCE_MEDIA_MS },
        b: { sourceId: "f9", atMediaMs: 0 },
      },
    ],
    sources: sessionView.sources.map((source) =>
      cameraSources.includes(source)
        ? {
            ...source,
            startPlainDateTimeMs: source.startPlainDateTimeMs! - CAMERA_ANCHOR_OFFSET_MS,
            endPlainDateTimeMs: source.endPlainDateTimeMs! - CAMERA_ANCHOR_OFFSET_MS,
            correctionMs: -CAMERA_ANCHOR_OFFSET_MS,
            placementBasisKind: "anchor",
            placementStatus: "ok",
          }
        : source,
    ),
    placementsBeforeChange: isAnswerToChange
      ? cameraSources.map((source) => ({ sourceId: source.id, startPlainDateTimeMs: source.startPlainDateTimeMs! }))
      : [],
  };
}

/**
 * The same session with nothing left to decide: the contradiction of V-03 decided, the photo without a time led as
 * context, and five decisions in all (“5 Punkte entschieden”). Clocks, diary and originals stay as they are.
 */
export function getViewWithNothingToDecide(sessionView: SessionView): SessionView {
  return {
    ...sessionView,
    sources: sessionView.sources.map((source) => ({
      ...source,
      ...(source.conflict.state === "open" && {
        conflict: SESSION_VIEW.sources[0]!.conflict,
        placementStatus: "ok" as const,
      }),
      ...(source.placementStatus === "unplaced" && { placementStatus: "context" as const, role: "context" as const }),
      ...(DECIDED_SOURCE_IDS.has(source.id) && {
        decision: {
          evidenceId: `checked-${source.id}`,
          at: DECIDED_AT,
          reason: "",
          placementBasisKind: "checked",
          placementBasisId: null,
        },
      }),
    })),
  };
}

/** The same session with every scan page of its diary done. */
export function getViewWithEveryScanPageDone(sessionView: SessionView): SessionView {
  return {
    ...sessionView,
    scanPages: sessionView.scanPages.map((scanPage) => ({
      ...scanPage,
      state: "done",
      hasNoDiaryEntry: scanPage.diaryEntryIds.length === 0,
    })),
  };
}

/** The phone with its clock twelve seconds ahead, as its suggestion says; every other device as it is. */
function withSyncedPhone(device: DeviceView): DeviceView {
  return device.id === "phone" ? { ...device, offsetMs: 12_000, offsetBasis: "anchor" } : device;
}

/** The photos with their clock set by the anchor: 1:03 behind. */
function withCameraAnchored(device: DeviceView): DeviceView {
  return device.id === "camera" ? { ...device, offsetMs: CAMERA_ANCHOR_OFFSET_MS, offsetBasis: "anchor" } : device;
}
