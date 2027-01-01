/**
 * What is on the time axis and in which track: one track per device, with its recordings, photos and diary entries at
 * their fraction of the axis. Pure functions over the session's view; positions come computed from the main process and
 * are only turned into fractions here.
 */
import { type PlainDateTimeMs, toMilliseconds } from "@feldspur/core/time";
import type {
  AnchorView,
  DeviceClockState,
  DeviceView,
  DiaryEntryView,
  SessionView,
  SourceView,
} from "../../../../shared/api/index.ts";
import { type AxisRange, getAxisFraction, getDeviceClockState, getMinimapMarks } from "../../../model/index.ts";
import type { AnchorEndName } from "./anchors.ts";

/** Something on a track. `startAxisFraction` and `lengthAxisFraction` are fractions of the axis (`getAxisFraction`). */
export type TimelineItem =
  /** A file with a length: an audio or video recording, drawn as a bar. */
  | { kind: "recording"; id: string; source: SourceView; startAxisFraction: number; lengthAxisFraction: number }
  /** A file at one moment: a photo or anything else without a length, drawn as a diamond. */
  | { kind: "moment"; id: string; source: SourceView; startAxisFraction: number }
  /**
   * A diary entry over the time it refers to; `source` is the scan it starts on, `null` for an entry without a scan
   * (= „Eintrag ohne Scan“).
   */
  | {
      kind: "diaryEntry";
      id: string;
      source: SourceView | null;
      diaryEntry: DiaryEntryView;
      startAxisFraction: number;
      lengthAxisFraction: number;
      /**
       * Where the room for the entry's label starts: the entry's start, or the noted-at line of the entry noted before
       * it if that is within this entry. Entries overlap wherever one looks back over the time another was noted.
       */
      labelStartAxisFraction: number;
    };

/**
 * One point of a set anchor as it is placed on a track: the moment the anchor ties, in the track of the device whose
 * file the point is in. Both points of an anchor are at the same place of the axis once the clocks are set by it.
 */
export interface AnchorPointPlacement {
  /** Unique among all points on the axis. */
  id: string;
  anchor: AnchorView;
  /** Short labels of the anchor's two files (“A-01”, “V-02”), in the anchor's order; “?” for a file that is gone. */
  fileLabels: readonly [string, string];
  /** The moment as this point's file places it on the axis: its start plus where the point is in it. */
  momentPlainDateTimeMs: PlainDateTimeMs;
  /** Where on the axis the point is (`getAxisFraction`). */
  axisFraction: number;
  /** The track this point is on, counted from the top of the axis. */
  trackIndex: number;
  /**
   * The track the anchor's other point is on, which is where the line from this point to the other one ends; `null`
   * when the other point is not on any track.
   */
  otherPointTrackIndex: number | null;
  /**
   * Where on the axis the anchor's other point is (`getAxisFraction`); `null` with `otherPointTrackIndex`. It differs
   * from `axisFraction` when the anchor disagrees with the clocks, as in an overdetermined clock.
   */
  otherPointAxisFraction: number | null;
}

/** A track of the time axis: a device with the items on its track. */
export interface Track {
  /** `null` gathers the files that belong to no device. */
  device: DeviceView | null;
  /** The state of the device's clock, for the head of the track; `null` for the files without a device. */
  deviceClockState: DeviceClockState | null;
  /** All files of the device, with or without a position. */
  sources: SourceView[];
  /** What has a position, in the order of time. */
  timelineItems: TimelineItem[];
  /** The points of the session's set anchors that point into files of this track. */
  anchorPointPlacements: AnchorPointPlacement[];
}

/** A recording as the row draws it: a thin line in the color of its kind. */
type ComparedRecording = Extract<TimelineItem, { kind: "recording" }>;

/** A diary entry as an item on a track. */
type DiaryEntryItem = Extract<TimelineItem, { kind: "diaryEntry" }>;

/** Where an item is on the axis: its track, and its place among the items of that track. */
interface ItemPlace {
  tracks: readonly Track[];
  trackIndex: number;
  timelineItems: readonly TimelineItem[];
  itemIndex: number;
}

