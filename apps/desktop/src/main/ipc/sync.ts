/**
 * IPC calls for syncing: analysing audio tracks, anchors (`SyncAnchor`), time evidence (`TimeEvidence`),
 * position and volume. The calls for device clocks are in `device-clock.ts`.
 *
 * Counterparts in the UI (`apps/desktop/src/renderer/`): the room “Zeitachse” (`rooms/timeline/`): suggestions and
 * anchors, fine alignment (`AnchorRefinementFlow.tsx`) and the sidebar for a file (`FileInspector.tsx`), which also
 * resolves conflicts; times by hand also in the room “Material” (`files/TimeEntry.tsx`). The rules live in
 * `../session/edits.ts`, `../time-evidence/decisions.ts` and `../time-evidence/anchors.ts`; a position is never stored here, only evidence and anchors from
 * which `packages/core/src/resolve.ts` recomputes it.
 */
import type { ProjectStore, VolumeSetting } from "@feldspur/core";
import { analyzeSession, measureMissingVolumeLevels, measureSource, refineAlignment } from "@feldspur/media";
import { handle } from "./handle.ts";
import { getCurrentAnalysisRun, reportAnalysisRun } from "../analysis-run.ts";
import {
  IPC,
  type AutomaticAlignmentRequest,
  type AnchorInput,
  type DecideInput,
  type DecideManyInput,
  type TimeEvidenceInput,
  type VolumeLevelsMeasurement,
} from "../../shared/api.ts";
import {
  addTimeEvidence,
  findDeviceSyncedByTimeEvidence,
  removeEvidence,
  setVolumeSetting,
  toggleEvidence,
} from "../session/edits.ts";
import { confirmPlacement, decideMany, decidePlacement } from "../time-evidence/decisions.ts";
import { addManualAnchor, confirmAnchors, findProposalsToConfirm, replaceAnchor } from "../time-evidence/anchors.ts";
import { getSessionView } from "../view/view.ts";
import { findUnreachableSourcesForAnalysis } from "../project/originals.ts";
import {
  getMainWindow,
  runningAnalyses,
  runningVolumeMeasurements,
  requireStore,
  requireStillOpen,
  runWhileOpen,
} from "../state.ts";
import { NOTIFYING_STEP, ROOM_ANNOUNCED_STEP } from "../../shared/steps.ts";
import { handleSessionChange } from "./undoable.ts";
import { formatEvidenceKindHolds, getEvidenceKindName } from "../time-evidence/evidence-kind-text.ts";
import { defineBusyError, defineErrors, type ErrorsOf, defineOutsideError, toWire } from "@feldspur/core/errors";

const E = defineErrors("main/ipc/sync", {
  analysisRunning: defineBusyError(),
  sourcesNotAnalyzed: defineOutsideError<{ count: number; total: number }>(),
  volumeLevelsNotMeasured: defineOutsideError<{ count: number; total: number }>(),
  volumeLevelsMeasuring: defineBusyError(),
});
/** Errors from this module; their texts live in `apps/desktop/src/renderer/errors/texts/`. */
export type SyncIpcErrors = ErrorsOf<typeof E>;

/** Registers the calls for syncing, one group after the other. */
export function registerSyncIpc(): void {
  registerAnalysisIpc();
  registerAnchorIpc();
  registerPlacementIpc();
  registerFineAlignmentAndVolumeIpc();
}

/**
 * Analysing the audio tracks (“Vorschläge aus den Tonspuren suchen”). Like collecting, not an undo step: envelopes and
 * anchor suggestions are created automatically.
 */
