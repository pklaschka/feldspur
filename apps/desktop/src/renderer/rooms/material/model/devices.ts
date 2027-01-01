/**
 * How the room “Material” lays out a session: the files grouped by device, further images of a page below their page,
 * long rows of photos folded, and what a device's head says about its clock. Pure functions over the session's view.
 */
import type { SourceKind } from "@feldspur/core";
import type { DeviceView, SessionView, SourceView } from "../../../../shared/api/index.ts";
import { type FilterId, FILTERS } from "./filter.ts";
import { SOURCE_KINDS } from "../../../i18n/index.ts";
import { hasOpenConflict } from "../../../model/index.ts";
import { addDays, toPlainDateString } from "@feldspur/core/time";

/** A device with the files the list shows for it. */
export interface DeviceGroup {
  /** `null` gathers the files that belong to no device. */
  device: DeviceView | null;
  /** All files of the device that pass the filter, in the order of the timeline. */
  files: ListedFile[];
  /** The files shown right now: all of them, or what remains after folding. */
  shownFiles: ListedFile[];
  /** How many files folding leaves out; 0 when nothing is folded. */
  foldedCount: number;
  /** Whether the list can be folded again: it shows files that folding would leave out. */
  isUnfolded: boolean;
}

/** What a device holds, for the line in its head. */
export interface DeviceTally {
  /** Files per kind, only kinds that occur, in the order of `SOURCE_KINDS`. */
  sourceKindCounts: { sourceKind: SourceKind; count: number }[];
  /** Summed length of the recordings in ms; 0 when there are none or no length is known. */
  durationMs: number;
}

/** A file as the list shows it. */
export interface ListedFile {
  source: SourceView;
  /** A further image of the page listed above it. */
  isNested: boolean;
}

/** From this many photos on, a device's photos fold, so that one camera does not push every other device away. */
const PHOTO_FOLD_MIN_COUNT = 5;

/** So many files of a device stay in view while others are dragged: enough to tell by their names whether those fit. */
const FILES_ABOVE_FOLD_COUNT = 3;

/**
 * The day the device's clock showed for its earliest file, before any correction of the day: what the dialog starts
 * from.
 *
 * @returns The calendar day (“2020-01-01”), or `null` if none of the device's files has a time.
 */
export function findPlainDateStringShownByClock(device: DeviceView, sessionView: SessionView): string | null {
  const sourceStartPlainDateTimeMsList = sessionView.sources.flatMap((source) =>
    source.deviceId === device.id && source.startPlainDateTimeMs !== null ? [source.startPlainDateTimeMs] : [],
  );
  if (sourceStartPlainDateTimeMsList.length === 0) return null;
  return toPlainDateString(addDays(Math.min(...sourceStartPlainDateTimeMsList), -device.dateShiftDays));
}

/**
 * The session's files grouped by device, in the order of the devices; files without a device come last. A device
 * without a file that passes the filter is left out, except with the filter “all”, where an empty device still shows.
 *
 * @param filter The filter above the list. Any filter but “all” shows every match, unfolded: whoever filters wants
 *   to see what matches.
 * @param unfoldedDeviceIds Ids of the devices whose folded files are shown.
 */
export function getDeviceGroups(
  sessionView: SessionView,
  filter: FilterId,
  unfoldedDeviceIds: readonly string[],
): DeviceGroup[] {
  const matching = sessionView.sources.filter(FILTERS[filter]);
  const getDeviceGroup = (device: DeviceView | null): DeviceGroup => {
    const files = placeFurtherImagesBelowMainImages(
      matching.filter((source) => source.deviceId === (device?.id ?? null)),
    );
    const keptFiles = filter === "all" ? foldPhotos(files) : files;
    const isOpen = device !== null && unfoldedDeviceIds.includes(device.id);
    return {
      device,
      files,
      shownFiles: isOpen ? files : keptFiles,
      foldedCount: isOpen ? 0 : files.length - keptFiles.length,
      isUnfolded: isOpen && keptFiles.length < files.length,
    };
  };
  const deviceGroups = sessionView.allDevices
    .map(getDeviceGroup)
    .filter((deviceGroup) => filter === "all" || deviceGroup.files.length > 0);
  const groupWithoutDevice = getDeviceGroup(null);
  return groupWithoutDevice.files.length ? [...deviceGroups, groupWithoutDevice] : deviceGroups;
}

