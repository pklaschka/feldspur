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
  exportVerdict,
  findOriginals,
  HashCache,
  log,
  NEEDS_RELINK,
  quickCheck,
  verifyOriginal,
  type FileCheck,
  type Mismatch,
} from "@feldspur/media";
import type { OriginalsCheck, OriginalsSearch } from "../shared/api.ts";
import { defineErrors, type ErrorsOf, type FeldspurError, missing, state } from "@feldspur/core/errors";

const E = defineErrors("main/originals", {
  /** `reason`: the kind of mismatch; `code`: the system's error code when the file was not readable, otherwise empty. */
  notTheOriginal: state<{ label: string; reason: Mismatch["kind"]; code: string }>(),
  originalUnreachable: missing<{ fileName: string }>(),
});
/** Errors from this module; their texts live in `apps/desktop/src/renderer/errors/texts/`. */
export type OriginalsErrors = ErrorsOf<typeof E>;

/** One cache for the whole app session: it depends on path, size and modification time, not on the project. */
export const hashCache = new HashCache();

const RELINK_LABEL = "Originaldatei neu verknüpft";
const NEW_VERSION_LABEL = "Neue Fassung einer Originaldatei übernommen";

/** Quick state of all sources of a session (without reading the files). */
export function readQuickStates(sources: Source[]): Map<Id, FileCheck> {
  return new Map(sources.map((s) => [s.id, quickCheck(s, hashCache)]));
}

/** Sort check results for the UI: what blocks the export and what is merely noticeable. */
function summarize(sources: Source[], checks: FileCheck[], video: boolean): OriginalsCheck {
  const { blocking, warnings } = exportVerdict(sources, checks, { video });
  return { checks, blocking: blocking.map((c) => c.sourceId), warnings: warnings.map((c) => c.sourceId) };
}

/** Fully check all originals of a session (existence, size, SHA-256). */
export async function checkOriginals(
  s: ProjectStore,
  sessionId: Id,
  opts: {
    video: boolean;
    onProgress?: (done: number, total: number, fileName: string) => void;
    onBytes?: (done: number, total: number, fileName: string) => void;
    signal?: AbortSignal;
  },
): Promise<OriginalsCheck> {
  const sources = s.listSources(sessionId);
  const { video, ...rest } = opts;
  const checks = await checkSources(sources, { cache: hashCache, ...rest });
  return summarize(sources, checks, video);
}

/**
 * Without reading the files: is anything missing that the export needs? Safeguard in the main process in case the UI
 * skipped the check.
 *
 * @returns Short labels of the sources the export cannot do without; empty when nothing blocks it.
 */
export function exportBlockers(s: ProjectStore, sessionId: Id, video: boolean): string[] {
  const sources = s.listSources(sessionId);
  const states = readQuickStates(sources);
  const { blocking } = exportVerdict(sources, [...states.values()], { video });
  return blocking.map((c) => sources.find((x) => x.id === c.sourceId)?.label ?? "?");
}

/** Ids of the sources the audio analysis has to skip, with the reason. */
export function unreachableForAnalysis(s: ProjectStore, sessionId: Id): Map<Id, FeldspurError> {
  const out = new Map<Id, FeldspurError>();
  for (const src of s.listSources(sessionId)) {
    if (src.kind !== "audio" && src.kind !== "video") continue;
    const c = quickCheck(src, hashCache);
    if (c.state === "missing" || c.state === "unreadable") {
      out.set(src.id, E.originalUnreachable({ fileName: src.fileName }, { detail: c.mismatch?.kind }));
    }
  }
  return out;
}

/**
 * Link a source to a chosen file. Only with a matching checksum; otherwise an error with the reason. Returns the
 * session id.
 */
export async function relinkFile(s: ProjectStore, sourceId: Id, path: string): Promise<Id> {
  const src = s.getSource(sourceId);
  if (path === src.originalPath && quickCheck(src, hashCache).state === "ok") return src.sessionId;
  const v = await verifyOriginal(src, path, hashCache);
  if (!v.ok) {
    const code = v.reason.kind === "noAccess" ? v.reason.code : "";
    throw E.notTheOriginal({ label: src.label, reason: v.reason.kind, code });
  }
  s.history.record(RELINK_LABEL, () => s.updateSource(sourceId, { originalPath: path }));
  return src.sessionId;
}

