/**
 * Original files in the main process: state for the view, checksum verification, relinking. Without Electron, so it can
 * be tested directly. The logic itself lives in @feldspur/media (integrity.ts).
 *
 * Check results stay in memory (HashCache), not in the project file: they are not research data. A new path, on the
 * other hand, is a change to the project and goes into the change log as a step of its own.
 *
 * Feldspur does not copy originals: the project file remembers path, size and checksum (SHA-256) of each source. Used
 * by the view (`view.ts`, state per source), collecting (`ipc/sessions.ts`), the audio analysis (`ipc/sync.ts`) and
 * above all the export (`export.ts`, `ipc/export.ts`; in the UI `Originals.tsx`).
 */
import { stat } from "node:fs/promises";
import type { Id, ProjectStore, Source } from "@feldspur/core";
import {
  checkSources,
  getExportVerdict,
  findOriginals,
  HashCache,
  log,
  NEEDS_RELINK,
  getQuickFileCheck,
  verifyOriginal,
  type FileCheck,
  type FileState,
  type Mismatch,
} from "@feldspur/media";
import type { FileCheckPhase, OriginalsCheck, OriginalsSearch } from "../shared/api.ts";
import { defineErrors, type ErrorsOf, type FeldspurError, missing, state } from "@feldspur/core/errors";

const E = defineErrors("main/originals", {
  /**
   * `reason`: the kind of mismatch; `code`: the system's error code when the file was not readable, otherwise empty.
   */
  notTheOriginal: state<{ label: string; reason: Mismatch["kind"]; code: string }>(),
  originalUnreachable: missing<{ fileName: string }>(),
});
/** Errors from this module; their texts live in `apps/desktop/src/renderer/errors/texts/`. */
export type OriginalsErrors = ErrorsOf<typeof E>;

/** One cache for the whole app session: it depends on path, size and modification time, not on the project. */
export const hashCache = new HashCache();

/**
 * Name of the step that relinks originals; the number of relinked files follows after a colon, as with the other steps
 * that count (`NOTIFYING_STEP.sourcesRemoved`), so the label carries a value, not a sentence built around it.
 */
const RELINK_STEP = "Originaldateien neu verknüpft";
const NEW_VERSION_LABEL = "Neue Fassung einer Originaldatei übernommen";

/** Quick state of all sources of a session (without reading the files). */
export function getQuickFileChecks(sources: Source[]): Map<Id, FileCheck> {
  return new Map(sources.map((source) => [source.id, getQuickFileCheck(source, hashCache)]));
}

/**
 * What the check of the originals before an export will probably find, without reading the files: one that is there in
 * its size and was not checked yet counts as unchanged.
 */
export function getExpectedOriginalStates(sources: Source[]): Map<Id, FileState> {
  return new Map(
    [...getQuickFileChecks(sources)].map(([sourceId, { state }]) => [sourceId, state === "unchecked" ? "ok" : state]),
  );
}

/** Sort check results for the UI: what blocks the export and what is merely noticeable. */
function summarize(sources: Source[], checks: FileCheck[], video: boolean): OriginalsCheck {
  const { blocking, warnings } = getExportVerdict(sources, checks, { video });
  return {
    checks,
    blocking: blocking.map((check) => check.sourceId),
    warnings: warnings.map((check) => check.sourceId),
  };
}

/** Fully check all originals of a session (existence, size, SHA-256). */
export async function checkOriginals(
  store: ProjectStore,
  sessionId: Id,
  options: {
    video: boolean;
    onProgress?: (done: number, total: number, fileName: string) => void;
    onBytes?: (done: number, total: number, fileName: string) => void;
    signal?: AbortSignal;
  },
): Promise<OriginalsCheck> {
  const sources = store.listSources(sessionId);
  const { video, ...rest } = options;
  const checks = await checkSources(sources, { cache: hashCache, ...rest });
  return summarize(sources, checks, video);
}

/**
 * Without reading the files: is anything missing that the export needs? Safeguard in the main process in case the UI
 * skipped the check.
 *
 * @returns Short labels of the sources the export cannot do without; empty when nothing blocks it.
 */
export function exportBlockers(store: ProjectStore, sessionId: Id, video: boolean): string[] {
  const sources = store.listSources(sessionId);
  const states = getQuickFileChecks(sources);
  const { blocking } = getExportVerdict(sources, [...states.values()], { video });
  return blocking.map((check) => sources.find((source) => source.id === check.sourceId)?.label ?? "?");
}

/** Ids of the sources the audio analysis has to skip, with the reason. */
export function findUnreachableSourcesForAnalysis(store: ProjectStore, sessionId: Id): Map<Id, FeldspurError> {
  const errorBySourceId = new Map<Id, FeldspurError>();
  for (const source of store.listSources(sessionId)) {
    if (source.kind !== "audio" && source.kind !== "video") continue;
    const fileCheck = getQuickFileCheck(source, hashCache);
    if (fileCheck.state === "missing" || fileCheck.state === "unreadable") {
      errorBySourceId.set(
        source.id,
        E.originalUnreachable({ fileName: source.fileName }, { detail: fileCheck.mismatch?.kind }),
      );
    }
  }
  return errorBySourceId;
}

