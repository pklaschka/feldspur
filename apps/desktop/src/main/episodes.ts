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
import { toMilliseconds, type PlainDateTimeRange } from "@feldspur/core/time";
import type { EpisodeEdge } from "../shared/api.ts";
import { createBugError, defineErrors, type ErrorsOf, defineStateError } from "@feldspur/core/errors";

const E = defineErrors("main/episodes", {
  noRecordingThere: defineStateError(),
  noRecordingAt: defineStateError(),
});
/** Errors from this module; their texts live in `apps/desktop/src/renderer/errors/texts/`. */
export type EpisodesErrors = ErrorsOf<typeof E>;

/** Half the length of a mini episode around a loud spot. */
const MINI_EPISODE_HALF_DURATION_MS = toMilliseconds({ seconds: 15 });

/** Values per second of the envelopes the UI draws. */
const TIMELINE_ENVELOPE_RATE = 4;

/** A stretch shorter than this is a slip of the pointer, not an adjustment: nothing is stored. */
const SHORTEST_EDIT_DURATION_MS = toMilliseconds({ milliseconds: 500 });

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
  const editRange = {
    startPlainDateTimeMs: Math.min(edgePlainDateTimeMs, movedEdgePlainDateTimeMs),
    endPlainDateTimeMs: Math.max(edgePlainDateTimeMs, movedEdgePlainDateTimeMs),
  };
  if (editRange.endPlainDateTimeMs - editRange.startPlainDateTimeMs < SHORTEST_EDIT_DURATION_MS) return;
  const editCount = addEdit(store, sessionId, editRange, grows ? "include" : "exclude");
  if (!editCount && grows) throw E.noRecordingThere();
}

/** Short episode around a time of day, from all recordings running there. */
export function addEpisodeAround(store: ProjectStore, sessionId: Id, plainDateTimeMs: number): void {
  if (!Number.isFinite(plainDateTimeMs)) throw createBugError("main/episodes", "time of day is not a finite number");
  const editRange = {
    startPlainDateTimeMs: plainDateTimeMs - MINI_EPISODE_HALF_DURATION_MS,
    endPlainDateTimeMs: plainDateTimeMs + MINI_EPISODE_HALF_DURATION_MS,
  };
  if (!addEdit(store, sessionId, editRange, "include")) throw E.noRecordingAt();
}

/** Envelopes for the timeline: four out of 100 values per second (the loudest each). */
export function getTimelineEnvelopes(
  store: ProjectStore,
  sessionId: Id,
): Record<string, { rate: number; loudnessValues: Uint8Array }> {
  return Object.fromEntries(
    store
      .listAudioAnalyses(sessionId)
      .map((analysis) => [analysis.sourceId, getTimelineEnvelope(analysis.envelope, analysis.envelopeRate)]),
  );
}

/**
 * Thins out a packed envelope (`packEnvelope`) to about four values per second.
 *
 * @param envelopeRate Values per second of `packedEnvelope`.
 */
export function getTimelineEnvelope(
  packedEnvelope: Uint8Array,
  envelopeRate: number,
): { rate: number; loudnessValues: Uint8Array } {
  const step = Math.max(1, Math.round(envelopeRate / TIMELINE_ENVELOPE_RATE));
  const loudnessValues = new Uint8Array(Math.ceil(packedEnvelope.length / step));
  for (let valueIndex = 0; valueIndex < loudnessValues.length; valueIndex++) {
    let peak = 0;
    const endByteIndex = Math.min(packedEnvelope.length, (valueIndex + 1) * step);
    for (let byteIndex = valueIndex * step; byteIndex < endByteIndex; byteIndex++)
      if (packedEnvelope[byteIndex]! > peak) peak = packedEnvelope[byteIndex]!;
    loudnessValues[valueIndex] = peak;
  }
  return { rate: envelopeRate / step, loudnessValues };
}

/**
 * Store a stretch of the timeline as an adjustment on all recordings running there.
 *
 * @returns how many recordings got the adjustment; 0 if none runs there.
 */
function addEdit(store: ProjectStore, sessionId: Id, editRange: PlainDateTimeRange, mode: EpisodeEdit["mode"]): number {
  const startPlainDateTimeMs = Math.round(editRange.startPlainDateTimeMs);
  const endPlainDateTimeMs = Math.round(editRange.endPlainDateTimeMs);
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

/** Recordings with audio that run within `searchedRange`, with where they lie on the timeline. */
function findRunningRecordingsWithAudio(store: ProjectStore, sessionId: Id, searchedRange: PlainDateTimeRange) {
  const input = store.loadResolveInput(sessionId);
  const resolvedTimeline = resolveTimeline(input);
  return input.sources.flatMap((source) => {
    if (source.sourceKind !== "audio" && source.sourceKind !== "video") return [];
    const placement = resolvedTimeline.placements.get(source.id);
    if (
      !placement ||
      placement.endPlainDateTimeMs <= searchedRange.startPlainDateTimeMs ||
      placement.startPlainDateTimeMs >= searchedRange.endPlainDateTimeMs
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