/**
 * Search a folder for missing or changed originals of a session and relink all with a matching checksum in one step.
 */
export async function searchOriginals(
  s: ProjectStore,
  sessionId: Id,
  dir: string,
  onProgress?: (scannedCount: number, phase: "searching" | "checking", fileName: string) => void,
): Promise<OriginalsSearch> {
  return searchOriginalsAmong(s, s.listSources(sessionId), dir, onProgress);
}

/**
 * Search a folder for those of `sources` whose original is missing or changed, and relink all with a matching checksum
 * as one step of the history.
 */
export async function searchOriginalsAmong(
  s: ProjectStore,
  sources: Source[],
  dir: string,
  onProgress?: (scannedCount: number, phase: "searching" | "checking", fileName: string) => void,
): Promise<OriginalsSearch> {
  // First the quick check (missing, size differs), then the checksum for the rest: otherwise an original of the same
  // size but changed would go unnoticed.
  const checks = await checkSources(sources, { cache: hashCache });
  const open = new Set(checks.filter((c) => NEEDS_RELINK.has(c.state)).map((c) => c.sourceId));
  const wanted = sources.filter((x) => open.has(x.id));
  if (!wanted.length) return { relinked: [], rejected: [], stillMissing: [], scannedCount: 0, truncated: false };
  const r = await findOriginals(wanted, dir, { cache: hashCache, onProgress });
  if (r.found.length) {
    s.history.record(r.found.length === 1 ? RELINK_LABEL : `${r.found.length} Originaldateien neu verknüpft`, () => {
      for (const f of r.found) s.updateSource(f.sourceId, { originalPath: f.path });
    });
  }
  const label = (id: Id) => sources.find((x) => x.id === id)?.label ?? "?";
  const found = new Set(r.found.map((f) => f.sourceId));
  return {
    relinked: r.found.map((f) => ({ label: label(f.sourceId), path: f.path })),
    rejected: r.rejected.map((x) => ({ label: label(x.sourceId), path: x.path, reason: x.reason })),
    stillMissing: wanted.filter((x) => !found.has(x.id)).map((x) => x.label),
    scannedCount: r.scanned,
    truncated: r.truncated,
  };
}

/**
 * Take the file now at a source's path as its original (“Neue Fassung übernehmen”): its size and checksum replace the
 * ones from collecting. Times, transcript and notes stay as they are. One step of the history.
 *
 * @returns The id of the source's session.
 */
export async function acceptNewVersion(s: ProjectStore, sourceId: Id): Promise<Id> {
  const src = s.getSource(sourceId);
  let size: number;
  let sha256: string;
  try {
    const st = await stat(src.originalPath);
    size = st.size;
    sha256 = await hashCache.hash({ path: src.originalPath, size: st.size, mtimeMs: st.mtimeMs });
  } catch (cause) {
    throw E.originalUnreachable({ fileName: src.fileName }, { cause });
  }
  log("originals", `${src.label} new version taken over: ${src.originalPath} (${size} bytes)`);
  s.history.record(NEW_VERSION_LABEL, () => s.updateSource(sourceId, { sizeBytes: size, sha256 }));
  return src.sessionId;
}

/** Every source of the project, session by session. */
export function listAllSources(s: ProjectStore): Source[] {
  return s.listSessions().flatMap((session) => s.listSources(session.id));
}

/**
 * When collecting: an existing file (same checksum) whose stored original is missing gets the new path. Collecting has
 * just computed the checksum, so it is certainly the original. Returns the number of relinked sources.
 */
export function relinkDuplicates(s: ProjectStore, duplicates: { path: string; existing: Source }[]): number {
  const todo = duplicates.filter(
    (d) => d.path !== d.existing.originalPath && NEEDS_RELINK.has(quickCheck(d.existing, hashCache).state),
  );
  if (!todo.length) return 0;
  s.history.record(todo.length === 1 ? RELINK_LABEL : `${todo.length} Originaldateien neu verknüpft`, () => {
    for (const d of todo) s.updateSource(d.existing.id, { originalPath: d.path });
  });
  return todo.length;
}
