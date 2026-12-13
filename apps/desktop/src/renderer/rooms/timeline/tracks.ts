/**
 * What lies on the time axis and in which track: one track per device, with its recordings, photos and diary entries
 * at their share of the axis. Pure functions over the session's view; positions come computed from the main process
 * and are only turned into shares here.
 */
import type { DeviceRow, DiaryEntryRow, SessionView, SourceRow } from "../../../shared/api.ts";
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
  /** All files of the device, with or without a position: the head counts them. */
  rows: SourceRow[];
  /** What has a position, in the order of time. */
  items: LaneItem[];
}

/** The order of the tracks by the kind of their device; the reference clock always comes first. */
const KIND_ORDER: readonly DeviceRow["kind"][] = ["video", "audio", "photo", "diary", "note", "gps", "other"];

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
    (a, b) => Number(b.isReference) - Number(a.isReference) || KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind),
  );
  const getTrack = (device: DeviceRow | null): Track => {
    const rows = view.rows.filter((row) => row.deviceId === (device?.id ?? null));
    const files = rows.flatMap((row) => toLaneItem(row, range) ?? []);
    const items = [...files, ...getDiaryItems(rows, view.diary, range)];
    return { device, rows, items: items.toSorted((a, b) => a.startShare - b.startShare) };
  };
  const loose = getTrack(null);
  return [...devices.map(getTrack), ...(loose.rows.length ? [loose] : [])];
}

/** The arrow keys and where they lead from an item: along its track, or to the nearest item of the next track. */
const KEY_MOVES = {
  ArrowRight: { track: 0, item: 1 },
  ArrowLeft: { track: 0, item: -1 },
  ArrowDown: { track: 1, item: 0 },
  ArrowUp: { track: -1, item: 0 },
} as const satisfies Record<string, { track: number; item: number }>;

/**
 * The item a key leads to from the focused one. ← and → walk along the track, ↑ and ↓ change to the next track that
 * holds anything, to the item nearest in time; Home and End jump to the first and last item of the track.
 *
 * @returns The id of the item to focus; `null` when the key is none of these or there is nowhere to go.
 */
export function findKeyTarget(tracks: readonly Track[], fromId: string, key: string): string | null {
  const trackIndex = tracks.findIndex((track) => track.items.some((item) => item.id === fromId));
  const items = tracks[trackIndex]?.items;
  if (!items) return null;
  const itemIndex = items.findIndex((item) => item.id === fromId);
  if (key === "Home") return items[0]!.id;
  if (key === "End") return items.at(-1)!.id;
  if (!(key in KEY_MOVES)) return null;
  const move = KEY_MOVES[key as keyof typeof KEY_MOVES];
  if (move.item !== 0) return items[itemIndex + move.item]?.id ?? null;
  const fromShare = items[itemIndex]!.startShare;
  for (let index = trackIndex + move.track; index >= 0 && index < tracks.length; index += move.track) {
    const nearest = tracks[index]!.items.toSorted(
      (a, b) => Math.abs(a.startShare - fromShare) - Math.abs(b.startShare - fromShare),
    )[0];
    if (nearest) return nearest.id;
  }
  return null;
}
