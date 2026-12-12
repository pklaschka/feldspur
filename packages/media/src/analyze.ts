/**
 * Analyse a session's audio tracks and suggest anchors. Results
 * are cached in the project file; already analysed sources
 * are skipped as long as the method has not changed.
 *
 * Context: “Abgleichen” (sync) step. The main process starts `analyzeSession` via IPC `analyze`
 * (`apps/desktop/src/main/ipc/sync.ts`). The computing lives in `packages/media/src/audio.ts` (envelope, idle gaps) and
 * `packages/media/src/sync.ts` (anchor suggestions); here it is connected to the project file (`ProjectStore`). The
 * other functions read the stored results back: episodes and speech level for the view
 * (`apps/desktop/src/main/view.ts`), the session transcript and the export.
 */
import {
  computeEpisodes,
  resolveTimeline,
  type AudioAnalysis,
  type EpisodeResult,
  type Id,
  type Interval,
  type ProjectStore,
  type ResolveInput,
  type ResolveResult,
  speechLevelDb,
} from "@feldspur/core";
import {
  audioLevelOf,
  computeEnvelope,
  detectIdle,
  packEnvelope,
  unpackEnvelope,
  type AudioLevel,
  type Envelope,
  type IdleOptions,
} from "./audio.ts";
import { proposeAnchors, type AnchorProposal } from "./sync.ts";
import { nowIso } from "@feldspur/core/time";
import { defineErrors, type ErrorsOf, type FeldspurError, outside } from "@feldspur/core/errors";

const E = defineErrors("media/analyze", {
  sourceUnreadable: outside<{ fileName: string }>(),
});
/** Errors from this module; their texts are in `apps/desktop/src/renderer/errors/texts/`. */
export type AnalyzeErrors = ErrorsOf<typeof E>;

/** Increase when the envelope or idle detection changes. */
export const ANALYSIS_VERSION = 1;

export interface AnalyzeOptions extends IdleOptions {
  onProgress?: (done: number, total: number, fileName: string) => void;
  /** Sources that cannot be read (e.g. original file missing), with error: appear under failed. */
  skip?: Map<Id, FeldspurError>;
  /** Cancel: analyzeSession throws an AbortError; already analysed sources stay stored. */
  signal?: AbortSignal;
}

/** Store a source's envelope, idle gaps and speech level in the project file (analysis and loudness measurement). */
function saveAnalysis(store: ProjectStore, sourceId: Id, envelope: Envelope, idle: ReturnType<typeof detectIdle>) {
  const analysis = {
    sourceId,
    envelope: packEnvelope(envelope),
    envelopeRate: envelope.rate,
    noiseFloorDb: idle.noiseFloorDb,
    idle: idle.idle,
    loudInIdle: idle.loudInIdle,
    speechLevelDb: speechLevelDb(envelope.db),
    version: ANALYSIS_VERSION,
    analyzedAt: nowIso(),
  };
  store.saveAudioAnalysis(analysis);
  return analysis;
}

export interface AnalyzeResult {
  /** Newly analysed sources; those taken from the cache do not count. */
  analyzed: number;
  /** Audio and video sources of the session, whether newly analysed, taken over or failed. */
  total: number;
  /**
   * Sources without analysis, each with an error: the one from `skip` or `media/analyze.sourceUnreadable` with the
   * cause. Whoever shows them combines them into an aggregate error.
   */
  failed: { sourceId: Id; error: FeldspurError }[];
  proposals: AnchorProposal[];
}

/**
 * Analyse all audio and video sources of a session (`FieldSession`) and suggest anchors from them. The suggestions
 * replace all previous unconfirmed suggestions of the session; confirmed anchors stay.
 */
export async function analyzeSession(
  store: ProjectStore,
  sessionId: Id,
  options: AnalyzeOptions = {},
): Promise<AnalyzeResult> {
  const sources = store.listSources(sessionId).filter((s) => s.kind === "audio" || s.kind === "video");
  const existing = new Map(store.listAudioAnalyses(sessionId).map((a) => [a.sourceId, a]));
  const envelopes = new Map<Id, Envelope>();
  const failed: AnalyzeResult["failed"] = [];
  let analyzed = 0;

  for (const [i, s] of sources.entries()) {
    options.signal?.throwIfAborted();
    options.onProgress?.(i, sources.length, s.fileName);
    const cached = existing.get(s.id);
    if (cached && cached.version === ANALYSIS_VERSION) {
      const envelope = unpackEnvelope(cached.envelope, cached.envelopeRate);
      envelopes.set(s.id, envelope);
      // Older analyses without speech level: fill in from the stored envelope (as in `speechLevels`).
      if (cached.speechLevelDb === null)
        store.saveAudioAnalysis({ ...cached, speechLevelDb: speechLevelDb(envelope.db) });
      continue;
    }
    const skipped = options.skip?.get(s.id);
    if (skipped) {
      failed.push({ sourceId: s.id, error: skipped });
      continue;
    }
    try {
      const envelope = await computeEnvelope(s.originalPath, { signal: options.signal });
      saveAnalysis(store, s.id, envelope, detectIdle(envelope, options));
      envelopes.set(s.id, envelope);
      analyzed++;
    } catch (e) {
      if (options.signal?.aborted) throw e;
      failed.push({ sourceId: s.id, error: E.sourceUnreadable({ fileName: s.fileName }, { cause: e }) });
    }
  }
  options.signal?.throwIfAborted();
  options.onProgress?.(sources.length, sources.length, "");

  const input = store.loadResolveInput(sessionId);
  const resolvedTimeline = resolveTimeline(input);
  const proposals = proposeAnchors({ ...input, resolvedTimeline, envelopes });
  store.replaceProposedAnchors(
    sessionId,
    proposals.map((p) => ({
      sessionId,
      kind: p.method,
      a: { sourceId: p.refSourceId, atMediaMs: p.refAtMs },
      b: { sourceId: p.sourceId, atMediaMs: p.atMs },
      // Claps are sharper than comparing whole audio tracks.
      // Confidence: “high” lands in 0.5 … 1, everything else in 0 … 0.5.
      uncertaintyMs: p.method === "clap" ? 20 : 50,
      confidence: Math.round(Math.min(1, p.confidence === "high" ? 0.5 + p.score / 2 : p.score / 2) * 100) / 100,
      note:
        p.method === "clap"
          ? `${p.votes} ${p.votes === 1 ? "Klatscher" : "Klatscher passen"} zusammen`
          : "Tonspuren stimmen überein",
    })),
  );
  return { analyzed, total: sources.length, failed, proposals };
}

