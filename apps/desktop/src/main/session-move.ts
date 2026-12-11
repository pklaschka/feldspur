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
import { dayStartMs, formatLocal } from "@feldspur/core/time";
import { dropRefsTo } from "./context.ts";
import { sessionOfSources } from "./sources.ts";
import { buildSessionView } from "./view.ts";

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
function withPageImages(sessionSources: readonly Source[], sourceIds: readonly string[]): Source[] {
  const chosenIds = new Set(sourceIds);
  return sessionSources.filter(
    (source) => chosenIds.has(source.id) || (source.partOf !== null && chosenIds.has(source.partOf)),
  );
}

/** The calendar day the earliest of the files lies on; the day of `fallback` if none has a time yet. */
function earliestDayOf(s: ProjectStore, sessionId: string, movedIds: ReadonlySet<string>, fallback: string): string {
  const starts = buildSessionView(s, sessionId).rows.flatMap((row) =>
    movedIds.has(row.id) && row.startMs !== null ? [row.startMs] : [],
  );
  return starts.length > 0 ? formatLocal(Math.min(...starts)).slice(0, 10) : fallback;
}

/** The target session: the existing one, or a new one that takes place and time zone from where the files were. */
function findOrCreateTargetSession(
  s: ProjectStore,
  fromId: string,
  movedIds: ReadonlySet<string>,
  target: SessionTarget,
): string {
  if (typeof target === "string") {
    if (target === fromId) throw E.sameSession();
    return s.getSession(target).id;
  }
  const title = target.newTitle.trim();
  if (!title) throw E.titleMissing();
  const fromSession = s.getSession(fromId);
  const date = earliestDayOf(s, fromId, movedIds, fromSession.date);
  // Kept only if the day is real: a time far off (a clock at 1970) must not make the session impossible to create.
  const validDate = Number.isFinite(dayStartMs(date)) ? date : fromSession.date;
  const { place, timeZone, diaryLookbackMs } = fromSession;
  return s.addSession({ title, date: validDate, place, timeZone, diaryLookbackMs, extra: {} }).id;
}

/**
 * The device in the target session that stands for `device`: one that already matches, else a copy. A copy is never
 * the reference clock (the target keeps its own) and then starts without a known offset.
 */
function findOrCreateDeviceIn(s: ProjectStore, sessionId: string, device: Device): string {
  const matching = s.listDevices(sessionId).find((d) => d.matchKey !== "" && d.matchKey === device.matchKey);
  if (matching) return matching.id;
  const { id: _id, sessionId: _from, isReference, ...rest } = device;
  const referenceClockFields = isReference
    ? { clockOffsetMs: 0, clockOffsetUncertaintyMs: 0, offsetBasis: "unknown" as const }
    : {};
  return s.addDevice({ ...rest, ...referenceClockFields, sessionId }).id;
}

/** Cuts what ties moved files to files that stay: follow-up links and anchors; anchors on one side move along. */
function cutTiesToStayingFiles(
  s: ProjectStore,
  fromId: string,
  toId: string,
  sessionSources: readonly Source[],
  movedIds: ReadonlySet<string>,
) {
  for (const source of sessionSources) {
    if (source.follows && movedIds.has(source.id) !== movedIds.has(source.follows)) {
      s.updateSource(source.id, { follows: null });
    }
    if (source.partOf && movedIds.has(source.id) && !movedIds.has(source.partOf))
      s.updateSource(source.id, { partOf: null });
  }
  for (const anchor of s.listAnchors(fromId)) {
    const movedSides = [anchor.a.sourceId, anchor.b.sourceId].filter((id) => movedIds.has(id)).length;
    if (movedSides === 2) s.rehomeAnchor(anchor.id, toId);
    else if (movedSides === 1) s.deleteAnchor(anchor.id);
  }
}

/**
 * Diary entries follow their pages: an entry whose frames all lie on moved pages moves, one with frames on both
 * sides keeps those that stay. Entries without a scan stay.
 *
 * @returns Context keys of the entries that moved.
 */
function moveDiaryEntries(s: ProjectStore, fromId: string, toId: string, movedIds: ReadonlySet<string>): string[] {
  const movedEntryKeys: string[] = [];
  for (const entry of s.listDiaryEntries(fromId)) {
    const staying = entry.regions.filter((region) => !movedIds.has(region.sourceId));
    if (staying.length === entry.regions.length) continue;
    if (staying.length > 0) {
      s.updateDiaryEntry(entry.id, { regions: staying });
      continue;
    }
    s.rehomeDiaryEntry(entry.id, toId);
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
  s: ProjectStore,
  sourceIds: readonly string[],
  target: SessionTarget,
): { fromSessionId: string; toSessionId: string } {
  const fromSessionId = sessionOfSources(s, sourceIds);
  return s.transaction(() => {
    const sessionSources = s.listSources(fromSessionId);
    const sources = withPageImages(sessionSources, sourceIds);
    const movedIds = new Set(sources.map((source) => source.id));
    const toSessionId = findOrCreateTargetSession(s, fromSessionId, movedIds, target);
    const duplicate = sources.find((source) => s.findSourceBySha(toSessionId, source.sha256));
    if (duplicate) throw E.alreadyThere({ fileName: duplicate.fileName });
    cutTiesToStayingFiles(s, fromSessionId, toSessionId, sessionSources, movedIds);
    const targetDeviceIds = new Map<string, string>();
    for (const source of sources) {
      const device = source.deviceId ? s.getDevice(source.deviceId) : null;
      if (device && !targetDeviceIds.has(device.id))
        targetDeviceIds.set(device.id, findOrCreateDeviceIn(s, toSessionId, device));
      s.rehomeSource(source.id, toSessionId, device ? targetDeviceIds.get(device.id)! : null);
    }
    const movedEntryKeys = moveDiaryEntries(s, fromSessionId, toSessionId, movedIds);
    dropRefsTo(s, fromSessionId, [...sources.map((source) => contextKey.source(source.id)), ...movedEntryKeys]);
    dropRefsTo(
      s,
      toSessionId,
      sessionSources.filter((x) => !movedIds.has(x.id)).map((x) => contextKey.source(x.id)),
    );
    for (const id of targetDeviceIds.keys()) s.deleteDeviceIfEmpty(id);
    return { fromSessionId, toSessionId };
  });
}
