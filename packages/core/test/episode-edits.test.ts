/**
 * Adjusting episodes by hand (`EpisodeEdit`, computed in `packages/core/src/episodes.ts`): add or remove ranges. With a
 * single made-up recording, without a project file.
 */
import { describe, expect, it } from "vite-plus/test";
import { computeEpisodes } from "../src/episodes.ts";
import type { Source } from "../src/model.ts";
import type { ResolveResult } from "../src/resolve.ts";

const MIN = 60_000;
const audio = { id: "a", sourceKind: "audio" } as Source;
// Recording 10:00–11:00 (here 0–60 min), silence from minute 10 to 50.
const resolvedTimeline = {
  placements: new Map([["a", { startPlainDateTimeMs: 0, endPlainDateTimeMs: 60 * MIN }]]),
  diaryEntryPlacements: new Map(),
} as unknown as ResolveResult;
const idle = new Map([["a", [{ startMediaMs: 10 * MIN, endMediaMs: 50 * MIN }]]]);

describe("Episodes by hand", () => {
  it("without adjustment two episodes form around the silence", () => {
    const result = computeEpisodes([audio], resolvedTimeline, idle, { padDurationMs: 0 });
    expect(getSpans(result)).toEqual([
      [0, 10],
      [50, 60],
    ]);
  });

  it("a minute included by hand becomes a mini episode in the silence", () => {
    const result = computeEpisodes([audio], resolvedTimeline, idle, {
      padDurationMs: 0,
      edits: [{ sourceId: "a", fromMediaMs: 30 * MIN, toMediaMs: 31 * MIN, mode: "include" }],
    });
    expect(getSpans(result)).toEqual([
      [0, 10],
      [30, 31],
      [50, 60],
    ]);
  });

  it("boundaries can be moved inwards and outwards", () => {
    const result = computeEpisodes([audio], resolvedTimeline, idle, {
      padDurationMs: 0,
      edits: [
        { sourceId: "a", fromMediaMs: 8 * MIN, toMediaMs: 10 * MIN, mode: "exclude" },
        { sourceId: "a", fromMediaMs: 48 * MIN, toMediaMs: 50 * MIN, mode: "include" },
      ],
    });
    expect(getSpans(result)).toEqual([
      [0, 8],
      [48, 60],
    ]);
  });

  it("the later adjustment applies: first out, then partly back in", () => {
    const result = computeEpisodes([audio], resolvedTimeline, idle, {
      padDurationMs: 0,
      edits: [
        { sourceId: "a", fromMediaMs: 5 * MIN, toMediaMs: 10 * MIN, mode: "exclude" },
        { sourceId: "a", fromMediaMs: 5 * MIN, toMediaMs: 7 * MIN, mode: "include" },
      ],
    });
    expect(getSpans(result)[0]).toEqual([0, 7]);
  });
});

function getSpans(episodeResult: ReturnType<typeof computeEpisodes>) {
  return episodeResult.episodes.map((episode) => [
    episode.startPlainDateTimeMs / MIN,
    episode.endPlainDateTimeMs / MIN,
  ]);
}
