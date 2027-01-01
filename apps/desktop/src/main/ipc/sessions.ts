/**
 * IPC calls for sessions (`FieldSession`): create, change and delete, collecting, arranging sources (`sources`) and
 * devices.
 *
 * Counterparts in the UI (`apps/desktop/src/renderer/`): collecting in the room “Material”
 * (`rooms/material/collecting/collect.ts`), the menu on a file there (`rooms/material/fileRows/FileMenu.tsx`) and the sessions of the
 * project (`project/sessionDetails/useSessionMutations.ts`, `project/sessionDetails/SessionDetails.tsx`). The actual work is done by
 * `scanPaths`/`applyImport` from `packages/media` and `../material/sources.ts`, `../session/session.ts`.
 */
import { dialog } from "electron";
import type { ProjectStore } from "@feldspur/core";
import { applyImport, countMissingScanPages, ScanCache, scanPaths, type ScanProgress } from "@feldspur/media";
import { getNativeText, getParentWindow } from "../window/index.ts";
import { handle } from "./handle.ts";
import {
  findOtherDates,
  getCurrentCollecting,
  getImportedFileWarnings,
  getScanTally,
  mergeDevices,
  moveSource,
  moveSources,
  removeDevice,
  removeSource,
  removeSources,
  reportCollecting,
  setDevicePerson,
} from "../material/index.ts";
import {
  IPC,
  PICK_KINDS,
  type ImageKind,
  type ImportResult,
  type SessionMoved,
  type NewSessionInput,
  type PickKind,
  type SessionPatch,
} from "../../shared/api/index.ts";
import { getExportingSessionId } from "../export/index.ts";
import { changeWithDateFromMaterial } from "../time-evidence/index.ts";
import { createSession, moveSourcesToSession, type SessionTarget, updateSessionDetails } from "../session/index.ts";
import { chainRecordings, linkGoProChapters, separateRecordings, setFollows } from "../project/index.ts";
import {
  setImageDescription,
  setMainImage,
  setPhotoStackMainImage,
  setSourceKind,
  setSourcesKind,
  stackPhotos,
} from "../diary/index.ts";
import { getSessionView } from "../view/index.ts";
import { NOTIFYING_STEP } from "../../shared/steps.ts";
import { handleUndoableChange, handleSessionChange } from "./undoable.ts";
import {
  defineBusyError,
  defineErrors,
  type ErrorsOf,
  type FeldspurError,
  defineOutsideError,
  toWire,
} from "@feldspur/core/errors";
import { relinkDuplicates } from "../originals/index.ts";
import { runningAnalyses, runningImports } from "../running-jobs.ts";
import { requireProjectInfo, requireStillOpen, requireStore, runWhileOpen } from "../open-project.ts";

/** What reading the files for collecting found, or how far it came before it was cancelled. */
type ScanOutcome =
  | { plan: Awaited<ReturnType<typeof scanPaths>>; skipped: FeldspurError[]; skippedPaths: string[] }
  | Extract<ImportResult, { cancelled: unknown }>;

const E = defineErrors("main/ipc/sessions", {
  importRunning: defineBusyError(),
  deleteWhileImport: defineBusyError(),
  deleteWhileExport: defineBusyError(),
  deleteWhileAnalysis: defineBusyError(),
  filesSkipped: defineOutsideError<{ count: number; total: number }>(),
});
/** Errors from this module; their texts live in `apps/desktop/src/renderer/errors/texts/`. */
export type SessionsIpcErrors = ErrorsOf<typeof E>;

/** Files already read completely: a second attempt after a cancel does not have to read them again. */
const scanCache = new ScanCache();

/** Checksums of PDFs whose pages could not be counted; not tried again until the app restarts. */
const uncountablePDFSha256 = new Set<string>();

/** Registers the calls for sessions, one group after the other. */
export function registerSessionsIpc(): void {
  registerSessionIpc();
  registerCollectingIpc();
  registerSourceArrangementIpc();
  registerDeviceArrangementIpc();
}

/** Create, read, change and delete a session. */
function registerSessionIpc(): void {
  handleUndoableChange(IPC.createSession, "Einsatz angelegt", (_event, newSession: NewSessionInput) => {
    createSession(requireStore(), newSession);
    return requireProjectInfo();
  });
  handle(IPC.getSession, async (_event, sessionId: string) => {
    const store = requireStore();
    // PDFs collected before their pages were counted (migration 26), or whose original was replaced, get their count
    // the first time their session is shown; after that it comes from the cache table.
    await runWhileOpen(store, countMissingScanPages(store, sessionId, uncountablePDFSha256));
    return getSessionView(store, sessionId);
  });
  handleUndoableChange(IPC.updateSession, "Einsatzdaten geändert", (_event, sessionId: string, patch: SessionPatch) => {
    const store = requireStore();
    updateSessionDetails(store, sessionId, patch);
    return { sessionView: getSessionView(store, sessionId), project: requireProjectInfo() };
  });
  handleUndoableChange(IPC.deleteSession, NOTIFYING_STEP.sessionDeleted, (_event, sessionId: string) => {
    const store = requireStore();
    if (runningImports.has(sessionId)) throw E.deleteWhileImport();
    if (getExportingSessionId() === sessionId) throw E.deleteWhileExport();
    if (runningAnalyses.has(sessionId)) throw E.deleteWhileAnalysis();
    const deletedSessionTitle = store.getSession(sessionId).title;
    const deletedSessionSourceCount = store.listSources(sessionId).length;
    store.deleteSession(sessionId);
    return {
      project: requireProjectInfo(),
      deletedSessionTitle,
      deletedSessionSourceCount,
    };
  });
}

