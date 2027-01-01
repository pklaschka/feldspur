/** Which kind of file stands for several of them, such as the icon of a device with recordings and photos. */
import type { SourceKind } from "@feldspur/core";

/** The kinds of sources in the order in which one of them stands for a whole device. */
const SOURCE_KIND_RANK = ["video", "audio", "photo", "diary", "gps", "note", "other"] as const;

/**
 * The kind that stands for a device, for its icon and color: the first of video, audio, photo, diary … that one of
 * its sources has.
 *
 * @param kinds The kinds of the device's sources; `other` for a device without sources.
 */
export function findDominantSourceKind(kinds: readonly SourceKind[]): SourceKind {
  return SOURCE_KIND_RANK.find((sourceKind) => kinds.includes(sourceKind)) ?? "other";
}
