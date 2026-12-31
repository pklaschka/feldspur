/**
 * Which files of a session lie uncertain (Feldspur only assumes their place), counted for the note in the lead of
 * the room “Vorschau” (“9 Fotos liegen noch unsicher”), and whether a device's clock would settle them (“Uhr
 * abgleichen”). Pure functions over the session's view.
 */
import type { DeviceView, SessionView, SourceView } from "../../../../shared/api/index.ts";
import { isRecording } from "../../../files/index.ts";
import { findUnsyncedDeviceOf, isPlacementUncertain } from "../../../session/index.ts";

/** The files of a session whose place is only assumed, as the note in the room's lead tells of them. */
export interface UncertainPlacements {
  /** How many files lie uncertain; never 0 (then there is no `UncertainPlacements`). */
  count: number;
  /** What they are, for the wording. */
  fileKind: UncertainFileKind;
  /**
   * The first uncertain file (in the order of the session's view) whose place waits for its device's clock: “Uhr
   * abgleichen” leads to it. `null`: none waits for a clock, the uncertainty has another reason.
   */
  firstSourceIdWaitingForDeviceClock: string | null;
  /** The devices with an unsynced clock that keep at least one of the files uncertain; empty when none waits. */
  unsyncedDevices: DeviceView[];
}

/**
 * What the uncertain files of a session are, for the wording of the note, from the narrowest word to the widest; each
 * entry says which files the word covers.
 */
const UNCERTAIN_FILE_KINDS = {
  photos: (source) => source.sourceKind === "photo",
  /** Sound or video. */
  recordings: isRecording,
  /** Photos and recordings mixed, or files of another kind (a note, a track recording). */
  files: () => true,
} as const satisfies Record<string, (source: SourceView) => boolean>;

/** What the uncertain files of a session are: only photos, only recordings, or files of several kinds. */
type UncertainFileKind = keyof typeof UNCERTAIN_FILE_KINDS;

/**
 * The uncertain files of a session, for the note in the room's lead.
 *
 * @returns `null` when no file lies uncertain: then the note shows nothing.
 */
export function findUncertainPlacements(sessionView: SessionView): UncertainPlacements | null {
  const uncertainSources = sessionView.sources.filter(countsAsUncertainFile);
  if (uncertainSources.length === 0) return null;
  const unsyncedDevices = new Set<DeviceView>();
  let firstSourceIdWaitingForDeviceClock: string | null = null;
  for (const source of uncertainSources) {
    const unsyncedDevice = findUnsyncedDeviceOf(source, sessionView);
    if (!unsyncedDevice) continue;
    unsyncedDevices.add(unsyncedDevice);
    firstSourceIdWaitingForDeviceClock ??= source.id;
  }
  return {
    count: uncertainSources.length,
    fileKind: getUncertainFileKind(uncertainSources),
    firstSourceIdWaitingForDeviceClock,
    unsyncedDevices: [...unsyncedDevices],
  };
}

/**
 * Whether a file counts for the note: it lies on the time axis with a place that is only assumed. Diary scans do not
 * count (their entries carry the time), nor do the further images of a photo stack (they follow their main image and
 * have no line of their own).
 */
function countsAsUncertainFile(source: SourceView): boolean {
  return isPlacementUncertain(source) && source.sourceKind !== "diary" && source.mainImageId === null;
}

/** The narrowest word that covers all of these files. */
function getUncertainFileKind(uncertainSources: readonly SourceView[]): UncertainFileKind {
  if (uncertainSources.every(UNCERTAIN_FILE_KINDS.photos)) return "photos";
  return uncertainSources.every(UNCERTAIN_FILE_KINDS.recordings) ? "recordings" : "files";
}
