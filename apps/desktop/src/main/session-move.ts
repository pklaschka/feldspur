/**
 * Move files from one session to another: for material that was collected into the wrong session, or that belongs
 * to a day of its own. Called from `ipc/sessions.ts` (channel `sources:to-session`).
 *
 * A file takes along what hangs on it alone: time evidence, transcript, notes. What ties it to files that stay is
 * cut: anchors between the two sides, the link to a follow-up recording, frames of diary entries on moved pages.
 * Devices belong to one session, so the target gets a device of its own with the same name, person and settings;
 * a device that already matches there (same `matchKey`) takes the files instead.
 */
import { contextKey, type Device, type ProjectStore, type Source } from "@feldspur/core";
import { defineErrors, type ErrorsOf, input, state } from "@feldspur/core/errors";
import { isPlainDateString, toPlainDateString } from "@feldspur/core/time";
import { dropRefsTo } from "./context.ts";
import { getSessionOfSources } from "./sources.ts";
import { getSessionView } from "./view.ts";

const E = defineErrors("main/session-move", {
  sameSession: state(),
  titleMissing: input(),
  alreadyThere: state<{ fileName: string }>(),
});
/** Errors from this module; their texts live in `apps/desktop/src/renderer/errors/texts/`. */
export type SessionMoveErrors = ErrorsOf<typeof E>;

/** Where moved files go: a session id, or `{ newTitle }` for a new session that is created for them. */
export type SessionTarget = string | { newTitle: string };

/** The chosen files plus what cannot stay without them: the further images of chosen pages. */
function getChosenWithPageImages(sessionSources: readonly Source[], sourceIds: readonly string[]): Source[] {
  const chosenIds = new Set(sourceIds);
  return sessionSources.filter(
    (source) => chosenIds.has(source.id) || (source.partOf !== null && chosenIds.has(source.partOf)),
  );
}

/** The calendar day the earliest of the files lies on; the day of `fallback` if none has a time yet. */
function findEarliestDay(
  store: ProjectStore,
  sessionId: string,
  movedIds: ReadonlySet<string>,
  fallback: string,
): string {
  const starts = getSessionView(store, sessionId).sources.flatMap((source) =>
    movedIds.has(source.id) && source.startPlainDateTimeMs !== null ? [source.startPlainDateTimeMs] : [],
  );
  return starts.length > 0 ? toPlainDateString(Math.min(...starts)) : fallback;
}

/** The target session: the existing one, or a new one that takes place and time zone from where the files were. */
function findOrCreateTargetSession(
  store: ProjectStore,
  fromId: string,
  movedIds: ReadonlySet<string>,
  target: SessionTarget,
): string {
  if (typeof target === "string") {
    if (target === fromId) throw E.sameSession();
    return store.getSession(target).id;
  }
  const title = target.newTitle.trim();
  if (!title) throw E.titleMissing();
  const fromSession = store.getSession(fromId);
  const date = findEarliestDay(store, fromId, movedIds, fromSession.date);
  // Kept only if the day is real: a time far off (a clock at 1970) must not make the session impossible to create.
  const validDate = isPlainDateString(date) ? date : fromSession.date;
  const { place, timeZone, diaryLookbackMs } = fromSession;
  return store.addSession({ title, date: validDate, place, timeZone, diaryLookbackMs, extra: {} }).id;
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
    if (source.partOf && movedIds.has(source.id) && !movedIds.has(source.partOf))
      store.updateSource(source.id, { partOf: null });
  }
  for (const anchor of store.listAnchors(fromId)) {
    const movedSides = [anchor.a.sourceId, anchor.b.sourceId].filter((id) => movedIds.has(id)).length;
    if (movedSides === 2) store.rehomeAnchor(anchor.id, toId);
    else if (movedSides === 1) store.deleteAnchor(anchor.id);
  }
}

/**
 * Diary entries follow their pages: an entry whose frames all lie on moved pages moves, one with frames on both
 * sides keeps those that stay. Entries without a scan stay.
 *
 * @returns Context keys of the entries that moved.
 */
function moveDiaryEntries(store: ProjectStore, fromId: string, toId: string, movedIds: ReadonlySet<string>): string[] {
  const movedEntryKeys: string[] = [];
  for (const entry of store.listDiaryEntries(fromId)) {
    const staying = entry.regions.filter((region) => !movedIds.has(region.sourceId));
    if (staying.length === entry.regions.length) continue;
    if (staying.length > 0) {
      store.updateDiaryEntry(entry.id, { regions: staying });
      continue;
    }
    store.rehomeDiaryEntry(entry.id, toId);
    movedEntryKeys.push(contextKey.entry(entry.id));
  }
  return movedEntryKeys;
}

/**
 * Move files into another session, or into a new one made for them.
 *
 * @param target A session id, or `{ newTitle }`: the new session gets the day of the earliest file.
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
    const toSessionId = findOrCreateTargetSession(store, fromSessionId, movedIds, target);
    const duplicate = sources.find((source) => store.findSourceBySha(toSessionId, source.sha256));
    if (duplicate) throw E.alreadyThere({ fileName: duplicate.fileName });
    cutTiesToStayingFiles(store, fromSessionId, toSessionId, sessionSources, movedIds);
    const targetDeviceIds = new Map<string, string>();
    for (const source of sources) {
      const device = source.deviceId ? store.getDevice(source.deviceId) : null;
      if (device && !targetDeviceIds.has(device.id))
        targetDeviceIds.set(device.id, findOrCreateDeviceIn(store, toSessionId, device));
      store.rehomeSource(source.id, toSessionId, device ? targetDeviceIds.get(device.id)! : null);
    }
    const movedEntryKeys = moveDiaryEntries(store, fromSessionId, toSessionId, movedIds);
    dropRefsTo(store, fromSessionId, [...sources.map((source) => contextKey.source(source.id)), ...movedEntryKeys]);
    dropRefsTo(
      store,
      toSessionId,
      sessionSources
        .filter((sessionSource) => !movedIds.has(sessionSource.id))
        .map((sessionSource) => contextKey.source(sessionSource.id)),
    );
    for (const id of targetDeviceIds.keys()) store.deleteDeviceIfEmpty(id);
    return { fromSessionId, toSessionId };
  });
}
