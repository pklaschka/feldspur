/**
 * The date of a session that follows its material (`FieldSession.isDateFollowingMaterial`): the day of its earliest
 * placed recording. Every step that can place a recording anew calls `updateSessionDateFromMaterial` inside the same
 * step, so undo takes the date back along with the change: `handleSessionChange` (`ipc/undoable.ts`) after each change
 * of one session, collecting (`ipc/sessions.ts`), reading a device's evidence anew (`ipc/device-clock.ts`), moving
 * files into another session (`session-move.ts`) and changing the session's details (`session.ts`). A step that can
 * place the first recording of a session goes through `changeWithDateFromMaterial`, which takes the times typed before
 * along. Without Electron.
 */
import type { Id, ProjectStore } from "@feldspur/core";
import { countDaysBetween, isPlainDateString, toPlainDateString } from "@feldspur/core/time";
import { listTypedTimes, moveTypedTimesByDays } from "./typed-time-moves.ts";
import { getSessionPlainDateTimeRange } from "./typed-times.ts";

/**
 * Carries out `change`, a change that can place the first recording of the session, and gives the session the day of
 * its material (`updateSessionDateFromMaterial`). While no recording was placed, a session that follows its material
 * only carried the day it was created on; whoever typed “10:30” for a diary entry then meant that time on the day in
 * the field. So the times typed before the change move along by as many days as the date does. Times the change itself
 * brings in (files moved from another session) stay. Call it inside the step, before anything of the change is written.
 *
 * @returns What `change` returns.
 */
export function changeWithDateFromMaterial<T>(store: ProjectStore, sessionId: Id, change: () => T): T {
  const { date: previousPlainDateString, isDateFollowingMaterial } = store.getSession(sessionId);
  const isDateProvisional = isDateFollowingMaterial && getSessionPlainDateTimeRange(store, sessionId) === null;
  const typedTimes = isDateProvisional ? listTypedTimes(store, sessionId) : null;
  const changeResult = change();
  updateSessionDateFromMaterial(store, sessionId);
  if (typedTimes) {
    const dayCount = countDaysBetween(previousPlainDateString, store.getSession(sessionId).date) ?? 0;
    moveTypedTimesByDays(store, typedTimes, dayCount);
  }
  return changeResult;
}

/**
 * Sets the date of a session that follows its material to the day of its earliest placed recording (audio, video,
 * photo; the same span a typed time of day is placed near, `getSessionPlainDateTimeRange`). Writes nothing in three
 * cases: the session's date was set by hand; none of its recordings is placed yet (the date stays as it is, at first the
 * day the session was created); the date already is that day.
 *
 * Times typed by hand stay where they are, unlike when the date is set by hand (`updateSessionDetails`): a typed time
 * on a recording counts as material itself, and moving it with the date would move the earliest recording, and with it
 * the date, again with every step. The first recording is the exception (`changeWithDateFromMaterial`).
 */
export function updateSessionDateFromMaterial(store: ProjectStore, sessionId: Id): void {
  const session = store.getSession(sessionId);
  if (!session.isDateFollowingMaterial) return;
  const recordingsPlainDateTimeRange = getSessionPlainDateTimeRange(store, sessionId);
  if (!recordingsPlainDateTimeRange) return;
  const materialPlainDateString = toPlainDateString(recordingsPlainDateTimeRange.startPlainDateTimeMs);
  // A clock far off (one that stood at 1970 or beyond year 9999) yields no day a session can have; the date stays.
  if (!isPlainDateString(materialPlainDateString) || materialPlainDateString === session.date) return;
  store.updateSession(sessionId, { date: materialPlainDateString });
}
