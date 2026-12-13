/**
 * What lies on the time axis and in which track: one track per device, with its recordings, photos and diary entries
 * at their share of the axis. Pure functions over the session's view; positions come computed from the main process
 * and are only turned into shares here.
 */
import type { DeviceRow, DiaryEntryRow, SessionView, SourceRow } from "../../../shared/api.ts";
import { getDeviceClockState, type DeviceClockState } from "../../platform/index.ts";
import { getShare, type AxisRange } from "./axis.ts";

/** Something on a track. `startShare` and `lengthShare` are shares of the axis (`getShare`). */
export type LaneItem =
  /** A file with a length: an audio or video recording, drawn as a bar. */
  | { kind: "recording"; id: string; row: SourceRow; startShare: number; lengthShare: number }
  /** A file at one moment: a photo or anything else without a length, drawn as a diamond. */
  | { kind: "moment"; id: string; row: SourceRow; startShare: number }
  /** A diary entry over the time it refers to; `row` is the page it starts on. */
  | { kind: "diaryEntry"; id: string; row: SourceRow; entry: DiaryEntryRow; startShare: number; lengthShare: number };

/** A track of the time axis: a device with what lies on it. */
export interface Track {
  /** `null` gathers the files that belong to no device. */
  device: DeviceRow | null;
  /** How the device's clock stands, for the head of the track; `null` for the files without a device. */
  clockState: DeviceClockState | null;
  /** All files of the device, with or without a position. */
  rows: SourceRow[];
  /** What has a position, in the order of time. */
  laneItems: LaneItem[];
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
} as const satisfies Record<DeviceRow["kind"], number>;

/** A file as an item of its track; `null` for files without a position and for diary pages (their entries stand in). */
function toLaneItem(row: SourceRow, range: AxisRange): LaneItem | null {
  if (row.startPlainDateTimeMs === null || row.kind === "diary") return null;
  const startShare = getShare(range, row.startPlainDateTimeMs);
  const hasLength = row.endPlainDateTimeMs !== null && row.endPlainDateTimeMs > row.startPlainDateTimeMs;
  if (!hasLength) return { kind: "moment", id: row.id, row, startShare };
  return {
    kind: "recording",
    id: row.id,
    row,
    startShare,
    lengthShare: getShare(range, row.endPlainDateTimeMs!) - startShare,
  };
}

/** The diary entries that start on one of these pages and have a time, as items. */
function getDiaryItems(pages: readonly SourceRow[], diary: readonly DiaryEntryRow[], range: AxisRange): LaneItem[] {
  const pageById = new Map(pages.map((page) => [page.id, page]));
  return diary.flatMap((entry): LaneItem[] => {
    const page = pageById.get(entry.regions[0]?.sourceId ?? "");
    if (!page || !entry.window) return [];
    const startShare = getShare(range, entry.window.fromPlainDateTimeMs);
    return [
      {
        kind: "diaryEntry",
        id: `entry-${entry.id}`,
        row: page,
        entry,
        startShare,
        lengthShare: getShare(range, entry.window.toPlainDateTimeMs) - startShare,
      },
    ];
  });
}

/**
 * The tracks of a session: the reference clock first, then the devices by kind, files without a device last in a
 * track of their own. A device without anything on the axis keeps its track, so its head can say what is missing.
 */
export function getTracks(view: SessionView, range: AxisRange): Track[] {
  const devices = view.allDevices.toSorted(
    (a, b) => Number(b.isReference) - Number(a.isReference) || TRACK_RANK_BY_KIND[a.kind] - TRACK_RANK_BY_KIND[b.kind],
  );
  const getTrack = (device: DeviceRow | null): Track => {
    const rows = view.rows.filter((row) => row.deviceId === (device?.id ?? null));
    const fileItems = rows.flatMap((row) => toLaneItem(row, range) ?? []);
    const laneItems = [...fileItems, ...getDiaryItems(rows, view.diary, range)];
    return {
      device,
      clockState: device && getDeviceClockState(device, view),
      rows,
      laneItems: laneItems.toSorted((a, b) => a.startShare - b.startShare),
    };
  };
  const trackWithoutDevice = getTrack(null);
  return [...devices.map(getTrack), ...(trackWithoutDevice.rows.length ? [trackWithoutDevice] : [])];
}

/** The arrow keys and where they lead from an item: along its track, or to the nearest item of the next track. */
const KEY_MOVES = {
  ArrowRight: { trackStep: 0, itemStep: 1 },
  ArrowLeft: { trackStep: 0, itemStep: -1 },
  ArrowDown: { trackStep: 1, itemStep: 0 },
  ArrowUp: { trackStep: -1, itemStep: 0 },
} as const satisfies Record<string, { trackStep: number; itemStep: number }>;

/**
 * The item a key leads to from the focused one. ← and → walk along the track, ↑ and ↓ change to the next track that
 * holds anything, to the item nearest in time; Home and End jump to the first and last item of the track.
 *
 * @returns The id of the item to focus; `null` when the key is none of these or there is nowhere to go.
 */
export function findItemIdForKey(tracks: readonly Track[], fromItemId: string, key: string): string | null {
  const trackIndex = tracks.findIndex((track) => track.laneItems.some((item) => item.id === fromItemId));
  const laneItems = tracks[trackIndex]?.laneItems;
  if (!laneItems) return null;
  const itemIndex = laneItems.findIndex((item) => item.id === fromItemId);
  if (key === "Home") return laneItems[0]!.id;
  if (key === "End") return laneItems.at(-1)!.id;
  // `Object.hasOwn`, not `in`: “toString” and the like are no moves.
  if (!Object.hasOwn(KEY_MOVES, key)) return null;
  const move = KEY_MOVES[key as keyof typeof KEY_MOVES];
  if (move.itemStep !== 0) return laneItems[itemIndex + move.itemStep]?.id ?? null;
  const fromShare = laneItems[itemIndex]!.startShare;
  for (let index = trackIndex + move.trackStep; index >= 0 && index < tracks.length; index += move.trackStep) {
    const nearest = tracks[index]!.laneItems.toSorted(
      (a, b) => Math.abs(a.startShare - fromShare) - Math.abs(b.startShare - fromShare),
    )[0];
    if (nearest) return nearest.id;
  }
  return null;
}
