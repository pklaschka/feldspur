/**
 * Analyse a session's audio tracks and suggest anchors. Results
 * are cached in the project file; already analysed sources
 * are skipped as long as the method has not changed.
 *
 * Context: “Abgleichen” (sync) step. The main process starts `analyzeSession` via IPC `analyze`
 * (`apps/desktop/src/main/ipc/sync.ts`). The computing lives in `packages/media/src/analysis/audio.ts` (envelope, idle gaps) and
 * `packages/media/src/analysis/sync.ts` (anchor suggestions); here it is connected to the project file (`ProjectStore`). The
 * other functions read the stored results back: episodes and volume level for the view
 * (`apps/desktop/src/main/view/view.ts`), the session transcript and the export.
 */
import { roundToDecimals } from "@feldspur/core/round";
import {
  computeEpisodes,
  resolveTimeline,
  type AudioAnalysis,
  type EpisodeResult,
  type Id,
  type MediaRange,
  type ProjectStore,
  type ResolveInput,
  type ResolveResult,
  type Source,
  type AppliedVolume,
  getAppliedVolume,
  getVolumeLevelDb,
  getVolumeSetting,
} from "@feldspur/core";
import { computeEnvelope, detectIdle, packEnvelope, unpackEnvelope, type Envelope, type IdleOptions } from "./audio.ts";
import { isRecordingWithSound } from "../import/index.ts";
import { searchAnchors, type AnchorProposal, type AnchorSearchIssue } from "./sync.ts";
import { getNowIso } from "@feldspur/core/time";
import { defineErrors, type ErrorsOf, type FeldspurError, defineOutsideError } from "@feldspur/core/errors";

export interface AnalyzeOptions extends IdleOptions {
  onProgress?: (done: number, total: number, fileName: string) => void;
  /** Sources that cannot be read (e.g. original file missing), with error: appear under failed. */
  skip?: Map<Id, FeldspurError>;
  /** Cancel: analyzeSession throws an AbortError; already analysed sources stay stored. */
  abortSignal?: AbortSignal;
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
  /** Why no two recordings were compared; `null` once at least two were. */
  anchorSearchIssue: AnchorSearchIssue | null;
}

/** The episodes a montage is planned from (`getMontageEpisodes`). */
export interface MontageEpisodes {
  episodeResult: EpisodeResult;
  /** Whether all recordings counted as pauses; `episodeResult` then has them as they ran. */
  hasOnlyPauses: boolean;
}

const E = defineErrors("media/analyze", {
  sourceUnreadable: defineOutsideError<{ fileName: string }>(),
});
/** Errors from this module; their texts are in `apps/desktop/src/renderer/errors/texts/`. */
export type AnalyzeErrors = ErrorsOf<typeof E>;

/** Increase when the envelope or idle detection changes. */
export const ANALYSIS_VERSION = 1;

/**
 * Analyse all audio and video sources of a session (`FieldSession`) and suggest anchors from them. The suggestions
 * replace all previous unconfirmed suggestions of the session; confirmed anchors stay.
 */
export async function analyzeSession(
  store: ProjectStore,
  sessionId: Id,
  options: AnalyzeOptions = {},
): Promise<AnalyzeResult> {
  const sources = store
    .listSources(sessionId)
    .filter((source) => source.sourceKind === "audio" || source.sourceKind === "video");
  const existing = new Map(store.listAudioAnalyses(sessionId).map((analysis) => [analysis.sourceId, analysis]));
  const envelopes = new Map<Id, Envelope>();
  const failed: AnalyzeResult["failed"] = [];
  let analyzed = 0;

  for (const [index, source] of sources.entries()) {
    options.abortSignal?.throwIfAborted();
    options.onProgress?.(index, sources.length, source.fileName);
    const cached = existing.get(source.id);
    if (cached && cached.version === ANALYSIS_VERSION) {
      const envelope = unpackEnvelope(cached.envelope, cached.envelopeRate);
      envelopes.set(source.id, envelope);
      // Older analyses without volume level: fill in from the stored envelope (as in `getVolumeLevels`).
      if (cached.volumeLevelDb === null)
        store.saveAudioAnalysis({ ...cached, volumeLevelDb: getVolumeLevelDb(envelope.db) });
      continue;
    }
    const skipped = options.skip?.get(source.id);
    if (skipped) {
      failed.push({ sourceId: source.id, error: skipped });
      continue;
    }
    try {
      const envelope = await computeEnvelope(source.originalPath, { abortSignal: options.abortSignal });
      saveAnalysis(store, source.id, envelope, detectIdle(envelope, options));
      envelopes.set(source.id, envelope);
      analyzed++;
    } catch (error) {
      if (options.abortSignal?.aborted) throw error;
      failed.push({ sourceId: source.id, error: E.sourceUnreadable({ fileName: source.fileName }, { cause: error }) });
    }
  }
  options.abortSignal?.throwIfAborted();
  options.onProgress?.(sources.length, sources.length, "");

  const input = store.loadResolveInput(sessionId);
  const resolvedTimeline = resolveTimeline(input);
  const { proposals, anchorSearchIssue } = searchAnchors({ ...input, resolvedTimeline, envelopes });
  store.replaceProposedAnchors(
    sessionId,
    proposals.map((proposal) => ({
      sessionId,
      kind: proposal.method,
      a: { sourceId: proposal.refSourceId, atMediaMs: proposal.refAtMediaMs },
      b: { sourceId: proposal.sourceId, atMediaMs: proposal.atMediaMs },
      // A sharp sound marks a moment more exactly than a comparison of whole audio tracks.
      // Confidence: “high” is mapped to 0.5 … 1, everything else to 0 … 0.5.
      uncertaintyMs: proposal.method === "sharp-sound" ? 20 : 50,
      confidence: roundToDecimals(
        Math.min(1, proposal.confidence === "high" ? 0.5 + proposal.score / 2 : proposal.score / 2),
        2,
      ),
      // Values, no sentence: the card of the anchor words how it was found in the language of the UI. The note stays
      // for what the researcher writes.
      matchingSharpSoundCount: proposal.method === "sharp-sound" ? proposal.votes : null,
    })),
  );
  return { analyzed, total: sources.length, failed, proposals, anchorSearchIssue };
}

