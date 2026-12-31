/**
 * Decisions on a file's place: confirming it as it stands (“prüfen”, check), deciding which time evidence holds when
 * evidence conflicts, for one file or several at once, and withdrawing confirmations. Each is stored as evidence of
 * kind “checked” with the state at the time of the decision (`Decision`) and a German sentence for the companion log.
 * Without Electron, so it can be tested directly.
 *
 * `ipc/sync.ts` and `ipc/device-clock.ts` register these functions as undo steps; they return the session id so the
 * caller can build the new view (`handleSessionChange`).
 */
import {
  formatDuration,
  resolveTimeline,
  toPlainTimeString,
  type Decision,
  type Id,
  type Placement,
  type ProjectStore,
} from "@feldspur/core";
import type { DecideInput, DecideManyInput } from "../../shared/api/index.ts";
import { getNowIso, toMilliseconds, type PlainDateTimeMs } from "@feldspur/core/time";
import {
  defineErrors,
  type ErrorsOf,
  defineInputError,
  defineMissingError,
  defineStateError,
} from "@feldspur/core/errors";
import { formatEvidenceKindHolds, getEvidenceKindName, getEvidenceKindVerb } from "./evidence-kind-text.ts";

const E = defineErrors("main/decisions", {
  diaryTimeFromNote: defineStateError(),
  timeFromMainImage: defineStateError(),
  notOnTimeline: defineStateError(),
  placementChanged: defineStateError(),
  evidenceNotOfSource: defineMissingError(),
  noSources: defineInputError(),
});
/** Errors from this module; their texts live in `apps/desktop/src/renderer/errors/texts/`. */
export type DecisionsErrors = ErrorsOf<typeof E>;

/** Differences up to this size are rounding and stay out of the sentence of a decision. */
const ROUNDING_TOLERANCE_MS = toMilliseconds({ minutes: 1 });

/**
 * Remove confirmations of all sources of a device; the positions then follow the evidence again. Returns the session.
 */
export function clearDeviceChecks(store: ProjectStore, deviceId: Id): Id {
  const device = store.getDevice(deviceId);
  const deviceSourceIds = new Set(
    store
      .listSources(device.sessionId)
      .filter((source) => source.deviceId === deviceId)
      .map((source) => source.id),
  );
  store.transaction(() => {
    for (const evidence of store.listEvidence(device.sessionId))
      if (evidence.evidenceKind === "checked" && deviceSourceIds.has(evidence.sourceId))
        store.deleteEvidence(evidence.id);
  });
  return device.sessionId;
}

/** Remove confirmations (“geprüft”, checked) of a source; at most one applies per source. */
export function dropChecks(store: ProjectStore, sessionId: Id, sourceId: Id): void {
  for (const evidence of store.listEvidence(sessionId))
    if (evidence.sourceId === sourceId && evidence.evidenceKind === "checked") store.deleteEvidence(evidence.id);
}

/**
 * Confirm an uncertain position (“prüfen”, check) as it currently stands on the timeline. The position is recorded as
 * evidence of its own; deleting it withdraws the confirmation. `startPlainDateTimeMs` is the position the researcher
 * saw. If it has moved in the meantime, nothing is confirmed.
 */
export function confirmPlacement(store: ProjectStore, sourceId: Id, startPlainDateTimeMs: number): Id {
  return decidePlacement(store, {
    sourceId,
    evidenceId: null,
    expectedStartPlainDateTimeMs: startPlainDateTimeMs,
    reason: "",
  });
}

/**
 * Deliberately decide which time applies when time evidence conflicts (or confirm an uncertain position). Creates
 * “geprüft” (checked) evidence at the start of the chosen evidence, with its precision, a readable sentence and the
 * state at the time of the decision. An earlier decision for the same source is replaced.
 */