/**
 * A session's episodes from stored analysis, manual adjustments and current time resolution.
 * Whoever has already loaded time resolution or analyses passes them along, so nothing is computed twice.
 */
export function getSessionEpisodes(
  store: ProjectStore,
  sessionId: Id,
  known: { input?: ResolveInput; resolvedTimeline?: ResolveResult; analyses?: AudioAnalysis[] } = {},
): EpisodeResult {
  const input = known.input ?? store.loadResolveInput(sessionId);
  const resolvedTimeline = known.resolvedTimeline ?? resolveTimeline(input);
  const analyses = known.analyses ?? store.listAudioAnalyses(sessionId);
  const idle = new Map<Id, Interval[]>(analyses.map((a) => [a.sourceId, a.idle]));
  return computeEpisodes(input.sources, resolvedTimeline, idle, { edits: store.listEpisodeEdits(sessionId) });
}

/**
 * Speech level per source (for loudness matching). Older analyses without level are recomputed from
 * the stored envelope and stored. Sources that were not analysed are missing.
 */
export function speechLevels(
  store: ProjectStore,
  sessionId: Id,
  analyses: AudioAnalysis[] = store.listAudioAnalyses(sessionId),
): Map<Id, number | null> {
  const out = new Map<Id, number | null>();
  for (const a of analyses) {
    let level = a.speechLevelDb;
    if (level === null) {
      level = speechLevelDb(unpackEnvelope(a.envelope, a.envelopeRate).db);
      if (level !== null) store.saveAudioAnalysis({ ...a, speechLevelDb: level });
    }
    out.set(a.sourceId, level);
  }
  return out;
}

/** Only measure a source's level (without anchor suggestions), e.g. before exporting. */
export async function measureSource(
  store: ProjectStore,
  sourceId: Id,
  options: { signal?: AbortSignal } = {},
): Promise<number | null> {
  const s = store.getSource(sourceId);
  const envelope = await computeEnvelope(s.originalPath, options);
  return saveAnalysis(store, s.id, envelope, detectIdle(envelope)).speechLevelDb;
}

/**
 * Loudness matching of all audio and video sources of a session, as it applies in the montage
 * video. With measureMissing, sources on “automatic” that have no level yet are
 * measured first (decodes the whole file).
 */
export async function sessionLevels(
  store: ProjectStore,
  sessionId: Id,
  options: { measureMissing?: boolean; onProgress?: (done: number, total: number) => void; signal?: AbortSignal } = {},
): Promise<Map<Id, AudioLevel | null>> {
  const sources = store.listSources(sessionId).filter((s) => s.kind === "audio" || s.kind === "video");
  const measured = speechLevels(store, sessionId);
  if (options.measureMissing) {
    const missing = sources.filter((s) => s.levelMode === "auto" && !measured.has(s.id));
    for (const [i, s] of missing.entries()) {
      options.signal?.throwIfAborted();
      options.onProgress?.(i, missing.length);
      // Unreadable files stay unchanged; the montage video does not fail because of them. A cancellation does.
      const level = await measureSource(store, s.id, { signal: options.signal }).catch((e: unknown) => {
        if (options.signal?.aborted) throw e;
        return null;
      });
      measured.set(s.id, level);
    }
    if (missing.length) options.onProgress?.(missing.length, missing.length);
  }
  return new Map(sources.map((s) => [s.id, audioLevelOf(s, measured.get(s.id) ?? null)]));
}

/** “+12,0 dB, Kompressor” for companion log and UI. */
export function levelText(level: AudioLevel | null | undefined): string {
  if (!level) return "unverändert";
  const db = `${level.gainDb >= 0 ? "+" : "−"}${Math.abs(level.gainDb).toFixed(1).replace(".", ",")} dB`;
  return level.compress ? `${db}, Kompressor` : db;
}
