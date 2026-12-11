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
import { sessionOf } from "./sources.ts";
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
function withParts(all: readonly Source[], sourceIds: readonly string[]): Source[] {
  const chosen = new Set(sourceIds);
  return all.filter((source) => chosen.has(source.id) || (source.partOf !== null && chosen.has(source.partOf)));
}

/** The calendar day the earliest of the files lies on; the day of `fallback` if none has a time yet. */
function dayOf(store: ProjectStore, sessionId: string, moved: ReadonlySet<string>, fallback: string): string {
  const starts = buildSessionView(store, sessionId).rows.flatMap((row) =>
    moved.has(row.id) && row.startMs !== null ? [row.startMs] : [],
  );
  return starts.length > 0 ? formatLocal(Math.min(...starts)).slice(0, 10) : fallback;
}

/** The target session: the existing one, or a new one that takes place and time zone from where the files were. */
function targetSession(store: ProjectStore, fromId: string, moved: ReadonlySet<string>, target: SessionTarget): string {
  if (typeof target === "string") {
    if (target === fromId) throw E.sameSession();
    return store.getSession(target).id;
  }
  const title = target.newTitle.trim();
  if (!title) throw E.titleMissing();
  const from = store.getSession(fromId);
  const date = dayOf(store, fromId, moved, from.date);
  // Kept only if the day is real: a time far off (a clock at 1970) must not make the session impossible to create.
  const safe = Number.isFinite(dayStartMs(date)) ? date : from.date;
  const { place, timeZone, diaryLookbackMs } = from;
  return store.addSession({ title, date: safe, place, timeZone, diaryLookbackMs, extra: {} }).id;
}

/**
 * The device in the target session that stands for `device`: one that already matches, else a copy. A copy is never
 * the reference clock (the target keeps its own) and then starts without a known offset.
 */
function deviceIn(store: ProjectStore, sessionId: string, device: Device): string {
  const there = store.listDevices(sessionId).find((d) => d.matchKey !== "" && d.matchKey === device.matchKey);
  if (there) return there.id;
  const { id: _id, sessionId: _from, isReference, ...rest } = device;
  const referenceClockFields = isReference
    ? { clockOffsetMs: 0, clockOffsetUncertaintyMs: 0, offsetBasis: "unknown" as const }
    : {};
  return store.addDevice({ ...rest, ...referenceClockFields, sessionId }).id;
}

/** Cuts what ties moved files to files that stay: follow-up links and anchors; anchors on one side move along. */
function cutTies(
  store: ProjectStore,
  fromId: string,
  toId: string,
  all: readonly Source[],
  moved: ReadonlySet<string>,
) {
  for (const source of all) {
    if (source.follows && moved.has(source.id) !== moved.has(source.follows)) {
      store.updateSource(source.id, { follows: null });
    }
    if (source.partOf && moved.has(source.id) && !moved.has(source.partOf))
      store.updateSource(source.id, { partOf: null });
  }
  for (const anchor of store.listAnchors(fromId)) {
    const sides = [anchor.a.sourceId, anchor.b.sourceId].filter((id) => moved.has(id)).length;
    if (sides === 2) store.rehomeAnchor(anchor.id, toId);
    else if (sides === 1) store.deleteAnchor(anchor.id);
  }
}

/**
 * Diary entries follow their pages: an entry whose frames all lie on moved pages moves, one with frames on both
 * sides keeps those that stay. Entries without a scan stay.
 *
 * @returns Context keys of the entries that moved.
 */
function moveEntries(store: ProjectStore, fromId: string, toId: string, moved: ReadonlySet<string>): string[] {
  const gone: string[] = [];
  for (const entry of store.listDiaryEntries(fromId)) {
    const staying = entry.regions.filter((region) => !moved.has(region.sourceId));
    if (staying.length === entry.regions.length) continue;
    if (staying.length > 0) {
      store.updateDiaryEntry(entry.id, { regions: staying });
      continue;
    }
    store.rehomeDiaryEntry(entry.id, toId);
    gone.push(contextKey.entry(entry.id));
  }
  return gone;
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
): { from: string; to: string } {
  const from = sessionOf(store, sourceIds);
  return store.transaction(() => {
    const all = store.listSources(from);
    const sources = withParts(all, sourceIds);
    const moved = new Set(sources.map((source) => source.id));
    const to = targetSession(store, from, moved, target);
    const twice = sources.find((source) => store.findSourceBySha(to, source.sha256));
    if (twice) throw E.alreadyThere({ fileName: twice.fileName });
    cutTies(store, from, to, all, moved);
    const devices = new Map<string, string>();
    for (const source of sources) {
      const device = source.deviceId ? store.getDevice(source.deviceId) : null;
      if (device && !devices.has(device.id)) devices.set(device.id, deviceIn(store, to, device));
      store.rehomeSource(source.id, to, device ? devices.get(device.id)! : null);
    }
    const entries = moveEntries(store, from, to, moved);
    dropRefsTo(store, from, [...sources.map((source) => contextKey.source(source.id)), ...entries]);
    dropRefsTo(
      store,
      to,
      all.filter((x) => !moved.has(x.id)).map((x) => contextKey.source(x.id)),
    );
    for (const id of devices.keys()) store.deleteDeviceIfEmpty(id);
    return { from, to };
  });
}
