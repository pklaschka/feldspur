/**
 * Follow-up recordings: a recording that seamlessly continues another (a recorder that splits long recordings, GoPro
 * chapters). Set by hand via the menu on a file in the room “Material”, detected after collecting.
 *
 * Called from `ipc/sessions.ts`. On the timeline a follow-up recording begins where the one it continues ends
 * (`PlacementBasis` "follows" in `packages/core/src/resolve.ts`).
 */
import { getEffectivePlainDateTimeMs, type ProjectStore } from "@feldspur/core";
import { defineErrors, type ErrorsOf, defineStateError } from "@feldspur/core/errors";
import { toMilliseconds } from "@feldspur/core/time";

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

/** Up to this gap between end and next start, a file counts as a continuation. */
const FOLLOW_GAP_DURATION_MS = toMilliseconds({ seconds: 3 });

/**
 * Detect follow-up recordings after collecting: same device, same kind, and
 * (a) the metadata time of the next file lies at the end of the previous one, or
 * (b) GoPro chapters (GX01xxxx → GX02xxxx). Sets only where nothing is set yet.
 * Returns the number of newly chained files.
 */
export function linkFollowUps(store: ProjectStore, sessionId: string): number {
  const sources = store
    .listSources(sessionId)
    .filter(
      (sessionSource) => AV_KINDS.has(sessionSource.sourceKind) && sessionSource.deviceId && !sessionSource.mainImageId,
    );
  const evidence = store.listEvidence(sessionId);
  const devices = new Map(store.listDevices(sessionId).map((device) => [device.id, device]));
  const timeZone = store.getSession(sessionId).timeZone;
  const deviceOf = new Map(
    sources.map((recording) => [recording.id, recording.deviceId ? devices.get(recording.deviceId) : undefined]),
  );
  const findMetadataStart = (id: string) =>
    evidence
      .filter(
        (evidence) =>
          evidence.sourceId === id &&
          evidence.enabled &&
          (evidence.evidenceKind === "metadata" || evidence.evidenceKind === "filename"),
      )
      .sort((a, b) => a.uncertaintyMs - b.uncertaintyMs)
      .map((evidence) => getEffectivePlainDateTimeMs(evidence, deviceOf.get(id), timeZone) - evidence.atMediaMs)[0];
  const followed = new Set(sources.map((recording) => recording.continuesSourceId).filter(Boolean));
  let linked = 0;
  for (const candidate of sources) {
    if (candidate.continuesSourceId) continue;
    const peers = sources.filter(
      (peer) =>
        peer.id !== candidate.id && peer.deviceId === candidate.deviceId && peer.sourceKind === candidate.sourceKind,
    );
    const previous =
      peers.find((peer) => guessNextGoproChapter(peer.fileName) === candidate.fileName.toUpperCase()) ??
      peers.find((peer) => {
        const peerStartPlainDateTimeMs = findMetadataStart(peer.id);
        const candidateStartPlainDateTimeMs = findMetadataStart(candidate.id);
        if (
          peerStartPlainDateTimeMs === undefined ||
          candidateStartPlainDateTimeMs === undefined ||
          peer.durationMs === null
        )
          return false;
        return (
          Math.abs(peerStartPlainDateTimeMs + peer.durationMs - candidateStartPlainDateTimeMs) <= FOLLOW_GAP_DURATION_MS
        );
      });
    if (!previous || followed.has(previous.id) || previous.continuesSourceId === candidate.id) continue;
    store.updateSource(candidate.id, { continuesSourceId: previous.id });
    followed.add(previous.id);
    linked++;
  }
  return linked;
}

/** GoPro chapters: GX010123.MP4 → GX020123.MP4 (also GH/GL). */
function guessNextGoproChapter(fileName: string): string | null {
  const match = /^(G[HXL])(\d{2})(\d{4})(\.\w+)$/i.exec(fileName);
  if (!match) return null;
  const next = Number(match[2]) + 1;
  if (next > 99) return null;
  return `${match[1]}${String(next).padStart(2, "0")}${match[3]}${match[4]}`.toUpperCase();
}
