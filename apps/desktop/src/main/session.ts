/**
 * Edit session details (title, date, place, time zone …) afterwards. Called from `ipc/sessions.ts` (`session:update`),
 * operated in `src/renderer/project/SessionDetails.tsx`. Without Electron, so it can be tested directly.
 */
import type { ProjectStore, TimeEvidence } from "@feldspur/core";
import { addDays, countDaysBetween, isPlainDateString } from "@feldspur/core/time";
import { cleanDataset } from "@feldspur/media";
import type { SessionPatch } from "../shared/api.ts";
import { getLookbackDurationMs } from "./lookback.ts";
import { defineErrors, type ErrorsOf, input } from "@feldspur/core/errors";

const E = defineErrors("main/session", {
  titleEmpty: input(),
  dateFormat: input<{ given: string }>(),
  timeZoneUnknown: input<{ given: string }>(),
  lookback: input(),
});
/** Errors from this module; their texts live in `apps/desktop/src/renderer/errors/texts/`. */
export type SessionErrors = ErrorsOf<typeof E>;

/**
 * Does this evidence's time depend on the session date? Times set by hand and announced times yes; a check only if it
 * followed one of those. A checked position from metadata or file name stays on the file's day.
 */
function followsSessionDate(evidence: TimeEvidence): boolean {
  if (evidence.kind === "manual" || evidence.kind === "spoken") return true;
  const basis = evidence.kind === "checked" ? evidence.decision?.basisKind : undefined;
  return basis === "manual" || basis === "spoken";
}

/**
 * Change title, date, place, time zone, default lookback, episodes and extra fields. If the date moves, all times
 * entered by hand (manual time evidence, announced times, noted-at times in the diary) move with it, because they were
 * meant as times of day on that day. Times from metadata and file names stay as they are, even if their position was
 * checked.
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
  }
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
    if (!dateChangeDays) return;
    for (const evidence of store.listEvidence(sessionId)) {
      if (!followsSessionDate(evidence)) continue;
      store.updateEvidenceTime(evidence.id, addDays(evidence.plainDateTimeMs, dateChangeDays));
    }
    for (const diaryEntry of store.listDiaryEntries(sessionId)) {
      if (diaryEntry.notedAtPlainDateTimeMs !== null)
        store.updateDiaryEntry(diaryEntry.id, {
          notedAtPlainDateTimeMs: addDays(diaryEntry.notedAtPlainDateTimeMs, dateChangeDays),
        });
    }
  });
}
