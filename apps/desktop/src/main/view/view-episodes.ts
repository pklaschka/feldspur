/**
 * The session's episodes in its view (`view.ts`): the stretches in which recordings run (`EpisodeView`) and the gaps
 * between them with what else lies there (`GapView`). Only when the session shows episodes and its audio tracks are
 * analysed.
 */
import type { Id, PlainDateTimeMs } from "@feldspur/core";
import { getSessionEpisodes, isRecordingWithSound } from "@feldspur/media";
import type { EpisodeView, GapView } from "../../shared/api/index.ts";
import type { SessionViewBasis } from "./view-basis.ts";

/**
 * The episodes and the gaps between them.
 *
 * @returns `episodes` null while the session shows no episodes or no audio track is analysed yet, or there is
 *   no recording; `gaps` then empty.
 */
export function getEpisodeAndGapViews(basis: SessionViewBasis): { episodes: EpisodeView[] | null; gaps: GapView[] } {
  const { timelineInput, resolvedTimeline, analyses } = basis;
  const recordings = timelineInput.sources.filter(
    (source) => source.sourceKind === "audio" || source.sourceKind === "video",
  );
  // Videos without an audio track have nothing to analyse: if there are no others, the episodes are as they run.
  const isAnalysisAwaited = !analyses.length && (recordings.length === 0 || recordings.some(isRecordingWithSound));
  if (!timelineInput.session.episodes || isAnalysisAwaited) return { episodes: null, gaps: [] };
  const sessionEpisodes = getSessionEpisodes(basis.store, basis.sessionId, {
    timelineInput,
    resolvedTimeline,
    analyses,
  });
  const getSourceLabel = (sourceId: Id) => basis.sourceById.get(sourceId)?.label ?? "?";
  const loudSpotsPlainDateTimeMs = getLoudSpotsPlainDateTimeMs(basis);
  return {
    episodes: sessionEpisodes.episodes.map((episode) => ({
      index: episode.index,
      startPlainDateTimeMs: episode.startPlainDateTimeMs,
      endPlainDateTimeMs: episode.endPlainDateTimeMs,
      sourceLabels: episode.sourceIds.map(getSourceLabel).sort(),
    })),
    gaps: sessionEpisodes.gaps.map((gap) => ({
      startPlainDateTimeMs: gap.startPlainDateTimeMs,
      endPlainDateTimeMs: gap.endPlainDateTimeMs,
      sourceIds: gap.sourceIds,
      diaryEntryIds: gap.diaryEntryIds,
      loudAtPlainDateTimeMs: loudSpotsPlainDateTimeMs
        .filter(
          (loudSpotPlainDateTimeMs) =>
            loudSpotPlainDateTimeMs >= gap.startPlainDateTimeMs && loudSpotPlainDateTimeMs <= gap.endPlainDateTimeMs,
        )
        .sort((a, b) => a - b),
    })),
  };
}

/** Loud spots within idle gaps of the analysed recordings, on the timeline. */
function getLoudSpotsPlainDateTimeMs(basis: SessionViewBasis): PlainDateTimeMs[] {
  return basis.analyses.flatMap((analysis) => {
    const startPlainDateTimeMs = basis.resolvedTimeline.placements.get(analysis.sourceId)?.startPlainDateTimeMs;
    return startPlainDateTimeMs === undefined
      ? []
      : analysis.loudInIdle.map((loudSpot) => startPlainDateTimeMs + loudSpot.atMediaMs);
  });
}