/** Collecting: choosing files or folders, reading and taking them over, and the state of a running collecting. */
function registerCollectingIpc(): void {
  handle(IPC.pickFiles, async (_event, pickKind: PickKind) => {
    const dialogResult = await dialog.showOpenDialog(getParentWindow(), {
      title: getNativeText(PICK_KINDS[pickKind]),
      properties: [pickKind === "folders" ? "openDirectory" : "openFile", "multiSelections"],
    });
    return dialogResult.canceled ? [] : dialogResult.filePaths;
  });
  handle(IPC.getCollecting, () => getCurrentCollecting());
  handle(IPC.cancelImport, (_event, sessionId: string) => {
    runningImports.get(sessionId)?.abort();
    reportCollecting((now) => (now.sessionId === sessionId ? { ...now, cancelling: true } : now));
  });
  handle(IPC.importPaths, (_event, sessionId: string, paths: string[]) => importPaths(sessionId, paths));
}

/**
 * Collecting in two parts: first read (`scanForImport`), then take over in one go. Deliberately not
 * `handleUndoableChange`: collecting is not an undo step and clears the history (`packages/core/src/db/history.ts`);
 * in the change log it appears as “Dateien eingesammelt” (files collected).
 */
async function importPaths(sessionId: string, paths: string[]): Promise<ImportResult> {
  const store = requireStore();
  const scanOutcome = await scanForImport(sessionId, paths, store.getSession(sessionId).timeZone);
  // Switching the project cancels reading (`closeStore`); then the UI is told of the switch, not of a cancel.
  requireStillOpen(store);
  if ("cancelled" in scanOutcome) return scanOutcome;
  const { plan, skipped, skippedPaths } = scanOutcome;
  const { importResult, linkedGoProChapterCount } = changeWithDateFromMaterial(store, sessionId, () => {
    const appliedImport = applyImport(store, sessionId, plan);
    const appliedSourceIds = new Set(appliedImport.sources.map((addedSource) => addedSource.id));
    return {
      importResult: appliedImport,
      linkedGoProChapterCount: linkGoProChapters(store, sessionId, appliedSourceIds),
    };
  });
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
    otherDates: findOtherDates(sessionView.sources, addedIds, sessionView.session.date),
    duplicates: importResult.duplicates.length - relinked,
    relinked,
    linkedGoProChapterCount,
    warnings: getImportedFileWarnings(sessionView.sources, plan),
    // Counted per entry: an unreadable folder counts as one, no matter how much is in it.
    skipped: skipped.length
      ? toWire(E.filesSkipped({ count: skipped.length, total: plan.length + skipped.length }, { errors: skipped }))
      : null,
    skippedPaths,
    sessionView,
  };
}

/**
 * The first part of collecting: reads the files (checksum, metadata; takes time and can be cancelled) and reports how
 * far it is. Writes nothing to the project; `scanCache` remembers what was read for a next attempt after a cancel.
 */
async function scanForImport(sessionId: string, paths: string[], timeZone: string): Promise<ScanOutcome> {
  // One at a time, for all sessions: the UI shows one collecting run.
  if (runningImports.size > 0) throw E.importRunning();
  const controller = new AbortController();
  runningImports.set(sessionId, controller);
  reportCollecting({ sessionId, progress: null, cancelling: false });
  const skipped: FeldspurError[] = [];
  const skippedPaths: string[] = [];
  let lastProgress: ScanProgress | null = null;
  try {
    const plan = await scanPaths(paths, {
      timeZone,
      abortSignal: controller.signal,
      cache: scanCache,
      onSkipped: (path, error) => {
        skipped.push(error);
        skippedPaths.push(path);
      },
      onProgress: (progress) => {
        lastProgress = progress;
        reportCollecting((now) => ({ ...now, progress }));
      },
    });
    return { plan, skipped, skippedPaths };
  } catch (importError) {
    if (!controller.signal.aborted) throw importError;
    // Assigned in the callback above, which TypeScript does not follow.
    const progressWhenCancelled = lastProgress as ScanProgress | null;
    return {
      cancelled: {
        read: progressWhenCancelled?.phase === "reading" ? progressWhenCancelled.done : 0,
        total: progressWhenCancelled?.total ?? 0,
      },
    };
  } finally {
    runningImports.delete(sessionId);
    // Over, however it ended. Taking the files over afterwards is one quick step without anything to report.
    reportCollecting(null);
  }
}

