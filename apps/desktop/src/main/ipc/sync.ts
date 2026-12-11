/**
 * IPC calls for syncing: analysing audio tracks, device clocks, anchors (`SyncAnchor`), time evidence (`TimeEvidence`),
 * position and loudness.
 *
 * Counterparts in the UI (`apps/desktop/src/renderer/`): “Abgleichen” (sync) step (`Sync.tsx`), fine alignment
 * (`FineAlign.tsx`) and the sidebar for a source (`Inspector.tsx`, `inspector/`), which also resolves conflicts in
 * “Durchsehen” (review). The rules live in `../edits.ts`; a position is never stored here, only evidence and anchors
 * from which `packages/core/src/resolve.ts` recomputes it.
 */
import { existsSync } from "node:fs";
import type { ProjectStore, StampMeaning } from "@feldspur/core";
import {
  analyzeSession,
  applyReread,
  measureSource,
  refineAlignment,
  rereadChanges,
  rereadSource,
  type RereadSource,
} from "@feldspur/media";
import { handle } from "./handle.ts";
import { setDeviceDateShift, setDeviceStampMeaning } from "../device-clock.ts";
import { IPC, type AnchorInput, type LevelInput, type TimeInput } from "../../shared/api.ts";
import {
  addManualAnchor,
  addTimeEvidence,
  clearDeviceChecks,
  confirmAnchors,
  confirmPlacement,
  decideMany,
  decidePlacement,
  proposalsToConfirm,
  kindHolds,
  kindName,
  type DecideInput,
  removeEvidence,
  replaceAnchor,
  setLevel,
  toggleEvidence,
} from "../edits.ts";
import { buildSessionView } from "../view.ts";
import { unreachableForAnalysis } from "../originals.ts";
import { analyzing, currentStore, requireStore, stillOpen, whileOpen } from "../state.ts";
import { NOTIFYING_STEP } from "../../shared/steps.ts";
import { undoableView } from "./undoable.ts";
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
function evidenceLabel(s: ProjectStore, evidenceId: string): { source: string; kind: string; checked: boolean } {
  const ev = s.getEvidence(evidenceId);
  return { source: s.getSource(ev.sourceId).label, kind: kindName(ev.kind), checked: ev.kind === "checked" };
}