/**
 * A session's episodes from stored analysis, manual adjustments and current time resolution.
 * Whoever has already loaded time resolution or analyses passes them along, so nothing is computed twice.
 */
export function getSessionEpisodes(
  store: ProjectStore,
  sessionId: Id,
  known: { timelineInput?: ResolveInput; resolvedTimeline?: ResolveResult; analyses?: AudioAnalysis[] } = {},
): EpisodeResult {
  const timelineInput = known.timelineInput ?? store.loadResolveInput(sessionId);
  const resolvedTimeline = known.resolvedTimeline ?? resolveTimeline(timelineInput);
  const analyses = known.analyses ?? store.listAudioAnalyses(sessionId);
  const idle = new Map<Id, MediaRange[]>(analyses.map((analysis) => [analysis.sourceId, analysis.idle]));
  return computeEpisodes(timelineInput.sources, resolvedTimeline, idle, { edits: store.listEpisodeEdits(sessionId) });
}

/**
 * The episodes for a montage. If there are recordings on the timeline but none of them counts as an episode, because
 * their sound is even throughout and passes for a pause (rain, a fan), the montage would show nothing of them: then the
 * recordings count as they ran, without pauses. What was cut out by hand stays out.
 */
export function getMontageEpisodes(
  store: ProjectStore,
  sessionId: Id,
  known: { timelineInput: ResolveInput; resolvedTimeline: ResolveResult; analyses: AudioAnalysis[] },
): MontageEpisodes {
  const episodeResult = getSessionEpisodes(store, sessionId, known);
  if (episodeResult.episodes.length) return { episodeResult, hasOnlyPauses: false };
  const recordingResult = getSessionEpisodes(store, sessionId, { ...known, analyses: [] });
  const hasOnlyPauses = recordingResult.episodes.length > 0;
  return { episodeResult: hasOnlyPauses ? recordingResult : episodeResult, hasOnlyPauses };
}

/**
 * Volume level per source (for loudness matching). Older analyses without level are recomputed from
 * the stored envelope and stored. Sources that were not analysed are missing.
 */
export function getVolumeLevels(
  store: ProjectStore,
  sessionId: Id,
  analyses: AudioAnalysis[] = store.listAudioAnalyses(sessionId),
): Map<Id, number | null> {
  const out = new Map<Id, number | null>();
  for (const analysis of analyses) {
    let level = analysis.volumeLevelDb;
    if (level === null) {
      level = getVolumeLevelDb(unpackEnvelope(analysis.envelope, analysis.envelopeRate).db);
      if (level !== null) store.saveAudioAnalysis({ ...analysis, volumeLevelDb: level });
    }
    out.set(analysis.sourceId, level);
  }
  return out;
}

/** Only measure a source's volume level (without anchor suggestions), e.g. before exporting. */
export async function measureSource(
  store: ProjectStore,
  sourceId: Id,
  options: { abortSignal?: AbortSignal } = {},
): Promise<number | null> {
  const source = store.getSource(sourceId);
  const envelope = await computeEnvelope(source.originalPath, options);
  return saveAnalysis(store, source.id, envelope, detectIdle(envelope)).volumeLevelDb;
}

/**
 * Measures the volume level of every audio and video source of a session that is on “automatic” and has none yet,
 * one after the other (decodes each whole file). In a session that forms episodes those set by hand too: the same pass
 * finds the quiet stretches the episodes are cut at. A video without an audio track has nothing to measure. Finds no
 * anchor suggestions.
 *
 * @param options.onProgress Called before each source, with the file name, and once all are done (empty name).
 * @returns `total`: how many sources were to measure; `errors`: one per source whose file could not be read (those
 *   stay unmeasured). A cancellation throws.
 */
