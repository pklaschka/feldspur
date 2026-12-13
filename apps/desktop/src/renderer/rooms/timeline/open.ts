/**
 * Where a double click on an item of the time axis leads: to the place where one goes on working with it (#276).
 * A recording opens in “Transkription” at the point under the playhead (the first click has put it there), a diary
 * entry opens there as well, and a photo is shown in “Material”.
 */
import type { LaneItem } from "./tracks.ts";

/** A room and the spot in it, as the address carries them. */
export interface OpenTarget {
  room: "transcription" | "material";
  search: { source?: string; at?: number; entry?: string };
}

/**
 * Where an item opens.
 *
 * @param positionPlainDateTimeMs Where the playhead stands; a recording opens at this point if the playhead lies on it.
 */
export function getOpenTarget(item: LaneItem, positionPlainDateTimeMs: number | null): OpenTarget {
  if (item.kind === "diaryEntry") return { room: "transcription", search: { entry: item.entry.id } };
  if (item.kind === "moment") return { room: "material", search: { source: item.id } };
  const startPlainDateTimeMs = item.row.startPlainDateTimeMs ?? 0;
  const endPlainDateTimeMs = item.row.endPlainDateTimeMs ?? startPlainDateTimeMs;
  const isUnderPlayhead =
    positionPlainDateTimeMs !== null &&
    positionPlainDateTimeMs >= startPlainDateTimeMs &&
    positionPlainDateTimeMs < endPlainDateTimeMs;
  const atMediaMs = isUnderPlayhead ? Math.round(positionPlainDateTimeMs - startPlainDateTimeMs) : 0;
  return { room: "transcription", search: { source: item.id, at: atMediaMs } };
}
