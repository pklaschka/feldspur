/**
 * Adjust episodes by hand: drag boundaries on the timeline, turn loud spots into mini episodes. What is stored is a
 * stretch per recording (from the start of the file), never a time of day; so the adjustment moves along when the clock
 * sync changes later. Without Electron, so it can be tested directly.
 *
 * Belongs to the room “Zeitachse” (timeline, `src/renderer/rooms/timeline`), called from `ipc/review.ts`
 * (channels `episodes:…`). The episodes themselves are not stored: `getSessionEpisodes` in `packages/media` builds them
 * from the audio analysis and applies these adjustments. The UI speaks in times of day (ms); the conversion happens
 * here.
 */
import { resolveTimeline, type EpisodeEdit, type Id, type ProjectStore } from "@feldspur/core";
import { toMilliseconds, type PlainDateTimeMs } from "@feldspur/core/time";
import type { EpisodeEdge } from "../shared/api.ts";
import { createBugError, defineErrors, type ErrorsOf, state } from "@feldspur/core/errors";

const E = defineErrors("main/episodes", {
  noRecordingThere: state(),
  noRecordingAt: state(),
});
/** Errors from this module; their texts live in `apps/desktop/src/renderer/errors/texts/`. */
export type EpisodesErrors = ErrorsOf<typeof E>;

/** Half the length of a mini episode around a loud spot. */
const MINI_EPISODE_HALF_DURATION_MS = toMilliseconds({ seconds: 15 });

/** A stretch shorter than this is a slip of the pointer, not an adjustment: nothing is stored. */
const SHORTEST_EDIT_DURATION_MS = toMilliseconds({ milliseconds: 500 });

/** A stretch of the timeline, from its earlier to its later point. */
interface TimelineStretch {
  startPlainDateTimeMs: PlainDateTimeMs;
  endPlainDateTimeMs: PlainDateTimeMs;
}

/** Recordings with audio that run within `stretch`, with where they lie on the timeline. */
function findRunningRecordingsWithAudio(store: ProjectStore, sessionId: Id, stretch: TimelineStretch) {
  const input = store.loadResolveInput(sessionId);
  const resolvedTimeline = resolveTimeline(input);
  return input.sources.flatMap((source) => {
    if (source.kind !== "audio" && source.kind !== "video") return [];
    const placement = resolvedTimeline.placements.get(source.id);
    if (
      !placement ||
      placement.endPlainDateTimeMs <= stretch.startPlainDateTimeMs ||
      placement.startPlainDateTimeMs >= stretch.endPlainDateTimeMs
    )
      return [];
    return [
      {
        source,
        startPlainDateTimeMs: placement.startPlainDateTimeMs,
        endPlainDateTimeMs: placement.endPlainDateTimeMs,
      },
    ];
  });
}

/**
 * Store a stretch of the timeline as an adjustment on all recordings running there.
 *
 * @returns how many recordings got the adjustment; 0 if none runs there.
 */
function addEdit(store: ProjectStore, sessionId: Id, stretch: TimelineStretch, mode: EpisodeEdit["mode"]): number {
  const startPlainDateTimeMs = Math.round(stretch.startPlainDateTimeMs);
  const endPlainDateTimeMs = Math.round(stretch.endPlainDateTimeMs);
  const running = findRunningRecordingsWithAudio(store, sessionId, { startPlainDateTimeMs, endPlainDateTimeMs });
  for (const runningRecording of running) {
    store.addEpisodeEdit({
      sourceId: runningRecording.source.id,
      fromMediaMs: Math.max(0, startPlainDateTimeMs - runningRecording.startPlainDateTimeMs),
      toMediaMs:
        Math.min(runningRecording.endPlainDateTimeMs, endPlainDateTimeMs) - runningRecording.startPlainDateTimeMs,
      mode,
    });
  }
  return running.length;
}

/**
 * Move the boundary `edge` of an episode from `edgePlainDateTimeMs` to `movedEdgePlainDateTimeMs`. If the episode grows
 * (start earlier, end later), the stretch between the two is added, otherwise it is removed. If no recording lies
 * there, an episode cannot be enlarged: episodes only exist where something is running. A move shorter than
 * `SHORTEST_EDIT_DURATION_MS` stores nothing.
 */
export function moveEpisodeEdge(
  store: ProjectStore,
  sessionId: Id,
  edge: EpisodeEdge,
  edgePlainDateTimeMs: number,
  movedEdgePlainDateTimeMs: number,
): void {
  if (!Number.isFinite(edgePlainDateTimeMs) || !Number.isFinite(movedEdgePlainDateTimeMs))
    throw createBugError("main/episodes", "time of day is not a finite number");
  const grows =
    edge === "start" ? movedEdgePlainDateTimeMs < edgePlainDateTimeMs : movedEdgePlainDateTimeMs > edgePlainDateTimeMs;
  const stretch = {
    startPlainDateTimeMs: Math.min(edgePlainDateTimeMs, movedEdgePlainDateTimeMs),
    endPlainDateTimeMs: Math.max(edgePlainDateTimeMs, movedEdgePlainDateTimeMs),
  };
  if (stretch.endPlainDateTimeMs - stretch.startPlainDateTimeMs < SHORTEST_EDIT_DURATION_MS) return;
  const editCount = addEdit(store, sessionId, stretch, grows ? "include" : "exclude");
  if (!editCount && grows) throw E.noRecordingThere();
}

/** Short episode around a time of day, from all recordings running there. */
export function addEpisodeAround(store: ProjectStore, sessionId: Id, plainDateTimeMs: number): void {
  if (!Number.isFinite(plainDateTimeMs)) throw createBugError("main/episodes", "time of day is not a finite number");
  const stretch = {
    startPlainDateTimeMs: plainDateTimeMs - MINI_EPISODE_HALF_DURATION_MS,
    endPlainDateTimeMs: plainDateTimeMs + MINI_EPISODE_HALF_DURATION_MS,
  };
  if (!addEdit(store, sessionId, stretch, "include")) throw E.noRecordingAt();
}

/** Envelopes for the timeline: four out of 100 values per second (the loudest each). */
export function getTimelineEnvelopes(
  store: ProjectStore,
  sessionId: Id,
): Record<string, { rate: number; loudnessValues: Uint8Array }> {
  const envelopeBySourceId: Record<string, { rate: number; loudnessValues: Uint8Array }> = {};
  for (const analysis of store.listAudioAnalyses(sessionId)) {
    const step = Math.max(1, Math.round(analysis.envelopeRate / 4));
    const bytes = analysis.envelope;
    const loudnessValues = new Uint8Array(Math.ceil(bytes.length / step));
    for (let valueIndex = 0; valueIndex < loudnessValues.length; valueIndex++) {
      let peak = 0;
      const endByteIndex = Math.min(bytes.length, (valueIndex + 1) * step);
      for (let byteIndex = valueIndex * step; byteIndex < endByteIndex; byteIndex++)
        if (bytes[byteIndex]! > peak) peak = bytes[byteIndex]!;
      loudnessValues[valueIndex] = peak;
    }
    envelopeBySourceId[analysis.sourceId] = { rate: analysis.envelopeRate / step, loudnessValues };
  }
  return envelopeBySourceId;
}