/**
 * Splits a device's files in two while files of other devices are dragged: the first few stay in view above the fold,
 * all others are only counted below it, so that every device is within reach of the pointer. Where the list shows fewer
 * than those few because its photos are folded (`DeviceGroup.foldedCount`, another fold), the next of its files fill it
 * up.
 *
 * @returns Two parts without overlap, together all files of the device, each in the order of the list. `filesBelowFold`
 *   is empty for a device with so few files that it stays whole.
 */
export function splitFilesAtFold({ files, shownFiles }: Pick<DeviceGroup, "files" | "shownFiles">): {
  filesAboveFold: ListedFile[];
  filesBelowFold: ListedFile[];
} {
  const leftOutFiles = files.filter((file) => !shownFiles.includes(file));
  const chosenFiles = new Set([...shownFiles, ...leftOutFiles].slice(0, FILES_ABOVE_FOLD_COUNT));
  return {
    filesAboveFold: files.filter((file) => chosenFiles.has(file)),
    filesBelowFold: files.filter((file) => !chosenFiles.has(file)),
  };
}

/**
 * Counts a device's files per kind and sums the length of its recordings.
 *
 * @param sources All files of the device, unfiltered: the head describes the device, not the filter.
 */
export function getDeviceTally(sources: readonly SourceView[]): DeviceTally {
  const sourceKindCounts = SOURCE_KINDS.map((sourceKind) => ({
    sourceKind,
    count: sources.filter((source) => source.sourceKind === sourceKind).length,
  }));
  return {
    sourceKindCounts: sourceKindCounts.filter((entry) => entry.count > 0),
    durationMs: sources.reduce((sum, source) => sum + (source.durationMs ?? 0), 0),
  };
}

/** The files in their order, each further image directly below its main image. */
function placeFurtherImagesBelowMainImages(sources: readonly SourceView[]): ListedFile[] {
  const ids = new Set(sources.map((source) => source.id));
  // Further images by their main image, gathered once: a camera with hundreds of images would otherwise be searched per
  // file.
  const furtherImagesByMainImageId = new Map<string, SourceView[]>();
  for (const source of sources) {
    if (source.mainImageId && ids.has(source.mainImageId))
      furtherImagesByMainImageId.set(source.mainImageId, [
        ...(furtherImagesByMainImageId.get(source.mainImageId) ?? []),
        source,
      ]);
  }
  return sources.flatMap((source): ListedFile[] => {
    // A further image whose main image is not in the list (filtered out) stands for itself.
    if (source.mainImageId && ids.has(source.mainImageId)) return [];
    const furtherImages = furtherImagesByMainImageId.get(source.id) ?? [];
    return [{ source, isNested: false }, ...furtherImages.map((image) => ({ source: image, isNested: true }))];
  });
}

/**
 * Folds a long row of photos: what needs a look stays, and so does everything that is not a photo. If that leaves
 * nothing, the first photo stays, so the device never looks empty.
 *
 * @returns The files that stay; all of them when there are too few photos to fold.
 */
function foldPhotos(files: readonly ListedFile[]): ListedFile[] {
  const photos = files.filter((file) => file.source.sourceKind === "photo");
  if (photos.length < PHOTO_FOLD_MIN_COUNT) return [...files];
  const kept = files.filter((file) => file.source.sourceKind !== "photo" || needsLook(file.source));
  return kept.length ? kept : files.slice(0, 1);
}

/**
 * Whether a file wants a look in this room: no time of day, time evidence in conflict, or its original is not at its
 * place. Such a file is never folded away.
 */
function needsLook(source: SourceView): boolean {
  return (
    FILTERS.untimed(source) ||
    FILTERS.originalMissing(source) ||
    FILTERS.originalChanged(source) ||
    hasOpenConflict(source)
  );
}
