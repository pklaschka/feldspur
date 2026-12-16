/**
 * Anchors by hand and suggested ones: “this point in A is the same moment as this point in B”, refining an anchor and
 * accepting suggestions, one or several at once. Without Electron, so it can be tested directly.
 *
 * Belongs to the “Abgleichen” (sync) step: `ipc/sync.ts` registers these functions as undo steps. Functions that change
 * one anchor return the session id so the caller can build the new view (`handleSessionChange`).
 */
import type { Id, ProjectStore } from "@feldspur/core";
import { PRECISION_MS, type AnchorInput } from "../shared/api.ts";
import { defineErrors, type ErrorsOf, input, state } from "@feldspur/core/errors";
import { parseMediaPos } from "./typed-times.ts";

const E = defineErrors("main/anchors", {
  anchorSameSource: input(),
  anchorOtherSession: state(),
  diaryTimeFromNote: state(),
  positionPastEndOf: input<{ label: string }>(),
});
/** Errors from this module; their texts live in `apps/desktop/src/renderer/errors/texts/`. */
export type AnchorsErrors = ErrorsOf<typeof E>;

/** “This point in A is the same moment as this point in B.” */
export function addManualAnchor(store: ProjectStore, input: AnchorInput): Id {
  if (input.aSourceId === input.bSourceId) throw E.anchorSameSource();
  const sourceA = store.getSource(input.aSourceId);
  const sourceB = store.getSource(input.bSourceId);
  if (sourceA.sessionId !== sourceB.sessionId) throw E.anchorOtherSession();
  for (const [source, position] of [
    [sourceA, input.aAt],
    [sourceB, input.bAt],
  ] as const) {
    if (source.kind === "diary") throw E.diaryTimeFromNote();
    const atMediaMs = parseMediaPos(position);
    if (source.durationMs !== null && atMediaMs > source.durationMs) throw E.positionPastEndOf({ label: source.label });
  }
  store.addAnchor({
    sessionId: sourceA.sessionId,
    kind: "manual",
    a: { sourceId: sourceA.id, atMediaMs: parseMediaPos(input.aAt) },
    b: { sourceId: sourceB.id, atMediaMs: parseMediaPos(input.bAt) },
    uncertaintyMs:
      input.uncertaintyMs !== undefined ? Math.max(1, Math.round(input.uncertaintyMs)) : PRECISION_MS[input.precision],
    note: input.note.trim(),
  });
  return sourceA.sessionId;
}

/**
 * Replace an anchor or suggestion with a finely adjusted one. If it was a suggestion, the remaining suggestions for the
 * same device are settled, as when accepting.
 */
export function replaceAnchor(store: ProjectStore, anchorId: Id, input: AnchorInput): Id {
  const old = store.getAnchor(anchorId);
  return store.transaction(() => {
    store.deleteAnchor(anchorId);
    const sessionId = addManualAnchor(store, input);
    if (old.proposed) {
      const device = store.getSource(old.b.sourceId).deviceId;
      for (const other of store.listAnchors(sessionId)) {
        if (other.proposed && device && store.getSource(other.b.sourceId).deviceId === device)
          store.deleteAnchor(other.id);
      }
    }
    return sessionId;
  });
}

/** A suggestion as weighed by the bulk acceptance. */
export interface ProposalPick {
  id: Id;
  /** null = source without a device; then the suggestion counts on its own. */
  deviceId: Id | null;
  confidence: number | null;
}

/**
 * Per device only the suggestion with the highest confidence; the others are settled with it. On a tie, the first one
 * named wins. Devices in the order of the input.
 */
export function pickBestPerDevice(proposals: ProposalPick[]): Id[] {
  const best = new Map<Id, ProposalPick>();
  for (const proposal of proposals) {
    const key = proposal.deviceId ?? proposal.id;
    const bestSoFar = best.get(key);
    if (!bestSoFar || (proposal.confidence ?? 0) > (bestSoFar.confidence ?? 0)) best.set(key, proposal);
  }
  return [...best.values()].map((proposal) => proposal.id);
}

/** Which of the named suggestions the bulk acceptance actually accepts (deleted ones drop out). */
export function findProposalsToConfirm(store: ProjectStore, sessionId: Id, anchorIds: Id[]): Id[] {
  const wanted = new Set(anchorIds);
  const pendingProposals = store.listAnchors(sessionId).filter((anchor) => anchor.proposed && wanted.has(anchor.id));
  return pickBestPerDevice(
    pendingProposals.map((anchor) => ({
      id: anchor.id,
      deviceId: store.getSource(anchor.b.sourceId).deviceId ?? null,
      confidence: anchor.confidence,
    })),
  );
}

/**
 * Accept several suggestions at once: per device the most confident one, after which all further suggestions for these
 * devices are settled. Returns the number of accepted suggestions.
 */
export function confirmAnchors(store: ProjectStore, sessionId: Id, anchorIds: Id[]): number {
  const picked = findProposalsToConfirm(store, sessionId, anchorIds);
  store.transaction(() => {
    const devices = new Set<Id>();
    for (const id of picked) {
      store.confirmAnchor(id);
      const device = store.getSource(store.getAnchor(id).b.sourceId).deviceId;
      if (device) devices.add(device);
    }
    for (const other of store.listAnchors(sessionId)) {
      const device = other.proposed ? store.getSource(other.b.sourceId).deviceId : null;
      if (device && devices.has(device)) store.deleteAnchor(other.id);
    }
  });
  return picked.length;
}
