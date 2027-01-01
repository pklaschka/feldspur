/**
 * The date of a session that follows its material (`FieldSession.isDateFollowingMaterial`): the day of its earliest
 * recording that says what day it was. A time of day typed on a recording places it, but names no day: while nobody
 * knows the day, such a time is marked (`TimeEvidence.isDateUnknown`) and the session's date stays unknown
 * (`FieldSession.isDateUnknown`, stored and kept up to date here together with the date). A typed time cannot state a
 * date either (`parsePlainTimeString`, `typed-times.ts`), so only a file or a date set by hand settles it; from then on
 * the typed times count on the right day like any other.
 *
 * Every step that can give a recording a new place calls `updateSessionDateFromMaterial` inside the same step, so undo
 * takes the date back along with the change: `handleSessionChange` (`ipc/undoable.ts`) after each change of one
 * session, collecting (`ipc/sessions.ts`), rereading a device's evidence (`ipc/device-clock.ts`), moving files into
 * another session (`session-move.ts`) and changing the session's details (`session.ts`); `session-date-unknown.test.ts`
 * checks that none of them leaves `isDateUnknown` behind. A step that can bring the first recording with a day goes
 * through `changeWithDateFromMaterial`, which takes the times typed before along. Without Electron.
 */
import type { FieldSession, Id, ProjectStore } from "@feldspur/core";
import {
  countDaysBetween,
  getDatedRecordingsPlainDateTimeRange,
  isDateUnknown,
  isPlainDateString,
  type PlacedFileWithDateState,
  toPlainDateString,
} from "@feldspur/core/time";
import {
  listTimeEvidencesWithUnknownDate,
  listTypedTimes,
  moveTypedTimesByDays,
  type TypedTimes,
} from "./typed-time-moves.ts";
import { getSessionPlacedFiles } from "./typed-times.ts";

/**
 * Carries out `change`, a change that can bring the session's first recording with a day, and gives the session the
 * day of its material (`updateSessionDateFromMaterial`). While no recording said what day it was, a session that
 * follows its material only carried the day it was created on; whoever typed “10:30” for a diary entry then meant that
 * time on the day in the field. So the times typed before the change move along by as many days as the date does. Times
 * the change itself brings in (files moved from another session) stay, unless their date is unknown. Call it inside the
 * step, before anything of the change is written.
 *
 * @returns What `change` returns.
 */
export function changeWithDateFromMaterial<T>(store: ProjectStore, sessionId: Id, change: () => T): T {
  const typedTimesBefore = store.getSession(sessionId).isDateUnknown ? listTypedTimes(store, sessionId) : null;
  const changeResult = change();
  settleSessionDate(store, sessionId, typedTimesBefore);
  return changeResult;
}

/**
 * Sets the date of a session that follows its material to the day of its earliest recording that says what day it was
 * (audio, video, photo; `getDatedRecordingsPlainDateTimeRange`), and stores whether the date is unknown, in both
 * directions. The date itself stays in three cases: it was set by hand; none of the recordings says a day (any more);
 * it already is that day.
 *
 * Times typed by hand stay where they are, unlike when the date is set by hand (`updateSessionDetails`): once the day
 * is known, a typed time on a recording counts as material itself, and moving it with the date would move the earliest
 * recording, and with it the date, again with every step. Time evidence whose date was still unknown is the exception:
 * it moves to the day the change made known, together with the times in the diary.
 */
export function updateSessionDateFromMaterial(store: ProjectStore, sessionId: Id): void {
  settleSessionDate(store, sessionId, null);
}

/**
 * Gives the session the day of its material and takes the times along that were typed before the date was known.
 *
 * @param typedTimesBefore The times typed before the change, if the date was unknown then; `null` if it was not or the
 *   caller cannot tell. Time evidence with an unknown date in a session whose date is known then says that it was: the
 *   same step made the date known, and the diary's times were typed for the unknown date too.
 */
function settleSessionDate(store: ProjectStore, sessionId: Id, typedTimesBefore: TypedTimes | null): void {
  const session = store.getSession(sessionId);
  if (!session.isDateFollowingMaterial) return updateSessionWhereChanged(store, session, { isDateUnknown: false });
  const placedFiles = getSessionPlacedFiles(store, sessionId);
  const materialPlainDateString = getMaterialPlainDateString(placedFiles);
  updateSessionWhereChanged(store, session, {
    date: materialPlainDateString ?? session.date,
    isDateUnknown: isDateUnknown(session, placedFiles),
  });
  if (materialPlainDateString === null) return;

  const evidenceWithUnknownDate = listTimeEvidencesWithUnknownDate(store, sessionId);
  if (typedTimesBefore === null && evidenceWithUnknownDate.length === 0) return;
  const { evidence, diaryEntries } = typedTimesBefore ?? { ...listTypedTimes(store, sessionId), evidence: [] };
  const evidenceById = new Map([...evidence, ...evidenceWithUnknownDate].map((typedTime) => [typedTime.id, typedTime]));
  moveTypedTimesByDays(
    store,
    { evidence: [...evidenceById.values()], diaryEntries },
    countDaysBetween(session.date, materialPlainDateString) ?? 0,
  );
  for (const { id } of evidenceWithUnknownDate) store.setTimeEvidenceDateUnknown(id, false);
  // On the right day, a typed time can fall before the recording the day came from, across midnight.
  updateSessionWhereChanged(store, store.getSession(sessionId), {
    date: getMaterialPlainDateString(getSessionPlacedFiles(store, sessionId)) ?? materialPlainDateString,
  });
}

/** Writes the date and whether it is unknown only where they change: a step that changes nothing is none. */
function updateSessionWhereChanged(
  store: ProjectStore,
  session: FieldSession,
  { date = session.date, isDateUnknown = session.isDateUnknown }: Partial<Pick<FieldSession, "date" | "isDateUnknown">>,
): void {
  if (date !== session.date || isDateUnknown !== session.isDateUnknown)
    store.updateSession(session.id, { date, isDateUnknown });
}

/**
 * The day of the earliest of a session's recordings that says what day it was; `null` while none does. A clock far off
 * (one that was set to 1970 or beyond year 9999) can yield no day a session can have; that is `null` too.
 */
function getMaterialPlainDateString(placedFiles: readonly PlacedFileWithDateState[]): string | null {
  const plainDateTimeRange = getDatedRecordingsPlainDateTimeRange(placedFiles);
  if (!plainDateTimeRange) return null;
  const plainDateString = toPlainDateString(plainDateTimeRange.startPlainDateTimeMs);
  return isPlainDateString(plainDateString) ? plainDateString : null;
}
