/**
 * The originals of the whole project, for the page “Originaldateien” in “Projekt und Datensatz”: the state of the files
 * per folder, which originals are missing, unreadable or have changed, and a full check of all of them. Without
 * Electron, so it can be tested directly; checking a single session and relinking live in `originals.ts`.
 *
 * When the last full check ran is kept in memory per open project, like the checksums themselves: it is not research
 * data and is not written into the project file.
 */
import { dirname } from "node:path";
import type { FieldSession, Id, ProjectStore, Source } from "@feldspur/core";
import { getNowIso } from "@feldspur/core/time";
import { checkSources, type FileCheck } from "@feldspur/media";
import type { OriginalAtRisk, OriginalsFolder, ProjectOriginals } from "../../shared/api/index.ts";
import { getAllSources, hashCache, getQuickFileChecks } from "./originals.ts";

/** When every original of a project was last read in full, as an ISO time. */
const lastCheckedAt = new WeakMap<ProjectStore, string>();

/**
 * Read every original of the project again and compare size and checksum (“Alle Prüfsummen prüfen”).
 *
 * @param opts.onProgress Files done, all files, and the session and name of the file in hand.
 * @returns The new state, as `getProjectOriginals` gives it.
 */
export async function checkProjectOriginals(
  store: ProjectStore,
  options: {
    onProgress?: (done: number, total: number, sessionId: string, fileName: string) => void;
    abortSignal?: AbortSignal;
  } = {},
): Promise<ProjectOriginals> {
  const sources = getAllSources(store);
  await checkSources(sources, {
    cache: hashCache,
    abortSignal: options.abortSignal,
    onProgress: (done, total, fileName) => options.onProgress?.(done, total, sources[done]?.sessionId ?? "", fileName),
  });
  lastCheckedAt.set(store, getNowIso());
  return getProjectOriginals(store);
}

/** The state of the project's originals, from the quick check (and the checksums known from earlier checks). */
export function getProjectOriginals(store: ProjectStore): ProjectOriginals {
  const sources = getAllSources(store);
  const checks = getQuickFileChecks(sources);
  return {
    total: sources.length,
    folders: groupByFolder(sources, checks, store.listSessions()),
    atRisk: findAtRisk(sources, checks),
    checkedAt: lastCheckedAt.get(store) ?? null,
  };
}

/** The folders of the sources, each with its counts; sessions in their order, folders by path. */
function groupByFolder(sources: Source[], checks: Map<Id, FileCheck>, sessions: FieldSession[]): OriginalsFolder[] {
  const order = new Map(sessions.map((session, index) => [session.id, index]));
  const folderSummaryByPath = new Map<string, OriginalsFolder>();
  for (const source of sources) {
    const folderPath = dirname(source.originalPath);
    const folderSummary = folderSummaryByPath.get(folderPath) ?? {
      path: folderPath,
      sessionIds: [],
      fileCount: 0,
      missingCount: 0,
      changedCount: 0,
      uncheckedCount: 0,
    };
    folderSummaryByPath.set(folderPath, folderSummary);
    if (!folderSummary.sessionIds.includes(source.sessionId)) folderSummary.sessionIds.push(source.sessionId);
    folderSummary.fileCount++;
    const state = checks.get(source.id)?.state;
    if (state === "missing" || state === "unreadable") folderSummary.missingCount++;
    if (state === "changed") folderSummary.changedCount++;
    if (state === "unchecked") folderSummary.uncheckedCount++;
  }
  const folderSummaries = [...folderSummaryByPath.values()];
  for (const folderSummary of folderSummaries)
    folderSummary.sessionIds.sort((a, b) => (order.get(a) ?? 0) - (order.get(b) ?? 0));
  return folderSummaries.toSorted((a, b) => a.path.localeCompare(b.path));
}

/** The sources whose original is missing, unreadable or has changed, each with the reason. */
function findAtRisk(sources: Source[], checks: Map<Id, FileCheck>): OriginalAtRisk[] {
  return sources.flatMap((source): OriginalAtRisk[] => {
    const fileCheck = checks.get(source.id);
    if (!fileCheck || fileCheck.state === "ok" || fileCheck.state === "unchecked") return [];
    const state = fileCheck.state === "changed" ? "changed" : "missing";
    const { id: sourceId, sessionId, label, fileName } = source;
    return [{ sourceId, sessionId, label, fileName, state, mismatch: fileCheck.mismatch }];
  });
}
