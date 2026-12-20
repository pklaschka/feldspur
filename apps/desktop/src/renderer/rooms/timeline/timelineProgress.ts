/**
 * How far the room “Zeitachse” as a whole has come: done once all three tasks are. The summary “Die Zeitachse steht.”
 * and the main button “Weiter zur Transkription” in the header (through `shell`) read it here, so they agree with the
 * numbers on the tabs, which come from the same functions.
 */
import type { SessionView } from "../../../shared/api.ts";
import { countDecidedPoints, countOpenDecisionPoints } from "./decisions/decisionPoints.ts";
import { countSyncedDeviceClocks, isEveryDeviceClockSynced } from "./deviceClockProgress.ts";
import { countOpenScanPages } from "./diary/diaryProgress.ts";

/**
 * Whether the room's work is done: every clock synced (`isEveryDeviceClockSynced`), every scan page sorted, nothing
 * left to decide. A session without a device with a clock has nothing on the axis yet, so nothing is done.
 */
export function isTimelineWorkDone(sessionView: SessionView): boolean {
  return (
    isEveryDeviceClockSynced(sessionView) &&
    countOpenScanPages(sessionView) === 0 &&
    countOpenDecisionPoints(sessionView) === 0
  );
}

/** What “Die Zeitachse steht.” counts after it: what each of the three tasks got done. */
export interface TimelineDoneCounts {
  /** Clocks synced to the reference clock, which itself does not count. */
  syncedClockCount: number;
  /** Scan pages of the session's diary scans that are sorted (`ScanPageView.state` `sorted`). */
  sortedScanPageCount: number;
  /** Decisions and confirmations of the task “Zu entscheiden”. */
  decidedPointCount: number;
}

/** Counts what the three tasks got done, for “3 Uhren abgeglichen, 6 Scanseiten eingeordnet, 5 Punkte entschieden.” */
export function getTimelineDoneCounts(sessionView: SessionView): TimelineDoneCounts {
  return {
    syncedClockCount: countSyncedDeviceClocks(sessionView),
    sortedScanPageCount: sessionView.scanPages.filter((scanPage) => scanPage.state === "sorted").length,
    decidedPointCount: countDecidedPoints(sessionView),
  };
}