export function decidePlacement(store: ProjectStore, input: DecideInput): Id {
  const source = store.getSource(input.sourceId);
  if (source.sourceKind === "diary") throw E.diaryTimeFromNote();
  if (source.mainImageId) throw E.timeFromMainImage();
  const session = store.getSession(source.sessionId);
  const currentPlacement = resolveTimeline(store.loadResolveInput(session.id)).placements.get(source.id);
  if (!currentPlacement) throw E.notOnTimeline();
  if (currentPlacement.startPlainDateTimeMs !== input.expectedStartPlainDateTimeMs) throw E.placementChanged();
  const chosenComparison = input.evidenceId
    ? currentPlacement.comparison.find((comparison) => comparison.evidenceId === input.evidenceId)
    : currentPlacement.comparison.find((comparison) => comparison.verdict === "chosen");
  if (input.evidenceId && !chosenComparison) throw E.evidenceNotOfSource();
  const startPlainDateTimeMs = chosenComparison?.startPlainDateTimeMs ?? currentPlacement.startPlainDateTimeMs;
  const uncertaintyMs = chosenComparison?.uncertaintyMs ?? currentPlacement.uncertaintyMs;
  // An earlier decision does not count as evidence of its own: the comparison is with what it displaced.
  const seen = currentPlacement.comparison
    .filter((comparison) => comparison.evidenceKind !== "checked" && comparison.enabled)
    .map((comparison) => ({
      id: comparison.evidenceId,
      evidenceKind: comparison.evidenceKind,
      differenceMs: comparison.startPlainDateTimeMs - startPlainDateTimeMs,
    }));
  // The kind of the chosen evidence; for an earlier decision, that of the evidence it followed.
  const { basis } = currentPlacement;
  const priorDecision = basis.kind === "checked" ? store.getEvidence(basis.evidenceId!).decision : null;
  const followsPriorDecision = chosenComparison?.evidenceKind === "checked";
  const placementBasisKind = followsPriorDecision
    ? (priorDecision?.placementBasisKind ?? "checked")
    : (chosenComparison?.evidenceKind ?? basis.kind);
  const placementBasisId = followsPriorDecision
    ? (priorDecision?.placementBasisId ?? null)
    : (chosenComparison?.evidenceId ?? null);
  const decision: Decision = {
    at: getNowIso(),
    placementBasisId,
    placementBasisKind,
    reason: input.reason.trim(),
    seen,
  };
  // The evidence itself says it even where the session's date is set by hand and the place no longer does.
  const isDateUnknown =
    store
      .listEvidence(session.id)
      .find((evidence) => evidence.id === (chosenComparison?.evidenceId ?? basis.evidenceId))?.isDateUnknown ??
    currentPlacement.isDateUnknown;
  const sentence = formatDecisionSentence(currentPlacement, decision, startPlainDateTimeMs);
  dropChecks(store, session.id, source.id);
  store.addEvidence({
    sourceId: source.id,
    evidenceKind: "checked",
    clock: "reference",
    atMediaMs: 0,
    plainDateTimeMs: startPlainDateTimeMs,
    isDateUnknown,
    uncertaintyMs,
    detail: sentence,
    raw: toPlainTimeString(startPlainDateTimeMs),
    decision,
  });
  return session.id;
}

/**
 * The same decision for several sources (e.g. all files of a camera): for each source, the enabled evidence of kind
 * `kind` applies. Sources without such evidence remain unchanged. Returns the session id.
 */
export function decideMany(store: ProjectStore, input: DecideManyInput): Id {
  let sessionId: Id | null = null;
  for (const sourceId of input.sourceIds) {
    const source = store.getSource(sourceId);
    sessionId = source.sessionId;
    const placement = resolveTimeline(store.loadResolveInput(source.sessionId)).placements.get(sourceId);
    const comparison = placement?.comparison.find(
      (candidate) => candidate.evidenceKind === input.evidenceKind && candidate.enabled,
    );
    if (!placement || !comparison) continue;
    decidePlacement(store, {
      sourceId,
      evidenceId: comparison.evidenceId,
      expectedStartPlainDateTimeMs: placement.startPlainDateTimeMs,
      reason: input.reason,
    });
  }
  if (!sessionId) throw E.noSources();
  return sessionId;
}

/**
 * The readable sentence stored with a decision (German, it goes into the companion log): with a conflict, which
 * evidence holds and which contradicts it; without one, that the position was checked.
 */
function formatDecisionSentence(
  currentPlacement: Placement,
  decision: Decision,
  startPlainDateTimeMs: PlainDateTimeMs,
): string {
  const { placementBasisId, placementBasisKind, reason, seen } = decision;
  const conflictingEvidenceIds = new Set(
    currentPlacement.comparison
      .filter((comparison) => comparison.verdict === "conflict" && comparison.enabled)
      .map((comparison) => comparison.evidenceId),
  );
  const hasConflict = conflictingEvidenceIds.size > 0 || currentPlacement.conflict.state !== "none";
  const reasonSentence = reason ? `Begründung: ${reason}` : "";
  if (!hasConflict) {
    const previousBasis = currentPlacement.basis.detail || currentPlacement.basis.kind;
    return [`Geprüft: Lage passt (vorher ${previousBasis})`, reasonSentence].filter(Boolean).join(". ");
  }
  // The sentence names the evidence that contradicts the chosen time (rounding stays out).
  const contradictingEvidence = seen.filter(
    (seenEvidence) =>
      seenEvidence.id !== placementBasisId &&
      (conflictingEvidenceIds.has(seenEvidence.id) || Math.abs(seenEvidence.differenceMs) > ROUNDING_TOLERANCE_MS),
  );
  return [
    `Entschieden: ${formatEvidenceKindHolds(placementBasisKind)} (${toPlainTimeString(startPlainDateTimeMs)}).`,
    ...contradictingEvidence.map((seenEvidence) => {
      const differs = getEvidenceKindVerb(seenEvidence.evidenceKind, "weicht", "weichen");
      const differenceText = formatDuration(seenEvidence.differenceMs, { sign: true });
      return `${getEvidenceKindName(seenEvidence.evidenceKind)} ${differs} ab (${differenceText}).`;
    }),
    reasonSentence,
  ]
    .filter(Boolean)
    .join(" ");
}
