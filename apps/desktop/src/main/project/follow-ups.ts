/**
 * Follow-up recordings: a recording that seamlessly continues another (a recorder that splits long recordings, GoPro
 * chapters). Set by hand in the room “Material”, for one file through its menu, for several through the bar of chosen
 * files; only GoPro chapters are linked automatically after collecting.
 *
 * Called from `ipc/sessions.ts`. On the timeline a follow-up recording begins where the one it continues ends
 * (`PlacementBasis` "follows" in `packages/core/src/resolve.ts`).
 */
import type { ProjectStore, Source } from "@feldspur/core";
import { defineErrors, type ErrorsOf, defineStateError } from "@feldspur/core/errors";
import { getSessionOfSources } from "../material/index.ts";

const E = defineErrors("main/follow-ups", {
  recordingsOtherSessions: defineStateError(),
  onlyAvFollow: defineStateError(),
  lengthUnknown: defineStateError<{ label: string }>(),
  followCycle: defineStateError(),
  alreadyFollowed: defineStateError<{ taken: string; prev: string }>(),
});
/** Errors from this module; their texts live in `apps/desktop/src/renderer/errors/texts/`. */
export type FollowUpsErrors = ErrorsOf<typeof E>;

/** Kinds of source that can continue one another. */
const AV_KINDS = new Set(["audio", "video"]);

/**
 * Link GoPro chapters after collecting: the camera itself splits a long recording into numbered files (GX01xxxx →
 * GX02xxxx). Nothing else is linked automatically: a recording started by hand right after another is no follow-up.
 *
 * @param addedSourceIds The files that were just collected. Chapters that were there before stay as they are, so a
 *   link someone removed does not come back.
 * @returns How many files now continue another one.
 */
export function linkGoProChapters(store: ProjectStore, sessionId: string, addedSourceIds: ReadonlySet<string>): number {
  const recordings = store
    .listSources(sessionId)
    .filter((source) => AV_KINDS.has(source.sourceKind) && source.deviceId);
  const continuedSourceIds = new Set(recordings.map((recording) => recording.continuesSourceId).filter(Boolean));
  let linkedCount = 0;
  for (const chapter of recordings) {
    if (chapter.continuesSourceId) continue;
    const previousChapter = recordings.find(
      (recording) =>
        recording.deviceId === chapter.deviceId &&
        recording.sourceKind === chapter.sourceKind &&
        guessNextGoProChapter(recording.fileName) === chapter.fileName.toUpperCase(),
    );
    if (!previousChapter || continuedSourceIds.has(previousChapter.id)) continue;
    if (!addedSourceIds.has(chapter.id) && !addedSourceIds.has(previousChapter.id)) continue;
    store.updateSource(chapter.id, { continuesSourceId: previousChapter.id });
    continuedSourceIds.add(previousChapter.id);
    linkedCount++;
  }
  return linkedCount;
}

/**
 * Chain recordings: each continues the one before it in `sourceIdsInOrder`. What the chain was linked to outside stays
 * with it: the recording that came before the first one still does, and one that continued a recording of the chain
 * continues its last one.
 *
 * @returns The session id.
 * @throws `alreadyFollowed` if two other recordings would have to continue the last one; nothing is changed then.
 */
export function chainRecordings(store: ProjectStore, sourceIdsInOrder: readonly string[]): string {
  const sessionId = getSessionOfSources(store, sourceIdsInOrder);
  const sourceById = new Map(store.listSources(sessionId).map((source) => [source.id, source]));
  const chain = [...new Set(sourceIdsInOrder)].map((sourceId) => sourceById.get(sourceId)!);
  if (chain.some((recording) => !AV_KINDS.has(recording.sourceKind))) throw E.onlyAvFollow();
  const chainedIds = new Set(chain.map((recording) => recording.id));
  const [firstRecording, lastRecording] = [chain[0]!, chain.at(-1)!];
  const [follower, secondFollower] = [...sourceById.values()].filter(
    ({ id, continuesSourceId }) => continuesSourceId && chainedIds.has(continuesSourceId) && !chainedIds.has(id),
  );
  if (secondFollower) {
    const followedLabel = sourceById.get(secondFollower.continuesSourceId!)!.label;
    throw E.alreadyFollowed({ taken: secondFollower.label, prev: followedLabel });
  }
  const continuedRecordings = follower ? chain : chain.slice(0, -1);
  const recordingWithoutLength = continuedRecordings.find((recording) => recording.durationMs === null);
  if (recordingWithoutLength) throw E.lengthUnknown({ label: recordingWithoutLength.label });
  const sourceIdBeforeChain = findSourceIdBeforeChain(sourceById, firstRecording.id, chainedIds);
  store.transaction(() => {
    for (const [position, recording] of chain.entries()) {
      const previousSourceId = position === 0 ? sourceIdBeforeChain : chain[position - 1]!.id;
      store.updateSource(recording.id, { continuesSourceId: previousSourceId });
    }
    if (follower) store.updateSource(follower.id, { continuesSourceId: lastRecording.id });
  });
  return sessionId;
}