function registerAnalysisIpc(): void {
  handle(IPC.getAnalysisRun, () => getCurrentAnalysisRun());
  handle(IPC.cancelAnalyze, (_event, sessionId: string) => {
    runningAnalyses.get(sessionId)?.abort();
    reportAnalysisRun((now) => (now.sessionId === sessionId ? { ...now, cancelling: true } : now));
  });
  handle(IPC.analyze, async (_event, sessionId: string) => {
    const store = requireStore();
    // One at a time, for all sessions: the UI shows one analysis.
    if (runningAnalyses.size > 0) throw E.analysisRunning();
    if (runningVolumeMeasurements.size > 0) throw E.volumeLevelsMeasuring();
    const controller = new AbortController();
    runningAnalyses.set(sessionId, controller);
    reportAnalysisRun({ sessionId, done: 0, total: 0, fileName: "", cancelling: false });
    let analysis;
    try {
      analysis = await analyzeSession(store, sessionId, {
        abortSignal: controller.signal,
        skip: findUnreachableSourcesForAnalysis(store, sessionId),
        onProgress: (done, total, fileName) => reportAnalysisRun((now) => ({ ...now, done, total, fileName })),
      });
    } catch (error) {
      if (!controller.signal.aborted) throw error;
      // A switched project stops the analysis too; then the UI is told of that.
      requireStillOpen(store);
      // Cancelled: audio tracks already analysed stay stored and are skipped next time.
      return {
        sessionView: getSessionView(store, sessionId),
        analyzed: 0,
        failed: null,
        anchorSearchIssue: null,
        cancelled: true,
      };
    } finally {
      runningAnalyses.delete(sessionId);
      reportAnalysisRun(null);
    }
    return {
      sessionView: getSessionView(requireStillOpen(store), sessionId),
      analyzed: analysis.analyzed,
      anchorSearchIssue: analysis.anchorSearchIssue,
      // One aggregate error for all audio tracks that were not analysed; the analysis itself is finished anyway.
      failed: analysis.failed.length
        ? toWire(
            E.sourcesNotAnalyzed(
              { count: analysis.failed.length, total: analysis.total },
              { errors: analysis.failed.map((failure) => failure.error) },
            ),
          )
        : null,
    };
  });
}

/** Anchors: accept or discard suggestions from the analysis. */
function registerAnchorIpc(): void {
  handleSessionChange(IPC.confirmAnchor, getProposalConfirmedLabel, (store, anchorId: string) => {
    const anchor = store.getAnchor(anchorId);
    store.confirmAnchor(anchorId);
    // Further suggestions for the same device are thereby settled: its clock is now synced.
    const deviceId = store.getSource(anchor.b.sourceId).deviceId;
    for (const otherAnchor of store.listAnchors(anchor.sessionId)) {
      if (otherAnchor.proposed && deviceId && store.getSource(otherAnchor.b.sourceId).deviceId === deviceId)
        store.deleteAnchor(otherAnchor.id);
    }
    return anchor.sessionId;
  });
  handleSessionChange(
    IPC.confirmAnchors,
    (store, sessionId: string, anchorIds: string[]) => {
      const confirmedIds = findProposalsToConfirm(store, sessionId, anchorIds);
      const [onlyId] = confirmedIds;
      return confirmedIds.length === 1 && onlyId !== undefined
        ? getProposalConfirmedLabel(store, onlyId)
        : `${NOTIFYING_STEP.proposalsConfirmed}: ${confirmedIds.length}`;
    },
    (store, sessionId: string, anchorIds: string[]) => {
      confirmAnchors(store, sessionId, anchorIds);
      return sessionId;
    },
  );

  handleSessionChange(IPC.removeAnchor, NOTIFYING_STEP.anchorRemoved, (store, anchorId: string) => {
    const anchor = store.getAnchor(anchorId);
    store.deleteAnchor(anchorId);
    return anchor.sessionId;
  });
}

/**
 * The label of the step that accepts a suggestion: its name, and after a colon the device whose clock is synced by
 * it (“Vorschlag übernommen: Handy Testperson A”), so the message with “Rückgängig” says which one it was.
 */
function getProposalConfirmedLabel(store: ProjectStore, anchorId: string): string {
  const deviceId = store.getSource(store.getAnchor(anchorId).b.sourceId).deviceId;
  return deviceId
    ? `${NOTIFYING_STEP.proposalConfirmed}: ${store.getDevice(deviceId).label}`
    : NOTIFYING_STEP.proposalConfirmed;
}

