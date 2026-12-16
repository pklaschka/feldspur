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
import { getNativeText } from "../native-texts.ts";
import { handle } from "./handle.ts";
import { getCurrentCollecting, reportCollecting } from "../collecting.ts";
import { findOtherDays, getScanTally } from "../import-tally.ts";
import {
  IPC,
  PICK_KINDS,
  type ImportResult,
  type SessionMoved,
  type NewSessionInput,
  type PickKind,
  type SessionPatch,
} from "../../shared/api.ts";
import { getExportingSession } from "../export.ts";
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
import { getSessionView } from "../view.ts";
import { relinkDuplicates } from "../originals.ts";
import { analyzing, getCurrentStore, importing, getParentWindow, requireProjectInfo, requireStore } from "../state.ts";
import { NOTIFYING_STEP } from "../../shared/steps.ts";
import { handleUndoableChange, handleSessionChange } from "./undoable.ts";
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
  handleUndoableChange(IPC.createSession, "Einsatz angelegt", (_event, input: NewSessionInput) => {
    requireStore().addSession(input);
    return requireProjectInfo();
  });

  handle(IPC.getSession, (_event, id: string) => getSessionView(requireStore(), id));

  handle(IPC.pickFiles, async (_event, what: PickKind) => {
    const dialogResult = await dialog.showOpenDialog(getParentWindow(), {
      title: getNativeText(PICK_KINDS[what]),
      properties: [what === "folders" ? "openDirectory" : "openFile", "multiSelections"],
    });
    return dialogResult.canceled ? [] : dialogResult.filePaths;
  });

  handle(IPC.getCollecting, () => getCurrentCollecting());
  handle(IPC.cancelImport, (_event, sessionId: string) => {
    importing.get(sessionId)?.abort();
    reportCollecting((now) => (now.sessionId === sessionId ? { ...now, cancelling: true } : now));
  });
  // Collecting in two parts: first read (checksum, metadata; takes time and can be cancelled), then take over in one
  // go. Deliberately not `handleUndoableChange`: collecting is not an undo step and clears the history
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
    if (getCurrentStore() !== store) throw E.projectSwitchedDuringImport();
    const importResult = applyImport(store, sessionId, plan);
    linkFollowUps(store, sessionId);
    // Collecting moved originals again relinks them (same checksum = same file).
    const relinked = relinkDuplicates(
      store,
      importResult.duplicates.map((duplicate) => ({ path: duplicate.candidate.path, existing: duplicate.existing })),
    );
    const sessionView = getSessionView(store, sessionId);
    const addedIds = new Set(importResult.sources.map((addedSource) => addedSource.id));
    return {
      added: importResult.sources.length,
      // For the message afterwards (issue #197), only what newly came into the session counts, with the position it now
      // has.
      found: getScanTally(sessionView.sources, addedIds),
      otherDays: findOtherDays(sessionView.sources, addedIds, sessionView.session.date),
      duplicates: importResult.duplicates.length - relinked,
      relinked,
      warnings: plan.flatMap((plannedFile) =>
        plannedFile.warnings.map((kind) => ({ fileName: plannedFile.fileName, kind })),
      ),
      // Counted per entry: an unreadable folder counts as one, no matter how much is in it.
      skipped: skipped.length
        ? toWire(E.filesSkipped({ count: skipped.length, total: plan.length + skipped.length }, { errors: skipped }))
        : null,
      skippedPaths,
      sessionView,
    };
  });

  handleSessionChange(
    IPC.renameDevice,
    "Gerät umbenannt",
    (store, deviceId: string, label: string) =>
      store.updateDevice(deviceId, { label: label.trim() || store.getDevice(deviceId).label }).sessionId,
  );

  handleUndoableChange(IPC.updateSession, "Einsatzdaten geändert", (_event, sessionId: string, patch: SessionPatch) => {
    const store = requireStore();
    updateSessionDetails(store, sessionId, patch);
    return { sessionView: getSessionView(store, sessionId), project: requireProjectInfo() };
  });
  handleUndoableChange(IPC.deleteSession, NOTIFYING_STEP.sessionDeleted, (_event, sessionId: string) => {
    const store = requireStore();
    if (importing.has(sessionId)) throw E.deleteWhileImport();
    if (getExportingSession() === sessionId) throw E.deleteWhileExport();
    if (analyzing.has(sessionId)) throw E.deleteWhileAnalysis();
    store.deleteSession(sessionId);
    return requireProjectInfo();
  });
  // Arrange sources and devices (`../sources.ts`).
  handleSessionChange(IPC.removeSource, NOTIFYING_STEP.sourceRemoved, (store, sourceId: string) =>
    removeSource(store, sourceId),
  );
  handleSessionChange(
    IPC.moveSource,
    "Quelle verschoben",
    (store, sourceId: string, target: string | { newLabel: string }) => moveSource(store, sourceId, target),
  );
  handleSessionChange(
    IPC.removeSources,
    (_store, sourceIds: string[]) => `${NOTIFYING_STEP.sourcesRemoved}: ${sourceIds.length}`,
    (store, sourceIds: string[]) => removeSources(store, sourceIds),
  );
  handleSessionChange(
    IPC.moveSources,
    "Dateien verschoben",
    (store, sourceIds: string[], target: string | { newLabel: string }) => moveSources(store, sourceIds, target),
  );
  handleUndoableChange(
    IPC.moveSourcesToSession,
    (_store, sourceIds: string[], _target: SessionTarget) => `${NOTIFYING_STEP.sourcesToSession}: ${sourceIds.length}`,
    (_event, sourceIds: string[], target: SessionTarget): SessionMoved => {
      const store = requireStore();
      const { fromSessionId, toSessionId } = moveSourcesToSession(store, sourceIds, target);
      return {
        sessionView: getSessionView(store, fromSessionId),
        project: requireProjectInfo(),
        sessionId: toSessionId,
      };
    },
  );
  handleSessionChange(IPC.setSourcesKind, "Bildart geändert", (store, sourceIds: string[], kind: "diary" | "photo") =>
    setSourcesKind(store, sourceIds, kind),
  );
  handleSessionChange(IPC.mergeDevices, NOTIFYING_STEP.devicesMerged, (store, fromId: string, intoId: string) =>
    mergeDevices(store, fromId, intoId),
  );
  handleSessionChange(
    IPC.removeDevice,
    (store, deviceId: string) => `${NOTIFYING_STEP.deviceRemoved}: ${store.getDevice(deviceId).label}`,
    (store, deviceId: string) => removeDevice(store, deviceId),
  );
  handleSessionChange(IPC.setDevicePerson, "Person zugeordnet", (store, deviceId: string, personId: string | null) =>
    setDevicePerson(store, deviceId, personId),
  );
  handleSessionChange(IPC.setPartOf, "Seite zugeordnet", (store, sourceId: string, mainId: string | null) =>
    setPartOf(store, sourceId, mainId),
  );
  handleSessionChange(IPC.setSourceKind, "Bildart geändert", (store, sourceId: string, kind: "diary" | "photo") =>
    setSourceKind(store, sourceId, kind),
  );
  handleSessionChange(IPC.setFollows, "Folgeaufnahme gesetzt", (store, sourceId: string, prevId: string | null) =>
    setFollows(store, sourceId, prevId),
  );
}
