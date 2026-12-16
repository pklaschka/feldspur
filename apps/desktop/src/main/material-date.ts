/**
 * The date of a session that follows its material (`FieldSession.isDateFollowingMaterial`): the day of its earliest
 * placed recording. Every step that can place a recording anew calls `updateSessionDateFromMaterial` inside the same
 * step, so undo takes the date back along with the change: `handleSessionChange` (`ipc/undoable.ts`) after each change
 * of one session, collecting (`ipc/sessions.ts`), reading a device's evidence anew (`ipc/device-clock.ts`), moving
 * files into another session (`session-move.ts`) and changing the session's details (`session.ts`). Without Electron.
 */
import type { Id, ProjectStore } from "@feldspur/core";
import { isPlainDateString, toPlainDateString } from "@feldspur/core/time";
import { getSessionPlainDateTimeRange } from "./typed-times.ts";

/**
 * Sets the date of a session that follows its material to the day of its earliest placed recording (audio, video,
 * photo; the same span a typed time of day is placed near, `getSessionPlainDateTimeRange`). Writes nothing in three
 * cases: the session's date was set by hand; none of its recordings is placed yet (the date stays as it is, at first the
 * day the session was created); the date already is that day.
 *
 * Times typed by hand stay where they are, unlike when the date is set by hand (`updateSessionDetails`): a typed time
 * on a recording counts as material itself, and moving it with the date would move the earliest recording, and with it
 * the date, again with every step.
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