/** Where a device's track stands by the kind of the device, from the top; the reference clock always comes first. */
const TRACK_RANK_BY_KIND = {
  video: 0,
  audio: 1,
  photo: 2,
  diary: 3,
  note: 4,
  gps: 5,
  other: 6,
} as const satisfies Record<DeviceView["sourceKind"], number>;

/** Below this, two points of an anchor are the same moment as the axis writes it (hh:mm:ss, rounded). */
const SAME_MOMENT_TOLERANCE_MS = toMilliseconds({ milliseconds: 500 });

/** The ways along a track, each with the step it takes among the track's items. */
const ITEM_STEPS = {
  /** The next item along the track (ArrowRight). */
  next: 1,
  /** The previous item along the track (ArrowLeft). */
  previous: -1,
} as const satisfies Record<string, number>;

/** The ways across the tracks, each with the step it takes among the tracks. */
const TRACK_STEPS = {
  /** The tracks below (ArrowDown). */
  below: 1,
  /** The tracks above (ArrowUp). */
  above: -1,
} as const satisfies Record<string, number>;

/**
 * The keys that lead from one item on the axis to another, as `KeyboardEvent.key` names them, each with the item it
 * leads to (its id, or `null` when there is nowhere to go).
 */
const ITEM_MOVES = {
  /** The next item along the track. */
  ArrowRight: (itemPlace) => findItemAlongTrack(itemPlace, "next"),
  /** The previous item along the track. */
  ArrowLeft: (itemPlace) => findItemAlongTrack(itemPlace, "previous"),
  /** The item nearest in time on the next track below that holds anything. */
  ArrowDown: (itemPlace) => findItemOnNextTrack(itemPlace, "below"),
  /** The item nearest in time on the next track above that holds anything. */
  ArrowUp: (itemPlace) => findItemOnNextTrack(itemPlace, "above"),
  /** The first item of the track. */
  Home: ({ timelineItems }) => timelineItems[0]!.id,
  /** The last item of the track. */
  End: ({ timelineItems }) => timelineItems.at(-1)!.id,
} as const satisfies Record<string, (itemPlace: ItemPlace) => string | null>;

/** A key that leads from one item on the axis to another (`findItemIdForKey`). */
export type ItemMoveKey = keyof typeof ITEM_MOVES;

/**
 * The tracks of a session: the reference clock first, then the devices by kind, files without a device last in a
 * track of their own. A device without anything on the axis keeps its track, so its head can say what is missing.
 */
export function getTracks(sessionView: SessionView, axisRange: AxisRange): Track[] {
  const devices = sessionView.allDevices.toSorted(
    (a, b) =>
      Number(b.isReference) - Number(a.isReference) ||
      TRACK_RANK_BY_KIND[a.sourceKind] - TRACK_RANK_BY_KIND[b.sourceKind],
  );
  // Entries without a scan belong to no file: they are placed in the track of the (first) diary, or, in a session
  // without a diary device, in the track of the files without a device, which is then shown even without files.
  const diaryDeviceId = devices.find((device) => device.sourceKind === "diary")?.id ?? null;
  const getTrack = (device: DeviceView | null): Track => {
    const sources = sessionView.sources.filter((source) => source.deviceId === (device?.id ?? null));
    const fileItems = sources.flatMap((source) => toTimelineItem(source, axisRange) ?? []);
    const diaryEntryItems = getDiaryEntryItems(
      sources,
      sessionView.diaryEntries,
      axisRange,
      (device?.id ?? null) === diaryDeviceId,
    );
    const timelineItems = [...fileItems, ...diaryEntryItems];
    return {
      device,
      deviceClockState: device && getDeviceClockState(device, sessionView),
      sources,
      timelineItems: timelineItems.toSorted((a, b) => a.startAxisFraction - b.startAxisFraction),
      anchorPointPlacements: [],
    };
  };
  const trackWithoutDevice = getTrack(null);
  const hasTrackWithoutDevice = trackWithoutDevice.sources.length > 0 || trackWithoutDevice.timelineItems.length > 0;
  const tracks = [...devices.map(getTrack), ...(hasTrackWithoutDevice ? [trackWithoutDevice] : [])];
  return getTracksWithAnchorPointPlacements(tracks, sessionView, axisRange);
}

