/**
 * What the time axis shows of a change to a device's clock around the moment it happens: while an anchor is set, the
 * first point and where the device's files would move; right after a clock was synced, where its files were before.
 * Pure functions over a track.
 */
import type { PlainDateTimeMs } from "@feldspur/core/time";
import type { SourceView } from "../../../../../shared/api/index.ts";
import { type AxisRange, getAxisFraction } from "../../../../model/index.ts";
import { type AnchorPointKind, SMALLEST_SHOWN_ANCHOR_OFFSET_MS } from "../anchorPoints.ts";
import type { PendingAnchor } from "../taskPanelFlow.ts";
import type { TimelineItem, Track } from "../tracks.ts";

/**
 * The outline of an item at a place where it currently is not: where it was before (`before`), or where it would move
 * (`after`). Fractions of the axis as on `TimelineItem`; `lengthAxisFraction` is `null` for a file at one moment.
 */
export interface TrackItemGhost {
  /** The id of the item the ghost belongs to. */
  itemId: string;
  startAxisFraction: number;
  lengthAxisFraction: number | null;
}

/** What a track shows besides its items and anchors while its device's clock changes or just changed. */
export interface TrackPlacementPreview {
  /** `before`: the ghosts show where the files were; `after`: where they would move. */
  ghostPlacement: GhostPlacement;
  ghosts: TrackItemGhost[];
  /**
   * A point of the anchor that is being set, if it is in a file of this track: where on the axis, and whether it is the
   * first point (in the device's file) or the second (in the recording with the known time).
   */
  pendingAnchorPoint: { axisFraction: number; anchorPointKind: AnchorPointKind } | null;
  /**
   * How far the files would move, written after the first ghost or after the first point, whichever is further right on
   * the axis: positive is later. `null` when nothing would move or that is not known yet.
   */
  placementChange: { axisFraction: number; placementChangeDurationMs: number } | null;
}

/** The keys of where the ghosts of a track show its files; `TimelineItemGhost` draws each in its own color. */
const GHOST_PLACEMENTS = {
  /** Where the files were before their device's clock was synced: muted. */
  before: "before",
  /** Where they would move with the anchor that is being set: in the accent color. */
  after: "after",
} as const satisfies Record<string, string>;

/** Where the ghosts of a track show its files: where they were before, or where they would move. */
export type GhostPlacement = keyof typeof GHOST_PLACEMENTS;

/**
 * The preview of the anchor that is being set. For the track of its device: the first point as a mark, and, once
 * the second point or the time is given, each file where it would be and how far that is from its current place. For
 * the track of the recording the second point was shown in: that point as a mark.
 *
 * @returns `null` for every other track, and when the point's file has no place on the axis.
 */
export function getPendingAnchorPlacementPreview(
  track: Track,
  axisRange: AxisRange,
  pendingAnchor: PendingAnchor | null,
): TrackPlacementPreview | null {
  if (!pendingAnchor) return null;
  const firstPointAxisFraction = findPointAxisFraction(track, axisRange, pendingAnchor.deviceClockPoint);
  if (firstPointAxisFraction === null) {
    const secondPointAxisFraction = findPointAxisFraction(track, axisRange, pendingAnchor.referencePoint);
    if (secondPointAxisFraction === null) return null;
    const pendingAnchorPoint = { axisFraction: secondPointAxisFraction, anchorPointKind: "reference" } as const;
    return { ghostPlacement: "after", ghosts: [], pendingAnchorPoint, placementChange: null };
  }
  const { anchorOffsetMs } = pendingAnchor;
  // A file is placed at the time its device's clock showed plus the clock's correction; the anchor replaces the
  // correction.
  const getShiftDurationMs = (item: Exclude<TimelineItem, { kind: "diaryEntry" }>) =>
    -(anchorOffsetMs ?? 0) - item.source.correctionMs;
  // Files placed by a true time stay; a move too small to be written as “0:01” is none.
  const movedItems =
    anchorOffsetMs === null
      ? []
      : getFileItems(track).filter(
          (timelineItem) =>
            followsDeviceClock(timelineItem.source) &&
            Math.abs(getShiftDurationMs(timelineItem)) >= SMALLEST_SHOWN_ANCHOR_OFFSET_MS,
        );
  const ghosts = movedItems.map((timelineItem) =>
    toGhost(timelineItem, timelineItem.source.startPlainDateTimeMs! + getShiftDurationMs(timelineItem), axisRange),
  );
  const firstMovedItem = movedItems[0];
  return {
    ghostPlacement: "after",
    ghosts,
    pendingAnchorPoint: { axisFraction: firstPointAxisFraction, anchorPointKind: "deviceClock" },
    // The label is placed after the first ghost, or after the first point if that is further right: the mark of the
    // point would cover it otherwise (files that move earlier leave their ghosts left of the point).
    placementChange: firstMovedItem
      ? {
          axisFraction: Math.max(ghosts[0]!.startAxisFraction, firstPointAxisFraction),
          placementChangeDurationMs: getShiftDurationMs(firstMovedItem),
        }
      : null,
  };
}

