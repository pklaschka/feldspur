/**
 * The time of day in a query of the search, as people type it. Comparing words and marking what a query found is in
 * `platform` (`text.ts`), the entries and the matching itself in `search.ts`.
 */

/** A time of day as people type it: hours with one or two digits, minutes, optionally seconds. */
const PLAIN_TIME_STRING_PATTERN = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/;

/** The time of day a word names, as the first and last “hh:mm:ss” it covers; `null` if the word is no time. */
export function parsePlainTimeStringRange(
  term: string,
): { startPlainTimeString: string; endPlainTimeString: string } | null {
  const plainTimeMatch = PLAIN_TIME_STRING_PATTERN.exec(term);
  if (!plainTimeMatch) return null;
  const [, hours, minutes, seconds] = plainTimeMatch;
  const minuteText = `${hours!.padStart(2, "0")}:${minutes}`;
  return seconds
    ? { startPlainTimeString: `${minuteText}:${seconds}`, endPlainTimeString: `${minuteText}:${seconds}` }
    : { startPlainTimeString: `${minuteText}:00`, endPlainTimeString: `${minuteText}:59` };
}

/** Whether the query is a time of day (“10:15”, “9:05:30”); then “nothing found” is worded for a time. */
export function isPlainTimeStringQuery(query: string): boolean {
  return PLAIN_TIME_STRING_PATTERN.test(query.trim());
}
