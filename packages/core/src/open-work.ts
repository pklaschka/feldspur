/**
 * What is still open on the time axis: contradictions between time evidence, files without a time, uncertain
 * positions, scan pages not yet sorted. Decided here once, so that the numbers in the app (task “Zu entscheiden”, list
 * “Offen”; `apps/desktop/src/renderer/rooms/timeline/tasks/decisions/decisionPoints.ts`,
 * `apps/desktop/src/main/view/view-scan-pages.ts`) and the companion log of an export (`packages/media/src/open-work.ts`)
 * say the same. Pure functions without Node, for the UI too.
 */
import type { SourceKind } from "./model.ts";
import type { ConflictState, PlacementStatus } from "./resolve.ts";

/** What decides whether something is open about the time of a file. */
export interface OpenTimeWorkInput {
  sourceKind: SourceKind;
  /** Set for a further image, which follows its main image. */
  mainImageId: string | null;
  /** Status of the file's place; “context” is deliberately without a time. */
  placementStatus: PlacementStatus | "context";
  conflictState: ConflictState;
  /** Whether the place follows the clock of a device that is neither synced nor the reference. */
  followsUnsyncedClock: boolean;
}

/** A diary entry with a frame on a scan page. */
export interface DiaryEntryOnScanPage {
  /** Whether its first frame lies on this page. */
  beginsHere: boolean;
  /** Whether it is an entry “Mit Uhrzeit” that has no time yet. */
  lacksTime: boolean;
}

/** What can be open about the time of a file. */
const OPEN_TIME_WORK_KINDS = {
  /** Time evidence of the file names different times, or did so anew since a decision. */
  conflict: true,
  /** The file has no time of day. */
  untimed: true,
  /** The file's place is uncertain for a reason no clock settles: the researcher looks and confirms it. */
  uncertain: true,
  /** The file's place is uncertain until its device's clock is synced. */
  waitsForClock: true,
} as const satisfies Record<string, true>;
/** A kind of open work on the time of a file: the keys of `OPEN_TIME_WORK_KINDS`. */
export type OpenTimeWorkKind = keyof typeof OPEN_TIME_WORK_KINDS;

/**
 * What is open about the time of a file. Diary scans are not asked for a time but for their pages (`hasOpenWorkOnScanPage`),
 * and further images follow their main image.
 *
 * @returns null if nothing is open.
 */
export function findOpenTimeWorkKind(file: OpenTimeWorkInput): OpenTimeWorkKind | null {
  if (file.sourceKind === "diary" || file.mainImageId) return null;
  if (file.conflictState === "open" || file.conflictState === "stale") return "conflict";
  if (file.placementStatus === "unplaced") return "untimed";
  if (file.placementStatus !== "check") return null;
  return file.followsUnsyncedClock ? "waitsForClock" : "uncertain";
}

/**
 * Whether a scan page is not yet sorted: no entry is framed on it and it is not marked as empty, or an entry with a
 * time begins on it and has no time yet.
 */
export function hasOpenWorkOnScanPage(
  hasNoDiaryEntry: boolean,
  diaryEntriesOnPage: readonly DiaryEntryOnScanPage[],
): boolean {
  return diaryEntriesOnPage.length
    ? diaryEntriesOnPage.some(({ beginsHere, lacksTime }) => beginsHere && lacksTime)
    : !hasNoDiaryEntry;
}