/**
 * Separate recordings of a chain from each other: each that comes after another of them no longer continues anything.
 * Links to recordings that are not in `sourceIds` stay, except where such a recording is between two of them.
 *
 * @returns The session id.
 */
export function separateRecordings(store: ProjectStore, sourceIds: readonly string[]): string {
  const sessionId = getSessionOfSources(store, sourceIds);
  const sourceById = new Map(store.listSources(sessionId).map((source) => [source.id, source]));
  const separatedIds = new Set(sourceIds);
  const laterIds = [...separatedIds].filter((sourceId) =>
    getContinuedSourceIds(sourceById, sourceId).some((continuedSourceId) => separatedIds.has(continuedSourceId)),
  );
  store.transaction(() => {
    for (const sourceId of laterIds) store.updateSource(sourceId, { continuesSourceId: null });
  });
  return sessionId;
}

/** Set a follow-up recording: sourceId seamlessly continues prevId (null = detach). */
export function setFollows(store: ProjectStore, sourceId: string, prevId: string | null): string {
  const source = store.getSource(sourceId);
  if (prevId === null) {
    store.updateSource(sourceId, { continuesSourceId: null });
    return source.sessionId;
  }
  const previous = store.getSource(prevId);
  if (previous.sessionId !== source.sessionId) throw E.recordingsOtherSessions();
  if (!AV_KINDS.has(source.sourceKind) || !AV_KINDS.has(previous.sourceKind)) {
    throw E.onlyAvFollow();
  }
  if (previous.durationMs === null) throw E.lengthUnknown({ label: previous.label });
  // No cycles: prev must not (indirectly) follow sourceId.
  const byId = new Map(store.listSources(source.sessionId).map((sessionSource) => [sessionSource.id, sessionSource]));
  for (
    let current: string | null = prevId, steps = 0;
    current && steps < byId.size + 1;
    current = byId.get(current)?.continuesSourceId ?? null, steps++
  ) {
    if (current === sourceId) throw E.followCycle();
  }
  const taken = [...byId.values()].find(
    (sessionSource) => sessionSource.continuesSourceId === prevId && sessionSource.id !== sourceId,
  );
  if (taken) throw E.alreadyFollowed({ taken: taken.label, prev: previous.label });
  store.updateSource(sourceId, { continuesSourceId: prevId });
  return source.sessionId;
}

/**
 * The recording the first one of a new chain continues: the one it continues already. Where that one continues a
 * recording of the chain itself, it is the next one before all of them, so no circle can arise.
 */
function findSourceIdBeforeChain(
  sourceById: ReadonlyMap<string, Source>,
  firstSourceId: string,
  chainedIds: ReadonlySet<string>,
): string | null {
  const continuedSourceIds = getContinuedSourceIds(sourceById, firstSourceId);
  const earliestChainedIndex = continuedSourceIds.findLastIndex((sourceId) => chainedIds.has(sourceId));
  return continuedSourceIds[earliestChainedIndex + 1] ?? null;
}

/** The recordings a recording continues, directly or through others, the nearest first. */
function getContinuedSourceIds(sourceById: ReadonlyMap<string, Source>, sourceId: string): string[] {
  const continuedSourceIds: string[] = [];
  let continuedSourceId = sourceById.get(sourceId)?.continuesSourceId;
  // A project file with a circle in it must not hang the app.
  while (continuedSourceId && !continuedSourceIds.includes(continuedSourceId)) {
    continuedSourceIds.push(continuedSourceId);
    continuedSourceId = sourceById.get(continuedSourceId)?.continuesSourceId;
  }
  return continuedSourceIds;
}

/**
 * The name of the next chapter of a GoPro recording (also GH and GL), `null` for any other file.
 *
 * @example guessNextGoProChapter("GX010123.MP4") // "GX020123.MP4"
 * @example guessNextGoProChapter("gh090123.mp4") // "GH100123.MP4"
 * @example guessNextGoProChapter("GX990123.MP4") // null
 * @example guessNextGoProChapter("C0001.MP4") // null
 */
function guessNextGoProChapter(fileName: string): string | null {
  const match = /^(G[HXL])(\d{2})(\d{4})(\.\w+)$/i.exec(fileName);
  if (!match) return null;
  const next = Number(match[2]) + 1;
  if (next > 99) return null;
  return `${match[1]}${String(next).padStart(2, "0")}${match[3]}${match[4]}`.toUpperCase();
}
