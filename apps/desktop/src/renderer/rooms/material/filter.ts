/**
 * The filters above the list of files: all files, one kind of file, or what still needs something (no time of day,
 * original not at its place). Pure functions; the room keeps the chosen filter in its store.
 */
import type { SourceRow } from "../../../shared/api.ts";

/**
 * The filters in the order they stand in. Each one decides for a file whether it belongs. This list is the source of
 * `FilterId`: a new filter is added here and gets its name in `Filters.tsx`.
 */
export const FILTERS = {
  /** Every file of the session. */
  all: () => true,
  /** Video recordings. */
  video: (row) => row.kind === "video",
  /** Audio recordings. */
  audio: (row) => row.kind === "audio",
  /** Photos. */
  photo: (row) => row.kind === "photo",
  /** Scans of the field diary. */
  diary: (row) => row.kind === "diary",
  /** Everything else: notes, GPS tracks, files Feldspur only lists. */
  other: (row) => row.kind === "note" || row.kind === "gps" || row.kind === "other",
  /** Files without a time of day, so without a place on the timeline; context is without one on purpose. */
  untimed: (row) => row.status === "unplaced",
  /** Files whose original Feldspur does not find or cannot read; either way it does not get at the file. */
  originalMissing: (row) => row.file === "missing" || row.file === "unreadable",
  /** Files whose original is there but no longer the file that was collected. */
  originalChanged: (row) => row.file === "changed",
} as const satisfies Record<string, (row: SourceRow) => boolean>;

/** A filter of the list of files: a key of `FILTERS`. */
export type FilterId = keyof typeof FILTERS;

/** The filters in their order. */
const FILTER_IDS = Object.keys(FILTERS) as FilterId[];

/**
 * How many files each filter lets through.
 *
 * @param rows All files of the session.
 */
export function filterCounts(rows: readonly SourceRow[]): Record<FilterId, number> {
  const counts = Object.fromEntries(FILTER_IDS.map((id) => [id, 0])) as Record<FilterId, number>;
  for (const row of rows) for (const id of FILTER_IDS) if (FILTERS[id](row)) counts[id]++;
  return counts;
}

/**
 * The filters worth offering: “all” always, the others once a file belongs to them, and the chosen one even when it
 * has just run empty, so that the choice does not vanish under the pointer.
 *
 * @param counts Files per filter (`filterCounts`).
 * @param chosen The filter in use.
 */
export function offeredFilters(counts: Record<FilterId, number>, chosen: FilterId): FilterId[] {
  return FILTER_IDS.filter((id) => id === "all" || id === chosen || counts[id] > 0);
}
