/**
 * What can be done with one file of the session wherever a room shows it, worked out from the session's view: whether
 * it can leave the chronology, whether it takes a time by hand, and which files of its device frame when it was made.
 * Pure functions; the dialog “Uhrzeit eintragen” (`TimeEntry.tsx`) and the rooms only show what these return.
 */
import type { SourceKind } from "@feldspur/core";
import type { SessionView, SourceView } from "../../shared/api/index.ts";

/** The kinds of recordings: sound and video. */
const RECORDING_KINDS: ReadonlySet<SourceKind> = new Set(["audio", "video"]);

/** Which choice about context (= „Kontext“) the menu of a file offers, by how the file relates to the chronology. */
export const CONTEXT_CHOICE = {
  /** It is context now and can come back. */
  back: "back",
  /** It can be kept as context. */
  offer: "offer",
  /** A recording: it goes into the montage video and needs its time of day. */
  recording: "recording",
  /** A diary page with dated entries: only single entries can become context, while typing the page. */
  dated: "dated",
  /** A further image of a page: it goes where its page goes. */
  none: "none",
} as const satisfies Record<string, string>;

/** File names in the order a device numbers them: “IMG_9” before “IMG_10”. */
const FILE_NAME_ORDER = new Intl.Collator(undefined, { numeric: true });

/** Whether a file is a recording: sound or video. Only recordings continue one another. */
export function isRecording(source: SourceView) {
  return RECORDING_KINDS.has(source.sourceKind);
}

/**
 * Compares two file names for sorting, in the order a device numbers its files.
 *
 * @returns Negative if `fileName` comes first, positive if `otherFileName` does, 0 if they count as the same.
 * @example compareFileNames("REC2.WAV", "REC10.WAV") // negative
 * @example compareFileNames("IMG_0010.jpg", "IMG_0009.jpg") // positive
 * @example compareFileNames("C0001.MP4", "C0001.MP4") // 0
 */
export function compareFileNames(fileName: string, otherFileName: string): number {
  return FILE_NAME_ORDER.compare(fileName, otherFileName);
}

/**
 * Whether the episodes of a session can still change because the sound tracks are not all measured yet: only that pass
 * finds the quiet stretches the episodes are cut at. Without recordings there is nothing to measure.
 */
export function areEpisodesProvisional({
  session,
  episodes,
  analyzedCount,
  recordingWithSoundCount,
  sources,
}: SessionView) {
  return (
    session.episodes && sources.some(isRecording) && (episodes === null || analyzedCount < recordingWithSoundCount)
  );
}

/** Which choice about context the menu of `source` offers: one of the keys of `CONTEXT_CHOICE`. */
export function getContextChoice(source: SourceView, sessionView: SessionView): keyof typeof CONTEXT_CHOICE {
  if (source.mainImageId) return "none";
  if (source.placementStatus === "context") return "back";
  if (isRecording(source)) return "recording";
  const hasDatedDiaryEntries =
    source.sourceKind === "diary" &&
    sessionView.diaryEntries.some(
      (diaryEntry) =>
        diaryEntry.role === "timeline" &&
        diaryEntry.notedAtPlainTimeString &&
        diaryEntry.frames.some((frame) => frame.sourceId === source.id),
    );
  return hasDatedDiaryEntries ? "dated" : "offer";
}

/**
 * Whether a file takes a time of day typed by hand as evidence: not a diary page, whose time is the noted-at time of
 * its entries.
 */
export function acceptsTimeEvidence(source: Pick<SourceView, "sourceKind" | "mainImageId">): boolean {
  return source.sourceKind !== "diary" && !source.mainImageId;
}

/**
 * The files of the same device that come right before and after a file by name and have a time of day. A camera numbers
 * its files in the order it took them, so the two times frame when a file without one was taken. Either is null when
 * the device has no such file on that side.
 */
export function getTimedNeighbours(
  source: SourceView,
  sessionView: SessionView,
): { before: SourceView | null; after: SourceView | null } {
  const hasTime = (other: SourceView) => other.startPlainDateTimeMs !== null && other.placementStatus !== "context";
  const sameDeviceFiles = sessionView.sources
    .filter((other) => other.deviceId === source.deviceId && (other.id === source.id || hasTime(other)))
    .toSorted((a, b) => compareFileNames(a.fileName, b.fileName));
  const ownIndex = sameDeviceFiles.findIndex((other) => other.id === source.id);
  return { before: sameDeviceFiles[ownIndex - 1] ?? null, after: sameDeviceFiles[ownIndex + 1] ?? null };
}