/** Arranging sources: removing, moving between sessions, kind, main page and follow-up recording (`../material/sources.ts`). */
function registerSourceArrangementIpc(): void {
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
  handleSessionChange(IPC.setSourcesKind, "Bildart geändert", (store, sourceIds: string[], sourceKind: ImageKind) =>
    setSourcesKind(store, sourceIds, sourceKind),
  );
  handleSessionChange(
    IPC.setMainImage,
    (store, sourceId: string, mainImageId: string | null) => {
      const source = store.getSource(sourceId);
      const mainImage = mainImageId === null ? null : store.getSource(mainImageId);
      if (source.sourceKind !== "photo" || (mainImage && mainImage.sourceKind !== "photo")) return "Seite zugeordnet";
      return mainImage
        ? `Foto gestapelt: ${source.label} auf ${mainImage.label}`
        : `Foto aus dem Stapel gelöst: ${source.label}`;
    },
    (store, sourceId: string, mainImageId: string | null) => setMainImage(store, sourceId, mainImageId),
  );
  handleSessionChange(
    IPC.stackPhotos,
    (_store, sourceIdsTopFirst: string[]) => `${sourceIdsTopFirst.length} Fotos gestapelt`,
    (store, sourceIdsTopFirst: string[]) => stackPhotos(store, sourceIdsTopFirst),
  );
  handleSessionChange(
    IPC.setPhotoStackMainImage,
    (store, sourceId: string) => `Oberstes Foto gewechselt: ${store.getSource(sourceId).label}`,
    (store, sourceId: string) => setPhotoStackMainImage(store, sourceId),
  );
  handleSessionChange(IPC.setSourceKind, "Bildart geändert", (store, sourceId: string, sourceKind: ImageKind) =>
    changeWithDateFromMaterial(store, store.getSource(sourceId).sessionId, () =>
      setSourceKind(store, sourceId, sourceKind),
    ),
  );
  handleSessionChange(
    IPC.setImageDescription,
    (store, sourceId: string, _imageDescription: string) =>
      `Bildbeschreibung geändert: ${store.getSource(sourceId).label}`,
    (store, sourceId: string, imageDescription: string) => setImageDescription(store, sourceId, imageDescription),
  );
  handleSessionChange(
    IPC.setFollows,
    "Folgeaufnahme gesetzt",
    (store, sourceId: string, previousSourceId: string | null) => setFollows(store, sourceId, previousSourceId),
  );
  handleSessionChange(
    IPC.chainRecordings,
    (store, sourceIdsInOrder: string[]) =>
      `${NOTIFYING_STEP.recordingsChained}: ${formatFileLabels(store, sourceIdsInOrder)}`,
    (store, sourceIdsInOrder: string[]) => chainRecordings(store, sourceIdsInOrder),
  );
  handleSessionChange(
    IPC.separateRecordings,
    (store, sourceIds: string[]) => `${NOTIFYING_STEP.recordingsSeparated}: ${formatFileLabels(store, sourceIds)}`,
    (store, sourceIds: string[]) => separateRecordings(store, sourceIds),
  );
}

/** Arranging devices (`../material/sources.ts`): renaming, merging, removing and assigning the person who carried one. */
function registerDeviceArrangementIpc(): void {
  handleSessionChange(
    IPC.renameDevice,
    "Gerät umbenannt",
    (store, deviceId: string, label: string) =>
      store.updateDevice(deviceId, { label: label.trim() || store.getDevice(deviceId).label }).sessionId,
  );
  handleSessionChange(
    IPC.mergeDevices,
    NOTIFYING_STEP.devicesMerged,
    (store, fromDeviceId: string, intoDeviceId: string) => mergeDevices(store, fromDeviceId, intoDeviceId),
  );
  handleSessionChange(
    IPC.removeDevice,
    (store, deviceId: string) => `${NOTIFYING_STEP.deviceRemoved}: ${store.getDevice(deviceId).label}`,
    (store, deviceId: string) => removeDevice(store, deviceId),
  );
  handleSessionChange(IPC.setDevicePerson, "Person zugeordnet", (store, deviceId: string, personId: string | null) =>
    setDevicePerson(store, deviceId, personId),
  );
}

/** The short labels of several files for the name of a step: both of two (“A-01, A-02”), of more the ends (“A-01 bis A-08”). */
function formatFileLabels(store: ProjectStore, sourceIds: readonly string[]): string {
  const fileLabels = sourceIds.map((sourceId) => store.getSource(sourceId).label);
  if (fileLabels.length <= 2) return fileLabels.join(", ");
  return `${fileLabels[0]} bis ${fileLabels.at(-1)}`;
}
