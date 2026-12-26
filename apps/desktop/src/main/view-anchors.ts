/**
 * The session's anchors in its view (`view.ts`): those confirmed or set by hand (`AnchorView`) and the suggestions from
 * the audio analysis still open (`ProposalView`), each with the offset of the device clock it alone would give.
 */
import type { SyncAnchor } from "@feldspur/core";
import type { AnchorView, ProposalView } from "../shared/api.ts";
import { findDeviceClockStartPlainDateTimeMs, type SessionViewBasis } from "./view-basis.ts";

/**
 * How far the clock of the device an anchor sets is off by this anchor alone: its clock at its point minus the time of
 * the other point. The device is the one of `b`, unless that is the reference clock (as the UI reads it,
 * `findAnchoredDevice`); a suggestion has its recording with the known time at `a`.
 *
 * @returns null when the point with the known time has no place, or the other file shows no time of its clock.
 */
function findAnchorOffsetMs(basis: SessionViewBasis, anchor: Pick<SyncAnchor, "a" | "b">): number | null {
  const { sourceById, deviceById } = basis;
  const bDevice = deviceById.get(sourceById.get(anchor.b.sourceId)?.deviceId ?? "");
  const [referencePoint, deviceClockPoint] = bDevice?.isReference ? [anchor.b, anchor.a] : [anchor.a, anchor.b];
  const referenceStartPlainDateTimeMs = basis.resolvedTimeline.placements.get(
    referencePoint.sourceId,
  )?.startPlainDateTimeMs;
  const deviceClockSource = sourceById.get(deviceClockPoint.sourceId);
  const deviceClockStartPlainDateTimeMs = deviceClockSource
    ? findDeviceClockStartPlainDateTimeMs(basis, deviceClockSource)
    : null;
  if (referenceStartPlainDateTimeMs === undefined || deviceClockStartPlainDateTimeMs === null) return null;
  return (
    deviceClockStartPlainDateTimeMs +
    deviceClockPoint.atMediaMs -
    (referenceStartPlainDateTimeMs + referencePoint.atMediaMs)
  );
}

/** The suggestions from the audio analysis not accepted yet. */
export function getProposalViews(basis: SessionViewBasis): ProposalView[] {
  return basis.timelineInput.anchors
    .filter((anchor) => anchor.proposed)
    .map((anchor) => {
      const referenceSource = basis.sourceById.get(anchor.a.sourceId);
      const clipSource = basis.sourceById.get(anchor.b.sourceId);
      const device = clipSource?.deviceId ? basis.deviceById.get(clipSource.deviceId) : undefined;
      return {
        anchorId: anchor.id,
        a: { sourceId: anchor.a.sourceId, atMediaMs: anchor.a.atMediaMs },
        b: { sourceId: anchor.b.sourceId, atMediaMs: anchor.b.atMediaMs },
        fileName: clipSource?.fileName ?? "",
        referenceLabel: referenceSource?.label ?? "?",
        note: anchor.note,
        confidence: anchor.confidence,
        anchorOffsetMs: findAnchorOffsetMs(basis, anchor),
        deviceId: device?.id ?? null,
        deviceLabel: device?.label ?? "",
      };
    });
}

/** The anchors confirmed or set by hand (the open suggestions are `getProposalViews`). */
export function getAnchorViews(basis: SessionViewBasis): AnchorView[] {
  const conflictDifferenceMsByAnchorId = new Map(
    basis.resolvedTimeline.anchorConflicts.map((anchorConflict) => [
      anchorConflict.anchorId,
      anchorConflict.differenceMs,
    ]),
  );
  return basis.timelineInput.anchors
    .filter((anchor) => !anchor.proposed)
    .map((anchor) => ({
      id: anchor.id,
      kind: anchor.kind,
      note: anchor.note,
      matchingClapCount: anchor.matchingClapCount,
      conflictDifferenceMs: conflictDifferenceMsByAnchorId.get(anchor.id) ?? null,
      anchorOffsetMs: findAnchorOffsetMs(basis, anchor),
      uncertaintyMs: anchor.uncertaintyMs,
      a: { sourceId: anchor.a.sourceId, atMediaMs: anchor.a.atMediaMs },
      b: { sourceId: anchor.b.sourceId, atMediaMs: anchor.b.atMediaMs },
    }));
}
