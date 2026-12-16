/**
 * How the room “Material” lays out a session: the files grouped by device, further images of a page below their page,
 * long rows of photos folded, and what a device's head says about its clock. Pure functions over the session's view.
 */
import type { DeviceView, SessionView, SourceView } from "../../../shared/api.ts";
import { FILTERS, type FilterId } from "./filter.ts";
import { KINDS } from "../../i18n/index.ts";

/** A file as the list shows it. */
interface ListedFile {
  source: SourceView;
  /** A further image of the page listed above it. */
  nested: boolean;
}

/** A device with the files the list shows for it. */
export interface DeviceGroup {
  /** `null` gathers the files that belong to no device. */
  device: DeviceView | null;
  /** All files of the device that pass the filter, in the order of the timeline. */
  files: ListedFile[];
  /** The files shown right now: all of them, or what remains after folding. */
  shown: ListedFile[];
  /** How many files folding leaves out; 0 when nothing is folded. */
  folded: number;
  /** Whether the list can be folded again: it shows files that folding would leave out. */
  unfolded: boolean;
}

/** From this many photos on, a device's photos fold, so that one camera does not push every other device away. */
const PHOTO_FOLD = 5;

/**
 * Whether a file wants a look in this room: no time of day, time evidence in conflict, or its original is not at its
 * place. Such a file is never folded away.
 */
function needsLook(source: SourceView): boolean {
  const conflict = source.conflict.state === "open" || source.conflict.state === "stale";
  return FILTERS.untimed(source) || FILTERS.originalMissing(source) || FILTERS.originalChanged(source) || conflict;
}

/** The files in their order, each further image of a page directly below its page. */
function addParts(sources: readonly SourceView[]): ListedFile[] {
  const ids = new Set(sources.map((source) => source.id));
  // Parts by their page, gathered once: a camera with hundreds of images would otherwise be searched per page.
  const partsOf = new Map<string, SourceView[]>();
  for (const source of sources) {
    if (source.partOf && ids.has(source.partOf))
      partsOf.set(source.partOf, [...(partsOf.get(source.partOf) ?? []), source]);
  }
  return sources.flatMap((source): ListedFile[] => {
    // A part whose page is not in the list (filtered out) stands for itself.
    if (source.partOf && ids.has(source.partOf)) return [];
    const parts = partsOf.get(source.id) ?? [];
    return [{ source, nested: false }, ...parts.map((part) => ({ source: part, nested: true }))];
  });
}

/**
 * Folds a long row of photos: what needs a look stays, and so does everything that is not a photo. If that leaves
 * nothing, the first photo stays, so the device never looks empty.
 *
 * @returns The files that stay; all of them when there are too few photos to fold.
 */
function fold(files: readonly ListedFile[]): ListedFile[] {
  const photos = files.filter((file) => file.source.kind === "photo");
  if (photos.length < PHOTO_FOLD) return [...files];
  const kept = files.filter((file) => file.source.kind !== "photo" || needsLook(file.source));
  return kept.length ? kept : files.slice(0, 1);
}

/**
 * The session's files grouped by device, in the order of the devices; files without a device come last. A device
 * without a file that passes the filter is left out, except with the filter “all”, where an empty device still shows.
 *
 * @param filter The filter above the list. Any filter but “all” shows every match, unfolded: whoever filters wants
 *   to see what matches.
 * @param unfolded Ids of the devices whose folded files are shown.
 */
export function getDeviceGroups(
  sessionView: SessionView,
  filter: FilterId,
  unfolded: readonly string[],
): DeviceGroup[] {
  const matching = sessionView.sources.filter(FILTERS[filter]);
  const group = (device: DeviceView | null): DeviceGroup => {
    const files = addParts(matching.filter((source) => source.deviceId === (device?.id ?? null)));
    const folded = filter === "all" ? fold(files) : files;
    const isOpen = device !== null && unfolded.includes(device.id);
    return {
      device,
      files,
      shown: isOpen ? files : folded,
      folded: isOpen ? 0 : files.length - folded.length,
      unfolded: isOpen && folded.length < files.length,
    };
  };
  const groups = sessionView.allDevices
    .map(group)
    .filter((deviceGroup) => filter === "all" || deviceGroup.files.length > 0);
  const loose = group(null);
  return loose.files.length ? [...groups, loose] : groups;
}

/** What a device holds, for the line in its head. */
export interface DeviceTally {
  /** Files per kind, only kinds that occur, in the order of `KINDS`. */
  kinds: { kind: SourceView["kind"]; count: number }[];
  /** Summed length of the recordings in ms; 0 when there are none or no length is known. */
  durationMs: number;
}

/**
 * Counts a device's files per kind and sums the length of its recordings.
 *
 * @param sources All files of the device, unfiltered: the head describes the device, not the filter.
 */
export function getDeviceTally(sources: readonly SourceView[]): DeviceTally {
  const kinds = KINDS.map((kind) => ({ kind, count: sources.filter((source) => source.kind === kind).length }));
  return {
    kinds: kinds.filter((entry) => entry.count > 0),
    durationMs: sources.reduce((sum, source) => sum + (source.durationMs ?? 0), 0),
  };
}
