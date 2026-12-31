/**
 * Anchors by hand and suggested ones: “this point in A is the same moment as this point in B”, refining an anchor and
 * accepting suggestions, one or several at once. Without Electron, so it can be tested directly.
 *
 * Belongs to the “Abgleichen” (sync) step: `ipc/sync.ts` registers these functions as undo steps. Functions that change
 * one anchor return the session id so the caller can build the new view (`handleSessionChange`).
 */
import type { Id, ProjectStore } from "@feldspur/core";
import { PRECISION_UNCERTAINTY_MS, type AnchorInput } from "../../shared/api/index.ts";
import { defineErrors, type ErrorsOf, defineInputError, defineStateError } from "@feldspur/core/errors";
import { parseMediaPosition } from "./typed-times.ts";

/** A suggestion as weighed by the bulk acceptance. */
export interface ProposalPick {
  id: Id;
  /** null = source without a device; then the suggestion counts on its own. */
  deviceId: Id | null;
  confidence: number | null;
}

const E = defineErrors("main/anchors", {
  anchorSameSource: defineInputError(),
  anchorOtherSession: defineStateError(),
  diaryTimeFromNote: defineStateError(),
  positionPastEndOf: defineInputError<{ label: string }>(),
});
/** Errors from this module; their texts live in `apps/desktop/src/renderer/errors/texts/`. */
export type AnchorsErrors = ErrorsOf<typeof E>;

/**
 * Accept several suggestions at once: per device the most confident one, after which all further suggestions for these
 * devices are settled. Returns the number of accepted suggestions.
 */
export function confirmAnchors(store: ProjectStore, sessionId: Id, anchorIds: Id[]): number {
  const pickedAnchorIds = findProposalsToConfirm(store, sessionId, anchorIds);
  store.transaction(() => {
    const syncedDeviceIds = new Set<Id>();
    for (const anchorId of pickedAnchorIds) {
      store.confirmAnchor(anchorId);
      const deviceId = store.getSource(store.getAnchor(anchorId).b.sourceId).deviceId;
      if (deviceId) syncedDeviceIds.add(deviceId);
    }
    for (const otherAnchor of store.listAnchors(sessionId)) {
      const deviceId = otherAnchor.proposed ? store.getSource(otherAnchor.b.sourceId).deviceId : null;
      if (deviceId && syncedDeviceIds.has(deviceId)) store.deleteAnchor(otherAnchor.id);
    }
  });
  return pickedAnchorIds.length;
}

/** “This point in A is the same moment as this point in B.” */
export function addManualAnchor(store: ProjectStore, input: AnchorInput): Id {
  return store.addAnchor(toManualAnchor(store, input)).sessionId;
}

/**
 * Replace an anchor or suggestion with a finely adjusted one. If it was a suggestion, the remaining suggestions for the
 * same device are settled, as when accepting. The anchor stays the same one in the same place among the others
 * (`ProjectStore.updateAnchor`), so a clock that followed it still does.
 */
export function replaceAnchor(store: ProjectStore, anchorId: Id, input: AnchorInput): Id {
  const replacedAnchor = store.getAnchor(anchorId);
  return store.transaction(() => {
    const manualAnchor = toManualAnchor(store, input);
    store.updateAnchor({ ...manualAnchor, id: anchorId });
    const { sessionId } = manualAnchor;
    if (replacedAnchor.proposed) {
      const deviceId = store.getSource(replacedAnchor.b.sourceId).deviceId;
      for (const otherAnchor of store.listAnchors(sessionId)) {
        if (otherAnchor.proposed && deviceId && store.getSource(otherAnchor.b.sourceId).deviceId === deviceId)
          store.deleteAnchor(otherAnchor.id);
      }
    }
    return sessionId;
  });
}

/**
 * Per device only the suggestion with the highest confidence; the others are settled with it. On a tie, the first one
 * named wins. Devices in the order of the input.
 */
export function pickBestPerDevice(proposals: ProposalPick[]): Id[] {
  const bestByDeviceId = new Map<Id, ProposalPick>();
  for (const proposal of proposals) {
    const deviceKey = proposal.deviceId ?? proposal.id;
    const bestSoFar = bestByDeviceId.get(deviceKey);
    if (!bestSoFar || (proposal.confidence ?? 0) > (bestSoFar.confidence ?? 0)) bestByDeviceId.set(deviceKey, proposal);
  }
  return [...bestByDeviceId.values()].map((proposal) => proposal.id);
}

/** Which of the named suggestions the bulk acceptance actually accepts (deleted ones drop out). */
export function findProposalsToConfirm(store: ProjectStore, sessionId: Id, anchorIds: Id[]): Id[] {
  const namedAnchorIds = new Set(anchorIds);
  const pendingProposals = store
    .listAnchors(sessionId)
    .filter((anchor) => anchor.proposed && namedAnchorIds.has(anchor.id));
  return pickBestPerDevice(
    pendingProposals.map((anchor) => ({
      id: anchor.id,
      deviceId: store.getSource(anchor.b.sourceId).deviceId ?? null,
      confidence: anchor.confidence,
    })),
  );
}

/** An anchor set by hand as it is stored, once both points are found to lie in files of the same session. */
function toManualAnchor(store: ProjectStore, input: AnchorInput) {
  if (input.aSourceId === input.bSourceId) throw E.anchorSameSource();
  const sourceA = store.getSource(input.aSourceId);
  const sourceB = store.getSource(input.bSourceId);
  if (sourceA.sessionId !== sourceB.sessionId) throw E.anchorOtherSession();
  const aAtMediaMs = parseMediaPosition(input.aAtMediaPosition);
  const bAtMediaMs = parseMediaPosition(input.bAtMediaPosition);
  for (const [source, atMediaMs] of [
    [sourceA, aAtMediaMs],
    [sourceB, bAtMediaMs],
  ] as const) {
    if (source.sourceKind === "diary") throw E.diaryTimeFromNote();
    if (source.durationMs !== null && atMediaMs > source.durationMs) throw E.positionPastEndOf({ label: source.label });
  }
  return {
    sessionId: sourceA.sessionId,
    kind: "manual",
    a: { sourceId: sourceA.id, atMediaMs: aAtMediaMs },
    b: { sourceId: sourceB.id, atMediaMs: bAtMediaMs },
    uncertaintyMs:
      input.uncertaintyMs !== undefined
        ? Math.max(1, Math.round(input.uncertaintyMs))
        : PRECISION_UNCERTAINTY_MS[input.precision],
    note: input.note.trim(),
  } as const;
}
