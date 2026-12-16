/**
 * IPC calls for syncing: analysing audio tracks, device clocks, anchors (`SyncAnchor`), time evidence (`TimeEvidence`),
 * position and volume.
 *
 * Counterparts in the UI (`apps/desktop/src/renderer/`): “Abgleichen” (sync) step (`Sync.tsx`), fine alignment
 * (`FineAlign.tsx`) and the sidebar for a source (`Inspector.tsx`, `inspector/`), which also resolves conflicts in
 * “Durchsehen” (review). The rules live in `../edits.ts`; a position is never stored here, only evidence and anchors
 * from which `packages/core/src/resolve.ts` recomputes it.
 */
import { existsSync } from "node:fs";
import type { ProjectStore, StampMeaning, VolumeSetting } from "@feldspur/core";
import {
  analyzeSession,
  applyReread,
  measureSource,
  refineAlignment,
  rereadChanges,
  rereadSource,
  type SourceFileMetadata,
} from "@feldspur/media";
import { handle } from "./handle.ts";
import { getCurrentAnalysisRun, reportAnalysisRun } from "../analysis-run.ts";
import { setDeviceDateShift, setDeviceOffsetByHand, setDeviceStampMeaning } from "../device-clock.ts";
import {
  IPC,
  type AlignRefineInput,
  type AnchorInput,
  type DecideManyInput,
  type FeldspurApi,
  type TimeEvidenceInput,
} from "../../shared/api.ts";
import {
  addManualAnchor,
  addTimeEvidence,
  clearDeviceChecks,
  confirmAnchors,
  confirmPlacement,
  decideMany,
  decidePlacement,
  findProposalsToConfirm,
  formatKindHolds,
  getKindName,
  type DecideInput,
  removeEvidence,
  replaceAnchor,
  setVolumeSetting,
  toggleEvidence,
} from "../edits.ts";
import { getSessionView } from "../view.ts";
import { findUnreachableSourcesForAnalysis } from "../originals.ts";
import { analyzing, getCurrentStore, requireStore, requireStillOpen, runWhileOpen } from "../state.ts";
import { NOTIFYING_STEP, ROOM_ANNOUNCED_STEP } from "../../shared/steps.ts";
import { handleSessionChange } from "./undoable.ts";
import { busy, defineErrors, type ErrorsOf, input, outside, state, toWire } from "@feldspur/core/errors";

const E = defineErrors("main/ipc/sync", {
  analysisRunning: busy(),
  projectSwitchedDuringAnalysis: state(),
  timeZoneUnknown: input<{ given: string }>(),
  sourcesNotAnalyzed: outside<{ count: number; total: number }>(),
});
/** Errors from this module; their texts live in `apps/desktop/src/renderer/errors/texts/`. */
export type SyncIpcErrors = ErrorsOf<typeof E>;