/** The marks of everything on the tracks but the diary entries, track by track from the top. */
export function getMinimapMarksOfTracks(tracks: readonly Track[]) {
  return getMinimapMarks(
    tracks.flatMap((track) =>
      track.timelineItems.flatMap((timelineItem) => (timelineItem.kind === "diaryEntry" ? [] : [timelineItem.source])),
    ),
  );
}

/** The recordings of all tracks, sound first: sound is above video in the row, as in the design. */
export function getComparedRecordings(tracks: readonly Track[]): ComparedRecording[] {
  const recordings = tracks.flatMap((track) =>
    track.timelineItems.filter((timelineItem): timelineItem is ComparedRecording => timelineItem.kind === "recording"),
  );
  return recordings.toSorted(
    (a, b) => Number(a.source.sourceKind === "video") - Number(b.source.sourceKind === "video"),
  );
}

/** Which of these items are on the track, by their ids; `null` for one that is on another track or does not exist. */
export function getItemIdsOnTrack(
  track: Track,
  itemIds: { selectedItemId: string | null; tabStopItemId: string | null },
) {
  const isOnTrack = (itemId: string | null) => track.timelineItems.some((timelineItem) => timelineItem.id === itemId);
  return {
    selectedItemId: isOnTrack(itemIds.selectedItemId) ? itemIds.selectedItemId : null,
    tabStopItemId: isOnTrack(itemIds.tabStopItemId) ? itemIds.tabStopItemId : null,
  };
}

/** The id of an anchor if one of its points is on the track, else `null`. */
export function getAnchorIdOnTrack(track: Track, anchorId: string | null): string | null {
  const isOnTrack = track.anchorPointPlacements.some(({ anchor }) => anchor.id === anchorId);
  return isOnTrack ? anchorId : null;
}

/**
 * Whether a track carries the diary, the only kind the axis keeps while the task “Tagebuch” is open: that of a diary,
 * or the track without a device once entries without a scan are in it (a session without any diary scan, `getTracks`),
 * else the axis would show none of the entries.
 */
export function isDiaryTrack(track: Track) {
  return (
    track.device?.sourceKind === "diary" ||
    (track.device === null && track.timelineItems.some((timelineItem) => timelineItem.kind === "diaryEntry"))
  );
}

/** The id of the selected item as the address names it: a file by `source`, a diary entry by `diaryEntry`. */
export function getSelectedItemId(search: { source?: string; diaryEntry?: string }): string | null {
  if (search.diaryEntry) return `diary-entry-${search.diaryEntry}`;
  return search.source ?? null;
}

/**
 * How much of a diary entry's length its label may take, counted from its noted-at line: all of it (1), or what comes
 * after the noted-at line of the entry noted before it. So the labels of overlapping entries do not run into each
 * other.
 */
export function getLabelRoomItemFraction(item: Extract<TimelineItem, { kind: "diaryEntry" }>): number {
  if (item.lengthAxisFraction <= 0) return 1;
  const endAxisFraction = item.startAxisFraction + item.lengthAxisFraction;
  return (endAxisFraction - item.labelStartAxisFraction) / item.lengthAxisFraction;
}

/** Whether a key, as `KeyboardEvent.key` names it, leads from one item to another. */
export function isItemMoveKey(key: string): key is ItemMoveKey {
  // `Object.hasOwn`, not `in`: “toString” and the like are no moves.
  return Object.hasOwn(ITEM_MOVES, key);
}

/**
 * The item a key leads to from the focused one. ← and → walk along the track, ↑ and ↓ change to the next track that
 * holds anything, to the item nearest in time; Home and End jump to the first and last item of the track.
 *
 * @returns The id of the item to focus; `null` when there is nowhere to go.
 */
