/**
 * IPC calls for sessions (`FieldSession`): create, change and delete, collecting, arranging sources (`sources`) and
 * devices.
 *
 * Counterparts in the UI (`apps/desktop/src/renderer/`): “Einsammeln” (collect) step (`Collect.tsx`, `importState.ts`),
 * session details (`SessionDetails.tsx`), the menu on a source (`SourceMenu.tsx`); almost everything runs through
 * `app/SessionPane.tsx`. The actual work is done by `scanPaths`/`applyImport` from `packages/media` and
 * `../sources.ts`, `../session.ts`.
 */
import { dialog } from "electron";
import { applyImport, ScanCache, scanPaths, type ScanProgress } from "@feldspur/media";
import { handle } from "./handle.ts";
import { collectingNow, reportCollecting } from "../collecting.ts";
import { otherDays, tallyRows } from "../import-tally.ts";
import {
  IPC,
  PICK_KINDS,
  type ImportResult,
  type SessionMoved,
  type NewSessionInput,
  type PickKind,
  type SessionPatch,
} from "../../shared/api.ts";
import { exportingSession } from "../export.ts";
import { updateSessionDetails } from "../session.ts";
import { moveSourcesToSession, type SessionTarget } from "../session-move.ts";
import {
  linkFollowUps,
  mergeDevices,
  moveSource,
  moveSources,
  removeDevice,
  removeSource,
  removeSources,
  setDevicePerson,
  setFollows,
  setPartOf,
  setSourceKind,
  setSourcesKind,
} from "../sources.ts";
import { buildSessionView } from "../view.ts";
import { relinkDuplicates } from "../originals.ts";
import { analyzing, currentStore, importing, parentWindow, projectInfo, requireStore } from "../state.ts";
import { NOTIFYING_STEP } from "../../shared/steps.ts";
import { undoable, undoableView } from "./undoable.ts";
import { busy, defineErrors, type ErrorsOf, type FeldspurError, outside, state, toWire } from "@feldspur/core/errors";

const E = defineErrors("main/ipc/sessions", {
  importRunning: busy(),
  projectSwitchedDuringImport: state(),
  deleteWhileImport: busy(),
  deleteWhileExport: busy(),
  deleteWhileAnalysis: busy(),
  filesSkipped: outside<{ count: number; total: number }>(),
});
/** Errors from this module; their texts live in `apps/desktop/src/renderer/errors/texts/`. */
export type SessionsIpcErrors = ErrorsOf<typeof E>;

/** Files already read completely: a second attempt after a cancel does not have to read them again. */
const scanCache = new ScanCache();