/** Position and time evidence of a source: confirm, resolve conflicts, enter a time of day, toggle evidence. */
function registerPlacementIpc(): void {
  handleSessionChange(
    IPC.confirmPlacement,
    (store, sourceId: string, _startPlainDateTimeMs: number) =>
      `${NOTIFYING_STEP.placementConfirmed}: ${store.getSource(sourceId).label}`,
    (store, sourceId: string, startPlainDateTimeMs: number) => confirmPlacement(store, sourceId, startPlainDateTimeMs),
  );
  handleSessionChange(IPC.decidePlacement, getConflictDecidedLabel, (store, decideInput: DecideInput) =>
    decidePlacement(store, decideInput),
  );
  handleSessionChange(
    IPC.decideMany,
    (store, decideManyInput: DecideManyInput) => {
      const firstSource = decideManyInput.sourceIds[0] ? store.getSource(decideManyInput.sourceIds[0]) : null;
      const ofDevice = firstSource?.deviceId ? ` von ${store.getDevice(firstSource.deviceId).label}` : "";
      const holdsText = formatEvidenceKindHolds(decideManyInput.evidenceKind);
      return `${NOTIFYING_STEP.conflictsDecided}: ${decideManyInput.sourceIds.length} Dateien${ofDevice}, ${holdsText}`;
    },
    (store, decideManyInput: DecideManyInput) => decideMany(store, decideManyInput),
  );
  handleSessionChange(
    IPC.addTimeEvidence,
    ROOM_ANNOUNCED_STEP.timeEntered,
    (store, timeEvidenceInput: TimeEvidenceInput) => addTimeEvidence(store, timeEvidenceInput),
  );

  handleSessionChange(
    IPC.setEvidenceEnabled,
    (store, evidenceId: string, enabled: boolean) => {
      const evidenceLabels = getEvidenceLabel(store, evidenceId);
      return `Zeitbeleg ${enabled ? "eingeschaltet" : "abgeschaltet"}: ${evidenceLabels.source}, ${evidenceLabels.evidenceKindName}`;
    },
    (store, evidenceId: string, enabled: boolean) => toggleEvidence(store, evidenceId, enabled),
  );

  handleSessionChange(IPC.removeEvidence, getEvidenceRemovedLabel, (store, evidenceId: string) =>
    removeEvidence(store, evidenceId),
  );
}

/**
 * The label of the step that deletes a time evidence (“Zeitbeleg gelöscht: F-003, 11:05”) or withdraws a decision. It
 * names the device whose clock had been set by the evidence (“Zeitbeleg gelöscht: F-003, 11:05, Uhr von Kamera”); what
 * follows from that is said by the UI (`useDeleteTimeEvidenceFunction`). Steps from before carry a sentence there and
 * are shown as stored.
 */
function getEvidenceRemovedLabel(store: ProjectStore, evidenceId: string): string {
  const evidence = store.getEvidence(evidenceId);
  const sourceLabel = store.getSource(evidence.sourceId).label;
  if (evidence.evidenceKind === "checked") return `${NOTIFYING_STEP.decisionWithdrawn}: ${sourceLabel}`;
  const syncedDevice = findDeviceSyncedByTimeEvidence(store, evidence);
  const syncedClock = syncedDevice ? `, Uhr von ${syncedDevice.label}` : "";
  return `${NOTIFYING_STEP.timeEvidenceDeleted}: ${sourceLabel}, ${evidence.raw}${syncedClock}`;
}

/** “F-003, file name” for labels in the history. */
function getEvidenceLabel(store: ProjectStore, evidenceId: string): { source: string; evidenceKindName: string } {
  const evidence = store.getEvidence(evidenceId);
  return {
    source: store.getSource(evidence.sourceId).label,
    evidenceKindName: getEvidenceKindName(evidence.evidenceKind),
  };
}

/**
 * The label of the step that decides a conflict: the file and which evidence holds (“Lage passt” when the place as it
 * is holds), and whether it was decided before.
 */