/**
 * The preview of a clock that was synced a moment ago, for the track of its device: where each file that moved was
 * before.
 *
 * @param previousStartBySourceId Where the files that the session's last change moved were before it
 *   (`SessionView.placementsBeforeChange`).
 * @returns `null` when the device was not just synced, is no longer synced, or nothing of it moved.
 */
export function getJustSyncedPlacementPreview(
  track: Track,
  axisRange: AxisRange,
  justSyncedDeviceIds: readonly string[],
  previousStartBySourceId: ReadonlyMap<string, PlainDateTimeMs>,
): TrackPlacementPreview | null {
  const { device } = track;
  if (!device || device.offsetMs === null || !justSyncedDeviceIds.includes(device.id)) return null;
  const ghosts = getFileItems(track).flatMap((timelineItem) => {
    const previousStartPlainDateTimeMs = previousStartBySourceId.get(timelineItem.source.id);
    const hasMoved =
      previousStartPlainDateTimeMs !== undefined &&
      previousStartPlainDateTimeMs !== timelineItem.source.startPlainDateTimeMs;
    return hasMoved ? [toGhost(timelineItem, previousStartPlainDateTimeMs, axisRange)] : [];
  });
  if (ghosts.length === 0) return null;
  return { ghostPlacement: "before", ghosts, pendingAnchorPoint: null, placementChange: null };
}

/**
 * Where the files of a track were before their device's clock was synced a moment ago, by the id of their item: they
 * move from there into their place.
 *
 * @returns Fractions of the axis; empty while nothing on the track just moved.
 */
export function getPreviousStartAxisFractionByItemId(
  placementPreview: TrackPlacementPreview | null,
): ReadonlyMap<string, number> {
  if (placementPreview?.ghostPlacement !== "before") return new Map();
  return new Map(placementPreview.ghosts.map((ghost) => [ghost.itemId, ghost.startAxisFraction]));
}

/** The files of a track that are shown on the axis as bars or diamonds; diary entries follow no device clock. */
function getFileItems(track: Track) {
  return track.timelineItems.filter(
    (timelineItem): timelineItem is Exclude<TimelineItem, { kind: "diaryEntry" }> => timelineItem.kind !== "diaryEntry",
  );
}

/**
 * Whether a file's place follows its device's clock, so that an anchor for the clock moves it, as the main process
 * says (`placementClock`): not when the place rests on a time that is true already (typed, said, from an anchor with
 * another device's file), and a confirmed place only when the confirmation follows a time of the device's clock.
 */
function followsDeviceClock(source: SourceView): boolean {
  return source.placementClock === "device";
}

function toGhost(item: TimelineItem, startPlainDateTimeMs: PlainDateTimeMs, axisRange: AxisRange): TrackItemGhost {
  return {
    itemId: item.id,
    startAxisFraction: getAxisFraction(axisRange, startPlainDateTimeMs),
    lengthAxisFraction: item.kind === "moment" ? null : item.lengthAxisFraction,
  };
}

/** Where a point of the pending anchor is on the axis, if its file is on this track; else `null`. */
function findPointAxisFraction(
  track: Track,
  axisRange: AxisRange,
  point: PendingAnchor["referencePoint"],
): number | null {
  const source = track.sources.find((candidate) => candidate.id === point?.sourceId);
  if (!point || source?.startPlainDateTimeMs == null) return null;
  return getAxisFraction(axisRange, source.startPlainDateTimeMs + point.atMediaMs);
}