export function registerSessionsIpc(): void {
  undoable(IPC.createSession, "Einsatz angelegt", (_event, input: NewSessionInput) => {
    requireStore().addSession(input);
    return projectInfo();
  });

  handle(IPC.getSession, (_e, id: string) => buildSessionView(requireStore(), id));

  handle(IPC.pickFiles, async (_event, what: PickKind) => {
    const dialogResult = await dialog.showOpenDialog(parentWindow(), {
      title: PICK_KINDS[what],
      properties: [what === "folders" ? "openDirectory" : "openFile", "multiSelections"],
    });
    return dialogResult.canceled ? [] : dialogResult.filePaths;
  });

  handle(IPC.getCollecting, () => collectingNow());
  handle(IPC.cancelImport, (_event, sessionId: string) => {
    importing.get(sessionId)?.abort();
    reportCollecting((now) => (now.sessionId === sessionId ? { ...now, cancelling: true } : now));
  });
  // Collecting in two parts: first read (checksum, metadata; takes time and can be cancelled), then take over in one
  // go. Deliberately not `undoable`: collecting is not an undo step and clears the history
  // (`packages/core/src/db/history.ts`); in the change log it appears as “Dateien eingesammelt” (files collected).
  handle(IPC.importPaths, async (_event, sessionId: string, paths: string[]): Promise<ImportResult> => {
    const store = requireStore();
    // One at a time, for all sessions: the UI shows one collecting run.
    if (importing.size > 0) throw E.importRunning();
    const timeZone = store.getSession(sessionId).timeZone;
    const controller = new AbortController();
    importing.set(sessionId, controller);
    reportCollecting({ sessionId, progress: null, cancelling: false });
    const skipped: FeldspurError[] = [];
    const skippedPaths: string[] = [];
    let last: ScanProgress | null = null;
    let plan;
    try {
      plan = await scanPaths(paths, {
        timeZone,
        signal: controller.signal,
        cache: scanCache,
        onSkipped: (path, error) => {
          skipped.push(error);
          skippedPaths.push(path);
        },
        onProgress: (progress) => {
          last = progress;
          reportCollecting((now) => ({ ...now, progress }));
        },
      });
    } catch (importError) {
      // Cancelled: nothing was written to the project; scanCache remembers what was read for the next attempt.
      if (controller.signal.aborted) {
        const lastProgress = last as ScanProgress | null;
        return {
          cancelled: {
            read: lastProgress?.phase === "reading" ? lastProgress.done : 0,
            total: lastProgress?.total ?? 0,
          },
        };
      }
      throw importError;
    } finally {
      importing.delete(sessionId);
      // Over, however it ended. Taking the files over below is one quick step without anything to report.
      reportCollecting(null);
    }
    if (currentStore() !== store) throw E.projectSwitchedDuringImport();
    const importResult = applyImport(store, sessionId, plan);
    linkFollowUps(store, sessionId);
    // Collecting moved originals again relinks them (same checksum = same file).
    const relinked = relinkDuplicates(
      store,
      importResult.duplicates.map((d) => ({ path: d.candidate.path, existing: d.existing })),
    );
    const view = buildSessionView(store, sessionId);
    const added = new Set(importResult.sources.map((x) => x.id));
    return {
      added: importResult.sources.length,
      // For the message afterwards (issue #197), only what newly came into the session counts, with the position it now
      // has.
      found: tallyRows(view.rows, added),
      otherDays: otherDays(view.rows, added, view.session.date),
      duplicates: importResult.duplicates.length - relinked,
      relinked,
      warnings: plan.flatMap((c) => c.warnings.map((kind) => ({ fileName: c.fileName, kind }))),
      // Counted per entry: an unreadable folder counts as one, no matter how much is in it.
      skipped: skipped.length
        ? toWire(E.filesSkipped({ count: skipped.length, total: plan.length + skipped.length }, { errors: skipped }))
        : null,
      skippedPaths,
      view,
    };
  });

  undoableView(
    IPC.renameDevice,
    "Gerät umbenannt",
    (s, deviceId: string, label: string) =>
      s.updateDevice(deviceId, { label: label.trim() || s.getDevice(deviceId).label }).sessionId,
  );

  undoable(IPC.updateSession, "Einsatzdaten geändert", (_event, sessionId: string, patch: SessionPatch) => {
    const store = requireStore();
    updateSessionDetails(store, sessionId, patch);
    return { view: buildSessionView(store, sessionId), project: projectInfo()! };
  });
  undoable(IPC.deleteSession, NOTIFYING_STEP.sessionDeleted, (_event, sessionId: string) => {
    const store = requireStore();
    if (importing.has(sessionId)) throw E.deleteWhileImport();
    if (exportingSession() === sessionId) throw E.deleteWhileExport();
    if (analyzing.has(sessionId)) throw E.deleteWhileAnalysis();
    store.deleteSession(sessionId);
    return projectInfo()!;
  });
  // Arrange sources and devices (`../sources.ts`).
  undoableView(IPC.removeSource, NOTIFYING_STEP.sourceRemoved, (s, sourceId: string) => removeSource(s, sourceId));
  undoableView(IPC.moveSource, "Quelle verschoben", (s, sourceId: string, target: string | { newLabel: string }) =>
    moveSource(s, sourceId, target),
  );
  undoableView(
    IPC.removeSources,
    (_s, sourceIds: string[]) => `${NOTIFYING_STEP.sourcesRemoved}: ${sourceIds.length}`,
    (s, sourceIds: string[]) => removeSources(s, sourceIds),
  );
  undoableView(IPC.moveSources, "Dateien verschoben", (s, sourceIds: string[], target: string | { newLabel: string }) =>
    moveSources(s, sourceIds, target),
  );
  undoable(
    IPC.moveSourcesToSession,
    (_s, sourceIds: string[], _target: SessionTarget) => `${NOTIFYING_STEP.sourcesToSession}: ${sourceIds.length}`,
    (_event, sourceIds: string[], target: SessionTarget): SessionMoved => {
      const store = requireStore();
      const { from, to } = moveSourcesToSession(store, sourceIds, target);
      return { view: buildSessionView(store, from), project: projectInfo()!, sessionId: to };
    },
  );
  undoableView(IPC.setSourcesKind, "Bildart geändert", (s, sourceIds: string[], kind: "diary" | "photo") =>
    setSourcesKind(s, sourceIds, kind),
  );
  undoableView(IPC.mergeDevices, NOTIFYING_STEP.devicesMerged, (s, fromId: string, intoId: string) =>
    mergeDevices(s, fromId, intoId),
  );
  undoableView(
    IPC.removeDevice,
    (s, deviceId: string) => `${NOTIFYING_STEP.deviceRemoved}: ${s.getDevice(deviceId).label}`,
    (s, deviceId: string) => removeDevice(s, deviceId),
  );
  undoableView(IPC.setDevicePerson, "Person zugeordnet", (s, deviceId: string, personId: string | null) =>
    setDevicePerson(s, deviceId, personId),
  );
  undoableView(IPC.setPartOf, "Seite zugeordnet", (s, sourceId: string, mainId: string | null) =>
    setPartOf(s, sourceId, mainId),
  );
  undoableView(IPC.setSourceKind, "Bildart geändert", (s, sourceId: string, kind: "diary" | "photo") =>
    setSourceKind(s, sourceId, kind),
  );
  undoableView(IPC.setFollows, "Folgeaufnahme gesetzt", (s, sourceId: string, prevId: string | null) =>
    setFollows(s, sourceId, prevId),
  );
}