export function registerSyncIpc(): void {
  handle(IPC.cancelAnalyze, (_e, sessionId: string) => {
    analyzing.get(sessionId)?.abort();
  });
  // Like collecting, not an undo step: envelopes and anchor suggestions are created automatically.
  handle(IPC.analyze, async (e, sessionId: string) => {
    const s = requireStore();
    if (analyzing.has(sessionId)) throw E.analysisRunning();
    const ctrl = new AbortController();
    analyzing.set(sessionId, ctrl);
    let r;
    try {
      r = await analyzeSession(s, sessionId, {
        signal: ctrl.signal,
        skip: unreachableForAnalysis(s, sessionId),
        onProgress: (done, total, fileName) => {
          if (!e.sender.isDestroyed()) e.sender.send(IPC.progress, { done, total, fileName });
        },
      });
    } catch (err) {
      if (!ctrl.signal.aborted) throw err;
      if (currentStore() !== s) throw E.projectSwitchedDuringAnalysis();
      // Cancelled: audio tracks already analysed stay stored and are skipped next time.
      return { view: buildSessionView(s, sessionId), analyzed: 0, failed: null, cancelled: true };
    } finally {
      analyzing.delete(sessionId);
    }
    return {
      view: buildSessionView(s, sessionId),
      analyzed: r.analyzed,
      // One aggregate error for all audio tracks that were not analysed; the analysis itself is finished anyway.
      failed: r.failed.length
        ? toWire(
            E.sourcesNotAnalyzed({ count: r.failed.length, total: r.total }, { errors: r.failed.map((f) => f.error) }),
          )
        : null,
    };
  });

  // Device clocks: reference clock, offset, time zone, time evidence from the files.
  undoableView(
    IPC.setReference,
    "Referenzuhr gewählt",
    (s, deviceId: string) => s.setReferenceDevice(deviceId).sessionId,
  );
  undoableView(
    IPC.setDeviceOffset,
    "Uhrabweichung geändert",
    (s, deviceId: string, offsetMs: number | null) =>
      s.updateDevice(
        deviceId,
        offsetMs === null
          ? { offsetBasis: "unknown", clockOffsetMs: 0, isReference: false }
          : {
              offsetBasis: "manual",
              clockOffsetMs: Math.round(offsetMs),
              clockOffsetUncertaintyMs: 1000,
              isReference: false,
            },
      ).sessionId,
  );
  undoableView(IPC.setDeviceDateShift, "Datum der Geräteuhr berichtigt", (s, deviceId: string, days: number) =>
    setDeviceDateShift(s, deviceId, days),
  );
  undoableView(
    IPC.setDeviceStampMeaning,
    "Lesart der Zeitstempel geändert",
    (s, deviceId: string, stampMeaning: StampMeaning) => setDeviceStampMeaning(s, deviceId, stampMeaning),
  );
  undoableView(IPC.setDeviceTimeZone, "Zeitzone geändert", (s, deviceId: string, timeZone: string | null) => {
    const zone = timeZone?.trim() || null;
    if (zone) {
      try {
        new Intl.DateTimeFormat("de", { timeZone: zone });
      } catch {
        throw E.timeZoneUnknown({ given: zone });
      }
    }
    return s.updateDevice(deviceId, { timeZone: zone }).sessionId;
  });
  undoableView(
    IPC.setDeviceUtc,
    (s, deviceId: string, utc: boolean) =>
      `Zeitstempel von ${s.getDevice(deviceId).label} als ${utc ? "UTC" : "Ortszeit"} gelesen`,
    (s, deviceId: string, utc: boolean) => s.updateDevice(deviceId, { timestampsAreUtc: utc }).sessionId,
  );
  handle(IPC.rereadDevice, async (_e, deviceId: string) => {
    const s = requireStore();
    const device = s.getDevice(deviceId);
    const sources = s.listSources(device.sessionId).filter((x) => x.deviceId === deviceId);
    const read: RereadSource[] = [];
    const missing: string[] = [];
    // First read everything (takes time), then take over in one step: that step can be undone.
    for (const src of sources) {
      if (!existsSync(src.originalPath)) {
        missing.push(src.label);
        continue;
      }
      try {
        read.push(await rereadSource(src));
      } catch {
        missing.push(src.label);
      }
    }
    stillOpen(s);
    // First check whether anything changes: an empty step in the history helps nobody.
    const changed = rereadChanges(s, device.sessionId, read)
      ? s.history.record(`${NOTIFYING_STEP.evidenceReread}: ${device.label}`, () =>
          applyReread(s, device.sessionId, read),
        )
      : 0;
    return { view: buildSessionView(s, device.sessionId), changed, missing };
  });
  undoableView(
    IPC.clearDeviceChecks,
    (s, deviceId: string) => `${NOTIFYING_STEP.checksCleared}: ${s.getDevice(deviceId).label}`,
    (s, deviceId: string) => clearDeviceChecks(s, deviceId),
  );

  // Anchors: accept or discard suggestions from the analysis.
  undoableView(IPC.confirmAnchor, NOTIFYING_STEP.proposalConfirmed, (s, anchorId: string) => {
    const a = s.getAnchor(anchorId);
    s.confirmAnchor(anchorId);
    // Further suggestions for the same device are thereby settled: its clock is now synced.
    const device = s.getSource(a.b.sourceId).deviceId;
    for (const other of s.listAnchors(a.sessionId)) {
      if (other.proposed && device && s.getSource(other.b.sourceId).deviceId === device) s.deleteAnchor(other.id);
    }
    return a.sessionId;
  });
  undoableView(
    IPC.confirmAnchors,
    (s, sessionId: string, anchorIds: string[]) => {
      const n = proposalsToConfirm(s, sessionId, anchorIds).length;
      return n === 1 ? NOTIFYING_STEP.proposalConfirmed : `${n} Vorschläge übernommen`;
    },
    (s, sessionId: string, anchorIds: string[]) => {
      confirmAnchors(s, sessionId, anchorIds);
      return sessionId;
    },
  );

  undoableView(IPC.rejectAnchor, NOTIFYING_STEP.anchorRemoved, (s, anchorId: string) => {
    const a = s.getAnchor(anchorId);
    s.deleteAnchor(anchorId);
    return a.sessionId;
  });

  // Position and time evidence of a source: confirm, resolve conflicts, enter a time of day, toggle evidence.
  undoableView(
    IPC.confirmPlacement,
    (s, sourceId: string, _startMs: number) => `${NOTIFYING_STEP.placementConfirmed}: ${s.getSource(sourceId).label}`,
    (s, sourceId: string, startMs: number) => confirmPlacement(s, sourceId, startMs),
  );
  undoableView(
    IPC.decidePlacement,
    (s, input: DecideInput) => {
      const src = s.getSource(input.sourceId).label;
      const kind = input.evidenceId ? s.getEvidence(input.evidenceId) : null;
      const what = kind
        ? kindHolds(kind.kind === "checked" ? (kind.decision?.basisKind ?? "checked") : kind.kind)
        : "Lage passt";
      const again = s
        .listEvidence(s.getSource(input.sourceId).sessionId)
        .some((e) => e.sourceId === input.sourceId && e.kind === "checked" && e.decision);
      return `${again ? NOTIFYING_STEP.conflictDecidedAgain : NOTIFYING_STEP.conflictDecided}: ${src}, ${what}`;
    },
    (s, input: DecideInput) => decidePlacement(s, input),
  );
  undoableView(
    IPC.decideMany,
    (s, input: { sourceIds: string[]; kind: string; reason: string }) => {
      const first = input.sourceIds[0] ? s.getSource(input.sourceIds[0]) : null;
      const dev = first?.deviceId ? ` von ${s.getDevice(first.deviceId).label}` : "";
      return `${NOTIFYING_STEP.conflictsDecided}: ${input.sourceIds.length} Dateien${dev}, ${kindHolds(input.kind)}`;
    },
    (s, input: { sourceIds: string[]; kind: string; reason: string }) => decideMany(s, input),
  );
  undoableView(IPC.addTime, "Uhrzeit eingetragen", (s, input: TimeInput) => addTimeEvidence(s, input));

  undoableView(
    IPC.setEvidenceEnabled,
    (s, evidenceId: string, enabled: boolean) => {
      const l = evidenceLabel(s, evidenceId);
      return `Zeitbeleg ${enabled ? "eingeschaltet" : "abgeschaltet"}: ${l.source}, ${l.kind}`;
    },
    (s, evidenceId: string, enabled: boolean) => toggleEvidence(s, evidenceId, enabled),
  );

  undoableView(
    IPC.removeEvidence,
    (s, evidenceId: string) => {
      const l = evidenceLabel(s, evidenceId);
      return l.checked
        ? `${NOTIFYING_STEP.decisionWithdrawn}: ${l.source}`
        : `${NOTIFYING_STEP.evidenceDeleted}: ${l.source}, ${l.kind}`;
    },
    (s, evidenceId: string) => removeEvidence(s, evidenceId),
  );

  // Manual anchors and fine alignment (“Einrasten”, snap, only reads and writes nothing).
  undoableView(IPC.addAnchor, NOTIFYING_STEP.anchorSet, (s, input: AnchorInput) => addManualAnchor(s, input));
  undoableView(IPC.replaceAnchor, NOTIFYING_STEP.anchorChanged, (s, anchorId: string, input: AnchorInput) =>
    replaceAnchor(s, anchorId, input),
  );
  handle(
    IPC.alignRefine,
    (_e, i: { aSourceId: string; aAtMs: number; bSourceId: string; bAtMs: number; searchMs: number }) => {
      const s = requireStore();
      return refineAlignment({
        aPath: s.getSource(i.aSourceId).originalPath,
        aAtMs: i.aAtMs,
        bPath: s.getSource(i.bSourceId).originalPath,
        bAtMs: i.bAtMs,
        searchMs: i.searchMs,
      });
    },
  );
  // Loudness normalisation. The measured level is an intermediate result and not an undo step.
  undoableView(IPC.setLevel, "Lautstärke geändert", (s, sourceId: string, input: LevelInput) =>
    setLevel(s, sourceId, input),
  );
  handle(IPC.measureLevel, async (_e, sourceId: string) => {
    const s = requireStore();
    await whileOpen(s, measureSource(s, sourceId));
    return buildSessionView(s, s.getSource(sourceId).sessionId);
  });
}
