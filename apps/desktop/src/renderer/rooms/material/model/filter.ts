/**
 * The filters above the list of files: all files, one kind of file, or what still needs something (no time of day,
 * original not at its place). Pure functions; the room keeps the chosen filter in its store.
 */
import type { SourceView } from "../../../../shared/api/index.ts";

/**
 * The filters in the order they are shown in. Each one decides for a file whether it belongs. This list is the source
 * of `FilterId`: a new filter is added here and gets its name in `Filters.tsx`.
 */
export const FILTERS = {
  /** Every file of the session. */
  all: () => true,
  /** Video recordings. */
  video: (source) => source.sourceKind === "video",
  /** Audio recordings. */
  audio: (source) => source.sourceKind === "audio",
  /** Photos. */
  photo: (source) => source.sourceKind === "photo",
  /** Scans of the field diary. */
  diary: (source) => source.sourceKind === "diary",
  /** Everything else: notes, GPS tracks, files Feldspur only lists. */
  other: (source) => source.sourceKind === "note" || source.sourceKind === "gps" || source.sourceKind === "other",
  /** Files without a time of day, so without a place on the timeline; context is without one on purpose. */
  untimed: (source) => source.placementStatus === "unplaced",
  /** Files whose original Feldspur does not find or cannot read; either way it does not get at the file. */
  originalMissing: (source) => source.file === "missing" || source.file === "unreadable",
  /** Files whose original is there but no longer the file that was collected. */
  originalChanged: (source) => source.file === "changed",
} as const satisfies Record<string, (source: SourceView) => boolean>;

/** A filter of the list of files: a key of `FILTERS`. */
export type FilterId = keyof typeof FILTERS;

/** The filters in their order. */
const FILTER_IDS = Object.keys(FILTERS) as FilterId[];

/** Whether Feldspur needs another file for this source: its original is missing, unreadable or changed. */
export function needsRelink(source: SourceView) {
  return FILTERS.originalMissing(source) || FILTERS.originalChanged(source);
}

/**
 * How many files each filter lets through.
 *
 * @param sources All files of the session.
 */
export function countFilterMatches(sources: readonly SourceView[]): Record<FilterId, number> {
  const countFor = (id: FilterId) => sources.filter(FILTERS[id]).length;
  return Object.fromEntries(FILTER_IDS.map((filterId) => [filterId, countFor(filterId)])) as Record<FilterId, number>;
}

/**
 * The filters worth offering: “all” always, the others once a file belongs to them, and the chosen one even when it
 * has just run empty, so that the choice does not vanish under the pointer.
 *
 * @param counts Files per filter (`countFilterMatches`).
 * @param chosenFilterId The filter in use.
 */
export function getOfferedFilters(counts: Record<FilterId, number>, chosenFilterId: FilterId): FilterId[] {
  return FILTER_IDS.filter((filterId) => filterId === "all" || filterId === chosenFilterId || counts[filterId] > 0);
}