/**
 * Link a source to a chosen file. Only with a matching checksum; otherwise an error with the reason. Returns the
 * session id.
 */
export async function relinkFile(store: ProjectStore, sourceId: Id, path: string): Promise<Id> {
  const source = store.getSource(sourceId);
  if (path === source.originalPath && getQuickFileCheck(source, hashCache).state === "ok") return source.sessionId;
  const verification = await verifyOriginal(source, path, hashCache);
  if (!verification.ok) {
    const code = verification.reason.kind === "noAccess" ? verification.reason.code : "";
    throw E.notTheOriginal({ label: source.label, reason: verification.reason.kind, code });
  }
  store.history.record(`${RELINK_STEP}: 1`, () => store.updateSource(sourceId, { originalPath: path }));
  return source.sessionId;
}

/**
 * Search a folder for missing or changed originals of a session and relink all with a matching checksum in one step.
 */
export async function searchOriginals(
  store: ProjectStore,
  sessionId: Id,
  dir: string,
  onProgress?: (scannedCount: number, phase: FileCheckPhase, fileName: string) => void,
): Promise<OriginalsSearch> {
  return searchOriginalsAmong(store, store.listSources(sessionId), dir, onProgress);
}

/**
 * Search a folder for those of `sources` whose original is missing or changed, and relink all with a matching checksum
 * as one step of the history.
 */
export async function searchOriginalsAmong(
  store: ProjectStore,
  sources: Source[],
  dir: string,
  onProgress?: (scannedCount: number, phase: FileCheckPhase, fileName: string) => void,
): Promise<OriginalsSearch> {
  // First the quick check (missing, size differs), then the checksum for the rest: otherwise an original of the same
  // size but changed would go unnoticed.
  const checks = await checkSources(sources, { cache: hashCache });
  const needingRelink = new Set(checks.filter((check) => NEEDS_RELINK.has(check.state)).map((check) => check.sourceId));
  const wanted = sources.filter((source) => needingRelink.has(source.id));
  if (!wanted.length) return { relinked: [], rejected: [], stillMissing: [], scannedCount: 0, truncated: false };
  const findOriginalsResult = await findOriginals(wanted, dir, { cache: hashCache, onProgress });
  if (findOriginalsResult.found.length) {
    store.history.record(`${RELINK_STEP}: ${findOriginalsResult.found.length}`, () => {
      for (const found of findOriginalsResult.found) store.updateSource(found.sourceId, { originalPath: found.path });
    });
  }
  const getSourceLabel = (id: Id) => sources.find((source) => source.id === id)?.label ?? "?";
  const found = new Set(findOriginalsResult.found.map((foundOriginal) => foundOriginal.sourceId));
  return {
    relinked: findOriginalsResult.found.map((foundOriginal) => ({
      label: getSourceLabel(foundOriginal.sourceId),
      path: foundOriginal.path,
    })),
    rejected: findOriginalsResult.rejected.map((rejectedOriginal) => ({
      label: getSourceLabel(rejectedOriginal.sourceId),
      path: rejectedOriginal.path,
      reason: rejectedOriginal.reason,
    })),
    stillMissing: wanted.filter((source) => !found.has(source.id)).map((source) => source.label),
    scannedCount: findOriginalsResult.scanned,
    truncated: findOriginalsResult.truncated,
  };
}

/**
 * Take the file now at a source's path as its original (“Neue Fassung übernehmen”): its size and checksum replace the
 * ones from collecting. Times, transcript and notes stay as they are. One step of the history.
 *
 * @returns The id of the source's session.
 */
export async function acceptNewVersion(store: ProjectStore, sourceId: Id): Promise<Id> {
  const source = store.getSource(sourceId);
  let size: number;
  let sha256: string;
  try {
    const stats = await stat(source.originalPath);
    size = stats.size;
    sha256 = await hashCache.hash({ path: source.originalPath, size: stats.size, mtimeMs: stats.mtimeMs });
  } catch (cause) {
    throw E.originalUnreachable({ fileName: source.fileName }, { cause });
  }
  log("originals", `${source.label} new version taken over: ${source.originalPath} (${size} bytes)`);
  store.history.record(NEW_VERSION_LABEL, () => store.updateSource(sourceId, { sizeBytes: size, sha256 }));
  return source.sessionId;
}

/** Every source of the project, session by session. */
export function getAllSources(store: ProjectStore): Source[] {
  return store.listSessions().flatMap((session) => store.listSources(session.id));
}

/**
 * When collecting: an existing file (same checksum) whose stored original is missing gets the new path. Collecting has
 * just computed the checksum, so it is certainly the original. Returns the number of relinked sources.
 */
export function relinkDuplicates(store: ProjectStore, duplicates: { path: string; existing: Source }[]): number {
  const todo = duplicates.filter(
    (duplicate) =>
      duplicate.path !== duplicate.existing.originalPath &&
      NEEDS_RELINK.has(getQuickFileCheck(duplicate.existing, hashCache).state),
  );
  if (!todo.length) return 0;
  store.history.record(`${RELINK_STEP}: ${todo.length}`, () => {
    for (const relink of todo) store.updateSource(relink.existing.id, { originalPath: relink.path });
  });
  return todo.length;
}
