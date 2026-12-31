/**
 * Move files from one session to another: for material that was collected into the wrong session, or that belongs
 * to a day of its own. Called from `ipc/sessions.ts` (channel `sources:to-session`).
 *
 * A file takes along what hangs on it alone: time evidence, transcript, notes. What ties it to files that stay is
 * cut: anchors between the two sides, the link to a follow-up recording, frames of diary entries on moved pages.
 * Devices belong to one session, so the target gets a device of its own with the same name, person and settings;
 * a device that already matches there (same `matchKey`) takes the files instead.
 */
import { contextKey, type Device, type FieldSession, type Id, type ProjectStore, type Source } from "@feldspur/core";
import { defineErrors, type ErrorsOf, defineInputError, defineStateError } from "@feldspur/core/errors";
import { countDaysBetween } from "@feldspur/core/time";
import { dropRefsTo } from "./context.ts";
import { changeWithDateFromMaterial, updateSessionDateFromMaterial } from "../time-evidence/material-date.ts";
import { getSessionOfSources } from "../material/sources.ts";
import { listTimeEvidencesWithUnknownDate, moveTypedTimesByDays } from "../time-evidence/typed-time-moves.ts";

/** Where moved files go: a session id, or `{ newTitle }` for a new session that is created for them. */
export type SessionTarget = string | { newTitle: string };

const E = defineErrors("main/session-move", {
  sameSession: defineStateError(),
  titleMissing: defineInputError(),
  alreadyThere: defineStateError<{ fileName: string }>(),
});
/** Errors from this module; their texts live in `apps/desktop/src/renderer/errors/texts/`. */
export type SessionMoveErrors = ErrorsOf<typeof E>;

/**
 * Move files into another session, or into a new one made for them.
 *
 * @param target A session id, or `{ newTitle }`: the new session follows its material, so it gets the day of the
 *   earliest recording.
 * @returns `from`: the session the files were in; `to`: the one they are in now.
 * @throws `main/session-move.alreadyThere` if the target already holds one of the files (same checksum).
 */
export function moveSourcesToSession(
  store: ProjectStore,
  sourceIds: readonly string[],
  target: SessionTarget,
): { fromSessionId: string; toSessionId: string } {
  const fromSessionId = getSessionOfSources(store, sourceIds);
  return store.transaction(() => {
    const sessionSources = store.listSources(fromSessionId);
    const sources = getChosenWithPageImages(sessionSources, sourceIds);
    const movedIds = new Set(sources.map((source) => source.id));
    const toSessionId = findOrCreateTargetSession(store, fromSessionId, target);
    const duplicate = sources.find((source) => store.findSourceBySha(toSessionId, source.sha256));
    if (duplicate) throw E.alreadyThere({ fileName: duplicate.fileName });
    const fromSession = store.getSession(fromSessionId);
    const toSession = store.getSession(toSessionId);
    // Either side may lose or gain its earliest recording.
    changeWithDateFromMaterial(store, toSessionId, () => {
      cutTiesToStayingFiles(store, fromSessionId, toSessionId, sessionSources, movedIds);
      const targetDeviceIds = new Map<string, string>();
      for (const source of sources) {
        const device = source.deviceId ? store.getDevice(source.deviceId) : null;
        if (device && !targetDeviceIds.has(device.id))
          targetDeviceIds.set(device.id, findOrCreateDeviceIn(store, toSessionId, device));
        store.rehomeSource(source.id, toSessionId, device ? targetDeviceIds.get(device.id)! : null);
      }
      const movedDiaryEntryIds = moveDiaryEntries(store, fromSessionId, toSessionId, movedIds);
      moveTimesWithUnknownDateToTargetDate(store, fromSession, toSession, movedIds, movedDiaryEntryIds);
      dropRefsTo(store, fromSessionId, [
        ...sources.map((source) => contextKey.source(source.id)),
        ...movedDiaryEntryIds.map((diaryEntryId) => contextKey.diaryEntry(diaryEntryId)),
      ]);
      dropRefsTo(
        store,
        toSessionId,
        sessionSources
          .filter((sessionSource) => !movedIds.has(sessionSource.id))
          .map((sessionSource) => contextKey.source(sessionSource.id)),
      );
      for (const id of targetDeviceIds.keys()) store.deleteDeviceIfEmpty(id);
    });
    updateSessionDateFromMaterial(store, fromSessionId);
    return { fromSessionId, toSessionId };
  });
}

/** The chosen files plus what cannot stay without them: the further images of chosen pages. */
function getChosenWithPageImages(sessionSources: readonly Source[], sourceIds: readonly string[]): Source[] {
  const chosenIds = new Set(sourceIds);
  return sessionSources.filter(
    (source) => chosenIds.has(source.id) || (source.mainImageId !== null && chosenIds.has(source.mainImageId)),
  );
}

