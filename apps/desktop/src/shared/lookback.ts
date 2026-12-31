/**
 * The limit of the diary's lookback (“Rückblick”): how far before its noted-at time an entry may reach. Shared so that
 * the fields that take it (`DiaryEntryTimeFields` on the entry card, the dialog “Einsatzdaten” in
 * `renderer/project/sessionDetails/sessionDetailsDraft.ts`) and the main process that stores it (`main/diary/lookback.ts`) know the same
 * limit.
 */

/** The longest lookback that can be entered: one day (24 hours, as a Temporal duration). */
export const LONGEST_LOOKBACK_DURATION = Temporal.Duration.from({ hours: 24 });