export function findItemIdForKey(tracks: readonly Track[], fromItemId: string, key: ItemMoveKey): string | null {
  const trackIndex = tracks.findIndex((track) =>
    track.timelineItems.some((timelineItem) => timelineItem.id === fromItemId),
  );
  const timelineItems = tracks[trackIndex]?.timelineItems;
  if (!timelineItems) return null;
  const itemIndex = timelineItems.findIndex((timelineItem) => timelineItem.id === fromItemId);
  return ITEM_MOVES[key]({ tracks, trackIndex, timelineItems, itemIndex });
}

/**
 * A file as an item of its track; `null` for files without a position, for diary scans (their entries are shown
 * instead) and for the further images of a stack of photos, which are exactly where the one on top is.
 */
function toTimelineItem(source: SourceView, axisRange: AxisRange): TimelineItem | null {
  if (source.startPlainDateTimeMs === null || source.sourceKind === "diary" || source.mainImageId !== null) return null;
  const startAxisFraction = getAxisFraction(axisRange, source.startPlainDateTimeMs);
  const hasLength = source.endPlainDateTimeMs !== null && source.endPlainDateTimeMs > source.startPlainDateTimeMs;
  if (!hasLength) return { kind: "moment", id: source.id, source, startAxisFraction };
  return {
    kind: "recording",
    id: source.id,
    source,
    startAxisFraction,
    lengthAxisFraction: getAxisFraction(axisRange, source.endPlainDateTimeMs!) - startAxisFraction,
  };
}

/**
 * The diary entries that start on one of these scans and have a time, as items; with `hasDiaryEntriesWithoutScan` also
 * the entries without a scan that have a time.
 */
function getDiaryEntryItems(
  scans: readonly SourceView[],
  diaryEntries: readonly DiaryEntryView[],
  axisRange: AxisRange,
  hasDiaryEntriesWithoutScan: boolean,
): TimelineItem[] {
  const scanById = new Map(scans.map((scan) => [scan.id, scan]));
  const diaryEntryItems = diaryEntries.flatMap((diaryEntry): DiaryEntryItem[] => {
    const firstFrame = diaryEntry.frames[0];
    const scan = firstFrame ? scanById.get(firstFrame.sourceId) : undefined;
    const isOnThisTrack = firstFrame ? !!scan : hasDiaryEntriesWithoutScan;
    if (!isOnThisTrack || !diaryEntry.lookbackRange) return [];
    const startAxisFraction = getAxisFraction(axisRange, diaryEntry.lookbackRange.startPlainDateTimeMs);
    return [
      {
        kind: "diaryEntry",
        id: `diary-entry-${diaryEntry.id}`,
        source: scan ?? null,
        diaryEntry,
        startAxisFraction,
        lengthAxisFraction: getAxisFraction(axisRange, diaryEntry.lookbackRange.endPlainDateTimeMs) - startAxisFraction,
        labelStartAxisFraction: startAxisFraction,
      },
    ];
  });
  // A diary has a few dozen entries a day; comparing each with all others stays far below a millisecond.
  return diaryEntryItems.map((diaryEntryItem) => ({
    ...diaryEntryItem,
    labelStartAxisFraction: Math.max(
      diaryEntryItem.startAxisFraction,
      ...diaryEntryItems
        .map(getEndAxisFraction)
        .filter((endAxisFraction) => endAxisFraction < getEndAxisFraction(diaryEntryItem)),
    ),
  }));
}

/** Where a diary entry's noted-at line is: the end of the time it looks back on. */
function getEndAxisFraction(diaryEntryItem: DiaryEntryItem) {
  return diaryEntryItem.startAxisFraction + diaryEntryItem.lengthAxisFraction;
}

/**
 * The tracks with the points of the set anchors on them. A point whose file has no position, or is on no track, gets no
 * mark; the other point then stands alone. Two points on the same track get no line between them, and at the same
 * moment only one mark (`isOnePlace`).
 */