/**
 * The target session: the existing one, or a new one that takes place and time zone from where the files were. A new
 * one follows its material (`updateSessionDateFromMaterial`, once the files are in it); until then it has the day of
 * the session the files come from.
 */
function findOrCreateTargetSession(store: ProjectStore, fromId: string, target: SessionTarget): string {
  if (typeof target === "string") {
    if (target === fromId) throw E.sameSession();
    return store.getSession(target).id;
  }
  const title = target.newTitle.trim();
  if (!title) throw E.titleMissing();
  const { date, place, timeZone, diaryLookbackMs } = store.getSession(fromId);
  return store.addSession({
    title,
    date,
    place,
    timeZone,
    diaryLookbackMs,
    extra: {},
    isDateFollowingMaterial: true,
    isDateUnknown: true,
  }).id;
}

/**
 * The device in the target session that stands for `device`: one that already matches, else a copy. A copy is never
 * the reference clock (the target keeps its own) and then starts without a known offset.
 */
function findOrCreateDeviceIn(store: ProjectStore, sessionId: string, device: Device): string {
  const matching = store
    .listDevices(sessionId)
    .find((candidate) => candidate.matchKey !== "" && candidate.matchKey === device.matchKey);
  if (matching) return matching.id;
  const { id: _id, sessionId: _from, isReference, ...rest } = device;
  const referenceClockFields = isReference
    ? { clockOffsetMs: 0, clockOffsetUncertaintyMs: 0, offsetBasis: "unknown" as const }
    : {};
  return store.addDevice({ ...rest, ...referenceClockFields, sessionId }).id;
}

/** Cuts what ties moved files to files that stay: follow-up links and anchors; anchors on one side move along. */
function cutTiesToStayingFiles(
  store: ProjectStore,
  fromId: string,
  toId: string,
  sessionSources: readonly Source[],
  movedIds: ReadonlySet<string>,
) {
  for (const source of sessionSources) {
    if (source.continuesSourceId && movedIds.has(source.id) !== movedIds.has(source.continuesSourceId)) {
      store.updateSource(source.id, { continuesSourceId: null });
    }
    if (source.mainImageId && movedIds.has(source.id) && !movedIds.has(source.mainImageId))
      store.updateSource(source.id, { mainImageId: null });
  }
  for (const anchor of store.listAnchors(fromId)) {
    const movedSides = [anchor.a.sourceId, anchor.b.sourceId].filter((id) => movedIds.has(id)).length;
    if (movedSides === 2) store.rehomeAnchor(anchor.id, toId);
    else if (movedSides === 1) store.deleteAnchor(anchor.id);
  }
}

/**
 * Times typed while nobody knew the date of the session they come from (`TimeEvidence.isDateUnknown`) lie on that
 * session's stand-in day: they move to the day the target has. There their date stays unknown unless the target's
 * material says the date. If the date of the session they come from was set by hand, they were meant on that day and
 * keep it.
 *
 * @param movedDiaryEntryIds The entries that moved along, already in the target.
 */
function moveTimesWithUnknownDateToTargetDate(
  store: ProjectStore,
  fromSession: FieldSession,
  toSession: FieldSession,
  movedIds: ReadonlySet<Id>,
  movedDiaryEntryIds: readonly Id[],
): void {
  const evidence = listTimeEvidencesWithUnknownDate(store, toSession.id).filter(({ sourceId }) =>
    movedIds.has(sourceId),
  );
  if (fromSession.isDateUnknown) {
    moveTypedTimesByDays(
      store,
      { evidence, diaryEntries: movedDiaryEntryIds.map((diaryEntryId) => store.getDiaryEntry(diaryEntryId)) },
      countDaysBetween(fromSession.date, toSession.date) ?? 0,
    );
  }
  const isTargetDateKnownByMaterial = toSession.isDateFollowingMaterial && !toSession.isDateUnknown;
  if (fromSession.isDateUnknown && !isTargetDateKnownByMaterial) return;
  for (const { id } of evidence) store.setTimeEvidenceDateUnknown(id, false);
}

/**
 * Diary entries follow their pages: an entry whose frames all lie on moved pages moves, one with frames on both
 * sides keeps those that stay. Entries without a scan stay.
 *
 * @returns The entries that moved.
 */
function moveDiaryEntries(store: ProjectStore, fromId: string, toId: string, movedIds: ReadonlySet<string>): Id[] {
  const movedDiaryEntryIds: Id[] = [];
  for (const diaryEntry of store.listDiaryEntries(fromId)) {
    const staying = diaryEntry.frames.filter((frame) => !movedIds.has(frame.sourceId));
    if (staying.length === diaryEntry.frames.length) continue;
    if (staying.length > 0) {
      store.updateDiaryEntry(diaryEntry.id, { frames: staying });
      continue;
    }
    store.rehomeDiaryEntry(diaryEntry.id, toId);
    movedDiaryEntryIds.push(diaryEntry.id);
  }
  return movedDiaryEntryIds;
}
