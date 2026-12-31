/**
 * Create a session, and edit its details (title, date, place, time zone …) afterwards. Called from `ipc/sessions.ts`
 * (`session:create`, `session:update`), operated in the header of a new session
 * (`src/renderer/project/overview/NewSessionFields.tsx`) and in `src/renderer/project/sessionDetails/SessionDetails.tsx`. Without Electron, so
 * it can be tested directly.
 */
import type { ProjectStore } from "@feldspur/core";
import { countDaysBetween, isPlainDateString } from "@feldspur/core/time";
import { cleanDataset } from "@feldspur/media";
import type { NewSessionInput, SessionPatch } from "../../shared/api.ts";
import { getLookbackDurationMs } from "../diary/lookback.ts";
import { updateSessionDateFromMaterial } from "../time-evidence/material-date.ts";
import { listTypedTimes, moveTypedTimesByDays } from "../time-evidence/typed-time-moves.ts";
import { defineErrors, type ErrorsOf, defineInputError } from "@feldspur/core/errors";

const E = defineErrors("main/session", {
  titleEmpty: defineInputError(),
  dateFormat: defineInputError<{ given: string }>(),
  timeZoneUnknown: defineInputError<{ given: string }>(),
  lookback: defineInputError(),
});
/** Errors from this module; their texts live in `apps/desktop/src/renderer/errors/texts/`. */
export type SessionErrors = ErrorsOf<typeof E>;

/**
 * Add a session. One without a date follows its material (`FieldSession.isDateFollowingMaterial`): until a recording
 * is placed, it carries the day it was created on, by this computer's calendar.
 *
 * @throws `main/session.dateFormat` for a date that is no calendar day.
 */
export function createSession(store: ProjectStore, newSession: NewSessionInput): void {
  const { plainDateString, ...details } = newSession;
  if (plainDateString !== null && !isPlainDateString(plainDateString)) throw E.dateFormat({ given: plainDateString });
  store.addSession({
    ...details,
    date: plainDateString ?? Temporal.Now.plainDateISO().toString(),
    isDateFollowingMaterial: plainDateString === null,
    isDateUnknown: plainDateString === null,
  });
}

/**
 * Change title, date, place, time zone, default lookback, episodes and extra fields. If the date moves, all times
 * entered by hand (manual time evidence, announced times, noted-at times in the diary) move with it, because they were
 * meant as times of day on that day. Times from metadata and file names stay as they are, even if their position was
 * checked. A date given here is set by hand: from then on it no longer follows the material, unless the patch says
 * `isDateFollowingMaterial: true` (“Änderungen verwerfen”); then the date is the material's day again, at once if a
 * recording is placed.
 */
export function updateSessionDetails(store: ProjectStore, sessionId: string, patch: SessionPatch): void {
  const before = store.getSession(sessionId);
  const next: Partial<typeof before> = {};
  if (patch.title !== undefined) {
    if (!patch.title.trim()) throw E.titleEmpty();
    next.title = patch.title.trim();
  }
  if (patch.plainDateString !== undefined) {
    if (!isPlainDateString(patch.plainDateString)) throw E.dateFormat({ given: patch.plainDateString });
    next.date = patch.plainDateString;
    next.isDateFollowingMaterial = false;
  }
  if (patch.isDateFollowingMaterial) next.isDateFollowingMaterial = true;
  if (patch.place !== undefined) next.place = patch.place.trim();
  if (patch.timeZone !== undefined) {
    try {
      new Intl.DateTimeFormat("de", { timeZone: patch.timeZone });
    } catch {
      throw E.timeZoneUnknown({ given: patch.timeZone });
    }
    next.timeZone = patch.timeZone;
  }
  if (patch.diaryLookbackMinutes !== undefined) {
    const lookbackDurationMs = getLookbackDurationMs(patch.diaryLookbackMinutes);
    if (lookbackDurationMs === null) throw E.lookback();
    next.diaryLookbackMs = lookbackDurationMs;
  }
  if (patch.episodes !== undefined) next.episodes = patch.episodes;
  if (patch.extra !== undefined) {
    next.extra = Object.fromEntries(
      Object.entries(patch.extra)
        .map(([fieldName, fieldValue]) => [fieldName.trim(), fieldValue.trim()] as const)
        .filter(([fieldName]) => fieldName),
    );
  }
  if (patch.dataset !== undefined) next.dataset = cleanDataset(patch.dataset);
  const dateChangeDays = next.date ? (countDaysBetween(before.date, next.date) ?? 0) : 0;
  store.transaction(() => {
    store.updateSession(sessionId, next);
    moveTypedTimesByDays(store, listTypedTimes(store, sessionId), dateChangeDays);
    // Last, so a date that follows the material again starts from the times as they now are.
    updateSessionDateFromMaterial(store, sessionId);
  });
}
