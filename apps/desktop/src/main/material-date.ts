/**
 * The date of a session that follows its material (`FieldSession.isDateFollowingMaterial`): the day of its earliest
 * recording that says what day it was. A time of day typed on a recording places it, but names no day: while nobody
 * knows the day, such a time is marked (`TimeEvidence.isDayOpen`) and the session's date stays open. A typed time cannot
 * state a date either (`parsePlainTimeString`, `typed-times.ts`), so only a file or a date set by hand settles it; from
 * then on the typed times count on the right day like any other.
 *
 * Every step that can place a recording anew calls `updateSessionDateFromMaterial` inside the same step, so undo takes
 * the date back along with the change: `handleSessionChange` (`ipc/undoable.ts`) after each change of one session,
 * collecting (`ipc/sessions.ts`), reading a device's evidence anew (`ipc/device-clock.ts`), moving files into another
 * session (`session-move.ts`) and changing the session's details (`session.ts`). A step that can bring the first
 * recording with a day goes through `changeWithDateFromMaterial`, which takes the times typed before along. Without
 * Electron.
 */
import type { FieldSession, Id, ProjectStore } from "@feldspur/core";
import {
  countDaysBetween,
  getDatedRecordingsPlainDateTimeRange,
  isDateAwaitingMaterial,
  isPlainDateString,
  toPlainDateString,
} from "@feldspur/core/time";
import type { ProjectSession } from "../shared/api.ts";
import { listTimesWithOpenDay, listTypedTimes, moveTypedTimesByDays, type TypedTimes } from "./typed-time-moves.ts";
import { getSessionPlacedFiles } from "./typed-times.ts";

/**
 * Carries out `change`, a change that can bring the session's first recording with a day, and gives the session the
 * day of its material (`updateSessionDateFromMaterial`). While no recording said what day it was, a session that
 * follows its material only carried the day it was created on; whoever typed “10:30” for a diary entry then meant that
 * time on the day in the field. So the times typed before the change move along by as many days as the date does. Times
 * the change itself brings in (files moved from another session) stay, unless their day is open. Call it inside the
 * step, before anything of the change is written.
 *
 * @returns What `change` returns.
 */
export function changeWithDateFromMaterial<T>(store: ProjectStore, sessionId: Id, change: () => T): T {
  const isAwaitingBefore = toProjectSession(store, store.getSession(sessionId)).isDateAwaitingMaterial;
  const typedTimesBefore = isAwaitingBefore ? listTypedTimes(store, sessionId) : null;
  const changeResult = change();
  settleSessionDate(store, sessionId, typedTimesBefore);
  return changeResult;
}

/** A session as the UI gets it: with whether its date still waits for the material (`ProjectSession`). */
export function toProjectSession(store: ProjectStore, session: FieldSession): ProjectSession {
  return {
    ...session,
    // The places cost a look at the whole session; a date set by hand needs none. A narrow query cannot answer it:
    // whether a place says its day depends on clocks and anchors too, so on the whole resolution.
    isDateAwaitingMaterial:
      session.isDateFollowingMaterial && isDateAwaitingMaterial(session, getSessionPlacedFiles(store, session.id)),
  };
}

/**
 * Sets the date of a session that follows its material to the day of its earliest recording that says what day it was
 * (audio, video, photo; `getDatedRecordingsPlainDateTimeRange`). Writes nothing in three cases: the session's date was
 * set by hand; none of its recordings says a day yet (the date stays open); the date already is that day.
 *
 * Times typed by hand stay where they are, unlike when the date is set by hand (`updateSessionDetails`): once the day is
 * known, a typed time on a recording counts as material itself, and moving it with the date would move the earliest
 * recording, and with it the date, again with every step. Times whose day was still open are the exception: they move
 * to the day the change made known, together with the times in the diary.
 */
export function updateSessionDateFromMaterial(store: ProjectStore, sessionId: Id): void {
  settleSessionDate(store, sessionId, null);
}

/**
 * Gives the session the day of its material and takes the times along that were typed before the day was known.
 *
 * @param typedTimesBefore The times typed before the change, if the date was open then; `null` if it was not or the
 *   caller cannot tell. A time whose day is open in a session whose day is known then says that it was: the same step
 *   made the day known, and the diary's times were typed for the open day too.
 */
function settleSessionDate(store: ProjectStore, sessionId: Id, typedTimesBefore: TypedTimes | null): void {
  const { date: previousPlainDateString, isDateFollowingMaterial } = store.getSession(sessionId);
  if (!isDateFollowingMaterial) return;
  const materialPlainDateString = getMaterialPlainDateString(store, sessionId);
  if (materialPlainDateString === null) return;
  setSessionDate(store, sessionId, materialPlainDateString);

  const evidenceWithOpenDay = listTimesWithOpenDay(store, sessionId);
  if (typedTimesBefore === null && evidenceWithOpenDay.length === 0) return;
  const { evidence, diaryEntries } = typedTimesBefore ?? { ...listTypedTimes(store, sessionId), evidence: [] };
  const evidenceById = new Map([...evidence, ...evidenceWithOpenDay].map((typedTime) => [typedTime.id, typedTime]));
  moveTypedTimesByDays(
    store,
    { evidence: [...evidenceById.values()], diaryEntries },
    countDaysBetween(previousPlainDateString, materialPlainDateString) ?? 0,
  );
  for (const { id } of evidenceWithOpenDay) store.setEvidenceDayOpen(id, false);
  // On the right day, a typed time can lie before the recording the day came from, across midnight.
  setSessionDate(store, sessionId, getMaterialPlainDateString(store, sessionId) ?? materialPlainDateString);
}

/** Writes the date only where it changes: a step that changes nothing is none. */
function setSessionDate(store: ProjectStore, sessionId: Id, plainDateString: string): void {
  if (store.getSession(sessionId).date !== plainDateString) store.updateSession(sessionId, { date: plainDateString });
}

/**
 * The day of the session's earliest recording that says what day it was; `null` while none does. A clock far off (one
 * that stood at 1970 or beyond year 9999) can yield no day a session can have; that is `null` too.
 */
function getMaterialPlainDateString(store: ProjectStore, sessionId: Id): string | null {
  const plainDateTimeRange = getDatedRecordingsPlainDateTimeRange(getSessionPlacedFiles(store, sessionId));
  if (!plainDateTimeRange) return null;
  const plainDateString = toPlainDateString(plainDateTimeRange.startPlainDateTimeMs);
  return isPlainDateString(plainDateString) ? plainDateString : null;
}