/** “F-003, file name” for labels in the history. */
function getEvidenceLabel(store: ProjectStore, evidenceId: string): { source: string; kind: string; checked: boolean } {
  const evidence = store.getEvidence(evidenceId);
  return {
    source: store.getSource(evidence.sourceId).label,
    kind: getKindName(evidence.kind),
    checked: evidence.kind === "checked",
  };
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

/** Registers the calls for syncing, one group after the other. */
export function registerSyncIpc(): void {
  registerAnalysisIpc();
  registerDeviceClockIpc();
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
    analyzing.get(sessionId)?.abort();
    reportAnalysisRun((now) => (now.sessionId === sessionId ? { ...now, cancelling: true } : now));
  });
  handle(IPC.analyze, async (_event, sessionId: string) => {
    const store = requireStore();
    // One at a time, for all sessions: the UI shows one analysis.
    if (analyzing.size > 0) throw E.analysisRunning();
    const controller = new AbortController();
    analyzing.set(sessionId, controller);
    reportAnalysisRun({ sessionId, done: 0, total: 0, fileName: "", cancelling: false });
    let analysis;
    try {
      analysis = await analyzeSession(store, sessionId, {
        signal: controller.signal,
        skip: findUnreachableSourcesForAnalysis(store, sessionId),
        onProgress: (done, total, fileName) => reportAnalysisRun((now) => ({ ...now, done, total, fileName })),
      });
    } catch (error) {
      if (!controller.signal.aborted) throw error;
      if (getCurrentStore() !== store) throw E.projectSwitchedDuringAnalysis();
      // Cancelled: audio tracks already analysed stay stored and are skipped next time.
      return { sessionView: getSessionView(store, sessionId), analyzed: 0, failed: null, cancelled: true };
    } finally {
      analyzing.delete(sessionId);
      reportAnalysisRun(null);
    }
    return {
      sessionView: getSessionView(requireStillOpen(store), sessionId),
      analyzed: analysis.analyzed,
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

/** Device clocks: reference clock, offset, time zone, reading the time evidence from the files anew. */
function registerDeviceClockIpc(): void {
  handleSessionChange(
    IPC.setReference,
    "Referenzuhr gewählt",
    (store, deviceId: string) => store.setReferenceDevice(deviceId).sessionId,
  );
  handleSessionChange(
    IPC.setDeviceOffset,
    "Uhrabweichung geändert",
    (store, deviceId: string, offsetMs: number | null, dateShiftDays?: number) =>
      setDeviceOffsetByHand(store, deviceId, offsetMs, dateShiftDays),
  );
  handleSessionChange(
    IPC.setDeviceDateShift,
    "Datum der Geräteuhr berichtigt",
    (store, deviceId: string, days: number) => setDeviceDateShift(store, deviceId, days),
  );
  handleSessionChange(
    IPC.setDeviceStampMeaning,
    "Lesart der Zeitstempel geändert",
    (store, deviceId: string, stampMeaning: StampMeaning) => setDeviceStampMeaning(store, deviceId, stampMeaning),
  );
  handleSessionChange(
    IPC.setDeviceTimeZone,
    "Zeitzone geändert",
    (store, deviceId: string, timeZone: string | null) =>
      store.updateDevice(deviceId, { timeZone: requireKnownTimeZone(timeZone) }).sessionId,
  );
  handleSessionChange(
    IPC.setDeviceUtc,
    (store, deviceId: string, utc: boolean) =>
      `Zeitstempel von ${store.getDevice(deviceId).label} als ${utc ? "UTC" : "Ortszeit"} gelesen`,
    (store, deviceId: string, utc: boolean) => store.updateDevice(deviceId, { timestampsAreUtc: utc }).sessionId,
  );
  handle(IPC.rereadDevice, (_event, deviceId: string) => rereadDevice(deviceId));
  handleSessionChange(
    IPC.clearDeviceChecks,
    (store, deviceId: string) => `${NOTIFYING_STEP.checksCleared}: ${store.getDevice(deviceId).label}`,
    (store, deviceId: string) => clearDeviceChecks(store, deviceId),
  );
}

/**
 * A time zone as typed, trimmed.
 *
 * @returns null for an empty one (the device's clock runs in the session's time zone).
 * @throws `timeZoneUnknown` for a name the system does not know.
 */
function requireKnownTimeZone(typedTimeZone: string | null): string | null {
  const timeZone = typedTimeZone?.trim() || null;
  if (!timeZone) return null;
  try {
    new Intl.DateTimeFormat("de", { timeZone });
  } catch {
    throw E.timeZoneUnknown({ given: timeZone });
  }
  return timeZone;
}

/**
 * Reads the time evidence of a device's files anew. First everything is read (takes time), then taken over in one
 * step, which can be undone; nothing is recorded if nothing changes.
 *
 * @returns The new view, how many evidence items changed, and the labels of the files that could not be read.
 */
async function rereadDevice(deviceId: string): ReturnType<FeldspurApi["rereadDevice"]> {
  const store = requireStore();
  const device = store.getDevice(deviceId);
  const sources = store.listSources(device.sessionId).filter((candidate) => candidate.deviceId === deviceId);
  const fileMetadataList: SourceFileMetadata[] = [];
  const missing: string[] = [];
  for (const source of sources) {
    if (!existsSync(source.originalPath)) {
      missing.push(source.label);
      continue;
    }
    try {
      fileMetadataList.push(await rereadSource(source));
    } catch {
      missing.push(source.label);
    }
  }
  requireStillOpen(store);
  // An empty step in the history helps nobody.
  const changed = rereadChanges(store, device.sessionId, fileMetadataList)
    ? store.history.record(`${NOTIFYING_STEP.evidenceReread}: ${device.label}`, () =>
        applyReread(store, device.sessionId, fileMetadataList),
      )
    : 0;
  return { sessionView: getSessionView(store, device.sessionId), changed, missing };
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
 * The label of the step that decides a conflict: the file and which evidence holds (“Lage passt” when the place as it
 * is holds), and whether it was decided before.
 */
function getConflictDecidedLabel(store: ProjectStore, decideInput: DecideInput): string {
  const source = store.getSource(decideInput.sourceId);
  const chosenEvidence = decideInput.evidenceId ? store.getEvidence(decideInput.evidenceId) : null;
  const holdsText = chosenEvidence
    ? formatKindHolds(
        chosenEvidence.kind === "checked" ? (chosenEvidence.decision?.basisKind ?? "checked") : chosenEvidence.kind,
      )
    : "Lage passt";
  const isDecidedAgain = store
    .listEvidence(source.sessionId)
    .some((evidence) => evidence.sourceId === source.id && evidence.kind === "checked" && evidence.decision);
  const step = isDecidedAgain ? NOTIFYING_STEP.conflictDecidedAgain : NOTIFYING_STEP.conflictDecided;
  return `${step}: ${source.label}, ${holdsText}`;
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
      const holdsText = formatKindHolds(decideManyInput.kind);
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
      return `Zeitbeleg ${enabled ? "eingeschaltet" : "abgeschaltet"}: ${evidenceLabels.source}, ${evidenceLabels.kind}`;
    },
    (store, evidenceId: string, enabled: boolean) => toggleEvidence(store, evidenceId, enabled),
  );

  handleSessionChange(
    IPC.removeEvidence,
    (store, evidenceId: string) => {
      const evidenceLabels = getEvidenceLabel(store, evidenceId);
      return evidenceLabels.checked
        ? `${NOTIFYING_STEP.decisionWithdrawn}: ${evidenceLabels.source}`
        : `${NOTIFYING_STEP.evidenceDeleted}: ${evidenceLabels.source}, ${evidenceLabels.kind}`;
    },
    (store, evidenceId: string) => removeEvidence(store, evidenceId),
  );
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
  handle(IPC.alignRefine, (_event, alignRefineInput: AlignRefineInput) => {
    const store = requireStore();
    return refineAlignment({
      aPath: store.getSource(alignRefineInput.aSourceId).originalPath,
      positionInAMediaMs: alignRefineInput.positionInAMediaMs,
      bPath: store.getSource(alignRefineInput.bSourceId).originalPath,
      positionInBMediaMs: alignRefineInput.positionInBMediaMs,
      searchMs: alignRefineInput.searchMs,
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
}
