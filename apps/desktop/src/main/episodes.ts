/**
 * Adjust episodes by hand: drag boundaries on the timeline, turn loud spots into mini episodes. What is stored is a
 * stretch per recording (from the start of the file), never a time of day; so the adjustment moves along when the clock
 * sync changes later. Without Electron, so it can be tested directly.
 *
 * Belongs to the “Durchsehen” (review) step (timeline in `src/renderer/Review.tsx`), called from `ipc/review.ts`
 * (channels `episodes:…`). The episodes themselves are not stored: `sessionEpisodes` in `packages/media` builds them
 * from the audio analysis and applies these adjustments. The UI speaks in times of day (ms); the conversion happens
 * here.
 */
import { resolveTimeline, type Id, type ProjectStore } from "@feldspur/core";
import { bug, defineErrors, type ErrorsOf, state } from "@feldspur/core/errors";

const E = defineErrors("main/episodes", {
  noRecordingThere: state(),
  noRecordingAt: state(),
});
/** Errors from this module; their texts live in `apps/desktop/src/renderer/errors/texts/`. */
export type EpisodesErrors = ErrorsOf<typeof E>;

/** Half the length of a mini episode around a loud spot. */
const MINI_EPISODE_HALF_MS = 15_000;

/** Recordings with audio that run between fromMs and toMs (time of day), with their position. */
function runningAv(store: ProjectStore, sessionId: Id, fromMs: number, toMs: number) {
  const input = store.loadResolveInput(sessionId);
  const res = resolveTimeline(input);
  return input.sources.flatMap((s) => {
    if (s.kind !== "audio" && s.kind !== "video") return [];
    const p = res.placements.get(s.id);
    if (!p || p.endMs <= fromMs || p.startMs >= toMs) return [];
    return [{ source: s, startMs: p.startMs, endMs: p.endMs }];
  });
}

/** Store a time-of-day stretch as an adjustment on all recordings running there. Returns the count. */
function addEdit(store: ProjectStore, sessionId: Id, fromMs: number, toMs: number, mode: "include" | "exclude") {
  const a = Math.round(Math.min(fromMs, toMs));
  const b = Math.round(Math.max(fromMs, toMs));
  if (b - a < 500) return 0;
  const running = runningAv(store, sessionId, a, b);
  for (const r of running) {
    store.addEpisodeEdit({
      sourceId: r.source.id,
      fromMs: Math.max(0, a - r.startMs),
      toMs: Math.min(r.endMs, b) - r.startMs,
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
  fromMs: number,
  toMs: number,
): void {
  if (!Number.isFinite(fromMs) || !Number.isFinite(toMs))
    throw bug("main/episodes", "time of day is not a finite number");
  const grow = edge === "start" ? toMs < fromMs : toMs > fromMs;
  const n = addEdit(store, sessionId, fromMs, toMs, grow ? "include" : "exclude");
  if (!n && grow) throw E.noRecordingThere();
}

/** Short episode around a time of day, from all recordings running there. */
export function addEpisodeAround(store: ProjectStore, sessionId: Id, atMs: number): void {
  if (!Number.isFinite(atMs)) throw bug("main/episodes", "time of day is not a finite number");
  const n = addEdit(store, sessionId, atMs - MINI_EPISODE_HALF_MS, atMs + MINI_EPISODE_HALF_MS, "include");
  if (!n) throw E.noRecordingAt();
}

/** Envelopes for the timeline: four out of 100 values per second (the loudest each). */
export function timelineEnvelopes(
  store: ProjectStore,
  sessionId: Id,
): Record<string, { rate: number; data: Uint8Array }> {
  const out: Record<string, { rate: number; data: Uint8Array }> = {};
  for (const a of store.listAudioAnalyses(sessionId)) {
    const step = Math.max(1, Math.round(a.envelopeRate / 4));
    const env = a.envelope;
    const data = new Uint8Array(Math.ceil(env.length / step));
    for (let i = 0; i < data.length; i++) {
      let m = 0;
      for (let j = i * step; j < Math.min(env.length, (i + 1) * step); j++) if (env[j]! > m) m = env[j]!;
      data[i] = m;
    }
    out[a.sourceId] = { rate: a.envelopeRate / step, data };
  }
  return out;
}