function getTracksWithAnchorPointPlacements(
  tracks: readonly Track[],
  sessionView: Pick<SessionView, "sources" | "anchors">,
  axisRange: AxisRange,
): Track[] {
  const findFileLabel = (sourceId: string) =>
    sessionView.sources.find((source) => source.id === sourceId)?.label ?? "?";
  const findAnchorPointOnTracks = (anchor: AnchorView, endName: AnchorEndName) => {
    const point = anchor[endName];
    for (const [trackIndex, track] of tracks.entries()) {
      const source = track.sources.find((candidate) => candidate.id === point.sourceId);
      if (source?.startPlainDateTimeMs == null) continue;
      const momentPlainDateTimeMs = source.startPlainDateTimeMs + point.atMediaMs;
      const axisFraction = getAxisFraction(axisRange, momentPlainDateTimeMs);
      return { id: `${anchor.id}-${endName}`, momentPlainDateTimeMs, axisFraction, trackIndex };
    }
    return null;
  };
  const anchorPointPlacementsByTrack: AnchorPointPlacement[][] = tracks.map(() => []);
  for (const anchor of sessionView.anchors) {
    const fileLabels = [findFileLabel(anchor.a.sourceId), findFileLabel(anchor.b.sourceId)] as const;
    const foundPoints = [findAnchorPointOnTracks(anchor, "a"), findAnchorPointOnTracks(anchor, "b")].flatMap(
      (point) => point ?? [],
    );
    const points = isOnePlace(foundPoints) ? foundPoints.slice(0, 1) : foundPoints;
    for (const point of points) {
      const otherPoint = points.find((candidate) => candidate !== point);
      anchorPointPlacementsByTrack[point.trackIndex]!.push({
        ...point,
        anchor,
        fileLabels,
        otherPointTrackIndex: otherPoint?.trackIndex ?? null,
        otherPointAxisFraction: otherPoint?.axisFraction ?? null,
      });
    }
  }
  return tracks.map((track, trackIndex) => ({
    ...track,
    anchorPointPlacements: anchorPointPlacementsByTrack[trackIndex]!,
  }));
}

/**
 * Whether both points of an anchor are on the same track at the same moment, as when it ties two files of one device
 * and agrees with its clock: two marks would be on top of each other, so the track shows one. Apart, each keeps its
 * mark, as where the anchor disagrees with the clock.
 */
function isOnePlace(points: readonly { trackIndex: number; momentPlainDateTimeMs: PlainDateTimeMs }[]): boolean {
  const [firstPoint, secondPoint] = points;
  return (
    !!firstPoint &&
    !!secondPoint &&
    firstPoint.trackIndex === secondPoint.trackIndex &&
    Math.abs(firstPoint.momentPlainDateTimeMs - secondPoint.momentPlainDateTimeMs) < SAME_MOMENT_TOLERANCE_MS
  );
}

/** The next or previous item along the same track; `null` past either end. */
function findItemAlongTrack({ timelineItems, itemIndex }: ItemPlace, itemDirection: keyof typeof ITEM_STEPS) {
  return timelineItems[itemIndex + ITEM_STEPS[itemDirection]]?.id ?? null;
}

/**
 * The item nearest in time on the next track below or above that holds anything; `null` when no track there does.
 */
function findItemOnNextTrack(
  { tracks, trackIndex, timelineItems, itemIndex }: ItemPlace,
  trackDirection: keyof typeof TRACK_STEPS,
) {
  const trackStep = TRACK_STEPS[trackDirection];
  const fromAxisFraction = timelineItems[itemIndex]!.startAxisFraction;
  for (
    let otherTrackIndex = trackIndex + trackStep;
    otherTrackIndex >= 0 && otherTrackIndex < tracks.length;
    otherTrackIndex += trackStep
  ) {
    const nearest = tracks[otherTrackIndex]!.timelineItems.toSorted(
      (a, b) => Math.abs(a.startAxisFraction - fromAxisFraction) - Math.abs(b.startAxisFraction - fromAxisFraction),
    )[0];
    if (nearest) return nearest.id;
  }
  return null;
}