function getConflictDecidedLabel(store: ProjectStore, decideInput: DecideInput): string {
  const source = store.getSource(decideInput.sourceId);
  const chosenEvidence = decideInput.evidenceId ? store.getEvidence(decideInput.evidenceId) : null;
  const holdsText = chosenEvidence
    ? formatEvidenceKindHolds(
        chosenEvidence.evidenceKind === "checked"
          ? (chosenEvidence.decision?.placementBasisKind ?? "checked")
          : chosenEvidence.evidenceKind,
      )
    : "Lage passt";
  const isDecidedAgain = store
    .listEvidence(source.sessionId)
    .some((evidence) => evidence.sourceId === source.id && evidence.evidenceKind === "checked" && evidence.decision);
  const step = isDecidedAgain ? NOTIFYING_STEP.conflictDecidedAgain : NOTIFYING_STEP.conflictDecided;
  return `${step}: ${source.label}, ${holdsText}`;
}

/**
 * Anchors set by hand, fine alignment (“Einrasten”, snap, only reads and writes nothing) and the volume of a
 * recording.
 */
function registerFineAlignmentAndVolumeIpc(): void {
  handleSessionChange(IPC.addAnchor, NOTIFYING_STEP.anchorSet, (store, anchorInput: AnchorInput) =>
    addManualAnchor(store, anchorInput),
  );
  handleSessionChange(
    IPC.replaceAnchor,
    NOTIFYING_STEP.anchorChanged,
    (store, anchorId: string, anchorInput: AnchorInput) => replaceAnchor(store, anchorId, anchorInput),
  );
  handle(IPC.findAutomaticAlignment, (_event, automaticAlignmentRequest: AutomaticAlignmentRequest) => {
    const store = requireStore();
    return refineAlignment({
      aPath: store.getSource(automaticAlignmentRequest.aSourceId).originalPath,
      positionInAMediaMs: automaticAlignmentRequest.positionInAMediaMs,
      bPath: store.getSource(automaticAlignmentRequest.bSourceId).originalPath,
      positionInBMediaMs: automaticAlignmentRequest.positionInBMediaMs,
      searchDurationMs: automaticAlignmentRequest.searchDurationMs,
    });
  });
  // Volume. The measured volume level is an intermediate result and not an undo step.
  handleSessionChange(
    IPC.setVolumeSetting,
    "Lautstärke geändert",
    (store, sourceId: string, volumeSetting: VolumeSetting) => setVolumeSetting(store, sourceId, volumeSetting),
  );
  handle(IPC.measureVolumeLevel, async (_event, sourceId: string) => {
    const store = requireStore();
    await runWhileOpen(store, measureSource(store, sourceId));
    return getSessionView(store, store.getSource(sourceId).sessionId);
  });
  handle(IPC.measureVolumeLevels, async (_event, sessionId: string) => {
    const store = requireStore();
    // The analysis measures the same files; both at once would decode each twice.
    if (runningAnalyses.size > 0) throw E.analysisRunning();
    if (runningVolumeMeasurements.has(sessionId)) throw E.volumeLevelsMeasuring();
    const controller = new AbortController();
    runningVolumeMeasurements.set(sessionId, controller);
    const { total, errors } = await runWhileOpen(
      store,
      measureMissingVolumeLevels(store, sessionId, {
        abortSignal: controller.signal,
        onProgress: (done, total, fileName) => reportVolumeLevelsMeasurement({ sessionId, done, total, fileName }),
      }),
    ).finally(() => runningVolumeMeasurements.delete(sessionId));
    // One aggregate error for the files that could not be read; what was measured stays and comes with the view.
    const failed = errors.length
      ? toWire(E.volumeLevelsNotMeasured({ count: errors.length, total }, { errors }))
      : null;
    return { sessionView: getSessionView(store, sessionId), failed };
  });
}

/** Tells the window how far “Alle Dateien messen” has come (`onVolumeLevelsMeasurement`). */
function reportVolumeLevelsMeasurement(measurement: VolumeLevelsMeasurement): void {
  const contents = getMainWindow()?.webContents;
  if (contents && !contents.isDestroyed()) contents.send(IPC.volumeLevelsMeasurement, measurement);
}
