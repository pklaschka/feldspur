/**
 * Adjust episodes by hand: drag boundaries on the timeline, turn loud spots into mini episodes. What is stored is a
 * stretch per recording (from the start of the file), never a time of day; so the adjustment moves along when the clock
 * sync changes later. Without Electron, so it can be tested directly.
 *
 * Belongs to the “Durchsehen” (review) step (timeline in `src/renderer/Review.tsx`), called from `ipc/review.ts`
 * (channels `episodes:…`). The episodes themselves are not stored: `getSessionEpisodes` in `packages/media` builds them
 * from the audio analysis and applies these adjustments. The UI speaks in times of day (ms); the conversion happens
 * here.
 */
import { resolveTimeline, type Id, type ProjectStore } from "@feldspur/core";
import { createBugError, defineErrors, type ErrorsOf, state } from "@feldspur/core/errors";

const E = defineErrors("main/episodes", {
  noRecordingThere: state(),
  noRecordingAt: state(),
});
/** Errors from this module; their texts live in `apps/desktop/src/renderer/errors/texts/`. */
export type EpisodesErrors = ErrorsOf<typeof E>;

/** Half the length of a mini episode around a loud spot. */
const MINI_EPISODE_HALF_MS = 15_000;

/** Recordings with audio that run between fromPlainDateTimeMs and toPlainDateTimeMs (time of day), with their position. */
function findRunningAv(store: ProjectStore, sessionId: Id, fromPlainDateTimeMs: number, toPlainDateTimeMs: number) {
  const input = store.loadResolveInput(sessionId);
  const resolvedTimeline = resolveTimeline(input);
  return input.sources.flatMap((source) => {
    if (source.kind !== "audio" && source.kind !== "video") return [];
    const placement = resolvedTimeline.placements.get(source.id);
    if (
      !placement ||
      placement.endPlainDateTimeMs <= fromPlainDateTimeMs ||
      placement.startPlainDateTimeMs >= toPlainDateTimeMs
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

/** Store a time-of-day stretch as an adjustment on all recordings running there. Returns the count. */
function addEdit(
  store: ProjectStore,
  sessionId: Id,
  fromPlainDateTimeMs: number,
  toPlainDateTimeMs: number,
  mode: "include" | "exclude",
) {
  const startPlainDateTimeMs = Math.round(Math.min(fromPlainDateTimeMs, toPlainDateTimeMs));
  const endPlainDateTimeMs = Math.round(Math.max(fromPlainDateTimeMs, toPlainDateTimeMs));
  if (endPlainDateTimeMs - startPlainDateTimeMs < 500) return 0;
  const running = findRunningAv(store, sessionId, startPlainDateTimeMs, endPlainDateTimeMs);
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
 * Move a boundary. If an episode grows (start earlier, end later), the stretch is added, otherwise it is removed. If no
 * recording lies there, an episode cannot be enlarged: episodes only exist where something is running.
 */
export function moveEpisodeEdge(
  store: ProjectStore,
  sessionId: Id,
  edge: "start" | "end",
  fromPlainDateTimeMs: number,
  toPlainDateTimeMs: number,
): void {
  if (!Number.isFinite(fromPlainDateTimeMs) || !Number.isFinite(toPlainDateTimeMs))
    throw createBugError("main/episodes", "time of day is not a finite number");
  const grow = edge === "start" ? toPlainDateTimeMs < fromPlainDateTimeMs : toPlainDateTimeMs > fromPlainDateTimeMs;
  const editCount = addEdit(store, sessionId, fromPlainDateTimeMs, toPlainDateTimeMs, grow ? "include" : "exclude");
  if (!editCount && grow) throw E.noRecordingThere();
}

/** Short episode around a time of day, from all recordings running there. */
export function addEpisodeAround(store: ProjectStore, sessionId: Id, plainDateTimeMs: number): void {
  if (!Number.isFinite(plainDateTimeMs)) throw createBugError("main/episodes", "time of day is not a finite number");
  const editCount = addEdit(
    store,
    sessionId,
    plainDateTimeMs - MINI_EPISODE_HALF_MS,
    plainDateTimeMs + MINI_EPISODE_HALF_MS,
    "include",
  );
  if (!editCount) throw E.noRecordingAt();
}

/** Envelopes for the timeline: four out of 100 values per second (the loudest each). */
export function getTimelineEnvelopes(
  store: ProjectStore,
  sessionId: Id,
): Record<string, { rate: number; loudnessValues: Uint8Array }> {
  const out: Record<string, { rate: number; loudnessValues: Uint8Array }> = {};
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
    out[analysis.sourceId] = { rate: analysis.envelopeRate / step, loudnessValues };
  }
  return out;
}