export async function measureMissingVolumeLevels(
  store: ProjectStore,
  sessionId: Id,
  options: { abortSignal?: AbortSignal; onProgress?: (done: number, total: number, fileName: string) => void } = {},
): Promise<{ total: number; errors: FeldspurError[] }> {
  const volumeLevelDbBySourceId = getVolumeLevels(store, sessionId);
  const formsEpisodes = store.getSession(sessionId).episodes;
  const unmeasuredSources = store
    .listSources(sessionId)
    .filter(isRecordingWithSound)
    .filter((source) => formsEpisodes || getVolumeSetting(source).volumeMode === "auto")
    .filter((source) => !volumeLevelDbBySourceId.has(source.id));
  const errors: FeldspurError[] = [];
  for (const [index, source] of unmeasuredSources.entries()) {
    options.abortSignal?.throwIfAborted();
    options.onProgress?.(index, unmeasuredSources.length, source.fileName);
    try {
      await measureSource(store, source.id, { abortSignal: options.abortSignal });
    } catch (error) {
      if (options.abortSignal?.aborted) throw error;
      errors.push(E.sourceUnreadable({ fileName: source.fileName }, { cause: error }));
    }
  }
  options.onProgress?.(unmeasuredSources.length, unmeasuredSources.length, "");
  return { total: unmeasuredSources.length, errors };
}

/**
 * The applied volume of all audio and video sources of a session, as it applies in the montage video (`null` = sound
 * unchanged). With measureMissing, sources on “automatic” that have no volume level yet are measured first (decodes the
 * whole file).
 */
export async function getSessionAppliedVolumes(
  store: ProjectStore,
  sessionId: Id,
  options: {
    measureMissing?: boolean;
    onProgress?: (done: number, total: number) => void;
    abortSignal?: AbortSignal;
  } = {},
): Promise<Map<Id, AppliedVolume | null>> {
  const sources = store
    .listSources(sessionId)
    .filter((source) => source.sourceKind === "audio" || source.sourceKind === "video");
  const volumeLevelDbBySourceId = getVolumeLevels(store, sessionId);
  if (options.measureMissing) {
    const unmeasuredSources = sources.filter(
      (source) =>
        isRecordingWithSound(source) &&
        getVolumeSetting(source).volumeMode === "auto" &&
        !volumeLevelDbBySourceId.has(source.id),
    );
    for (const [index, source] of unmeasuredSources.entries()) {
      options.abortSignal?.throwIfAborted();
      options.onProgress?.(index, unmeasuredSources.length);
      // Unreadable files stay unchanged; the montage video does not fail because of them. A cancellation does.
      const volumeLevelDb = await measureSource(store, source.id, { abortSignal: options.abortSignal }).catch(
        (error: unknown) => {
          if (options.abortSignal?.aborted) throw error;
          return null;
        },
      );
      volumeLevelDbBySourceId.set(source.id, volumeLevelDb);
    }
    if (unmeasuredSources.length) options.onProgress?.(unmeasuredSources.length, unmeasuredSources.length);
  }
  return toAppliedVolumes(sources, volumeLevelDbBySourceId);
}

/** Like `getSessionAppliedVolumes` without measuring: with the volume levels known so far, at once. */
export function getKnownAppliedVolumes(store: ProjectStore, sessionId: Id): Map<Id, AppliedVolume | null> {
  const sources = store
    .listSources(sessionId)
    .filter((source) => source.sourceKind === "audio" || source.sourceKind === "video");
  return toAppliedVolumes(sources, getVolumeLevels(store, sessionId));
}

/**
 * “Anhebung 12,0 dB, Kompressor” for the companion log. It begins with a word: “+12,0 dB” would be a formula to Excel.
 */
export function formatAppliedVolumeText(appliedVolume: AppliedVolume | null | undefined): string {
  if (!appliedVolume) return "unverändert";
  const { gainDb } = appliedVolume;
  const db = `${gainDb >= 0 ? "Anhebung" : "Absenkung"} ${Math.abs(gainDb).toFixed(1).replace(".", ",")} dB`;
  return appliedVolume.isVolumeCompressed ? `${db}, Kompressor` : db;
}

/** Store a source's envelope, idle gaps and volume level in the project file (analysis and loudness measurement). */
function saveAnalysis(store: ProjectStore, sourceId: Id, envelope: Envelope, idle: ReturnType<typeof detectIdle>) {
  const analysis = {
    sourceId,
    envelope: packEnvelope(envelope),
    envelopeRate: envelope.rate,
    noiseFloorDb: idle.noiseFloorDb,
    idle: idle.idle,
    loudInIdle: idle.loudInIdle,
    volumeLevelDb: getVolumeLevelDb(envelope.db),
    version: ANALYSIS_VERSION,
    analyzedAt: getNowIso(),
  };
  store.saveAudioAnalysis(analysis);
  return analysis;
}

/** The applied volume per source from its setting and its volume level; not measured counts as `null`. */
function toAppliedVolumes(
  sources: readonly Source[],
  volumeLevelDbBySourceId: ReadonlyMap<Id, number | null>,
): Map<Id, AppliedVolume | null> {
  return new Map(
    sources.map((source) => [
      source.id,
      getAppliedVolume(getVolumeSetting(source), volumeLevelDbBySourceId.get(source.id) ?? null),
    ]),
  );
}
