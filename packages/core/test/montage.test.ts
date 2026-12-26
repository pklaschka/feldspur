import { describe, expect, it } from "vite-plus/test";
import type { EpisodeResult } from "../src/episodes.ts";
import { planMontage, getSessionSegments } from "../src/montage.ts";

const MIN = 60_000;
// One episode 10:00–10:30, then a photo at 10:40 (interval up to the photo).
const ep: EpisodeResult = {
  episodes: [{ index: 1, startPlainDateTimeMs: 600 * MIN, endPlainDateTimeMs: 630 * MIN, sourceIds: ["a"] }],
  gaps: [{ startPlainDateTimeMs: 630 * MIN, endPlainDateTimeMs: 640 * MIN, sourceIds: ["foto"], diaryEntryIds: [] }],
};

describe("tail after the last event", () => {
  it("lets the real-time video end one minute after the last photo", () => {
    const plan = planMontage(ep, getItemPlainDateTimeMs, { lastEventPlainDateTimeMs: 640 * MIN });
    expect(plan.durationMs).toBe(41 * MIN);
    expect(plan.toMontageMs(640 * MIN)).toBe(40 * MIN);
    const tail = plan.segments.at(-1)!;
    expect(tail).toMatchObject({
      kind: "card",
      tail: true,
      startPlainDateTimeMs: 640 * MIN,
      endPlainDateTimeMs: 641 * MIN,
      montageMs: MIN,
    });
    // The tail does not belong to the session.
    expect(getSessionSegments(plan).at(-1)!.endPlainDateTimeMs).toBe(640 * MIN);
  });

  it("also extends if the last event lies shortly before the end of an episode", () => {
    const plan = planMontage({ episodes: ep.episodes, gaps: [] }, () => undefined, {
      lastEventPlainDateTimeMs: 629.5 * MIN,
    });
    expect(plan.durationMs).toBe(30.5 * MIN);
    expect(plan.segments).toHaveLength(2);
  });

  it("does not extend if a minute follows anyway", () => {
    const plan = planMontage({ episodes: ep.episodes, gaps: [] }, () => undefined, {
      lastEventPlainDateTimeMs: 620 * MIN,
    });
    expect(plan.durationMs).toBe(30 * MIN);
    expect(plan.segments).toHaveLength(1);
  });

  it("measures in the video for episodes: the photo's card gets a minute of tail, the clock stands still", () => {
    const plan = planMontage(ep, getItemPlainDateTimeMs, {
      montageMode: "episodes",
      lastEventPlainDateTimeMs: 640 * MIN,
    });
    // Episode 30 min + card 3 s + tail up to one minute after the start of the card.
    expect(plan.toMontageMs(640 * MIN, "foto")).toBe(30 * MIN);
    expect(plan.durationMs).toBe(31 * MIN);
    expect(plan.segments.at(-1)).toMatchObject({
      tail: true,
      startPlainDateTimeMs: 640 * MIN,
      endPlainDateTimeMs: 640 * MIN,
    });
  });

  it("without an event everything stays as before", () => {
    expect(planMontage(ep, getItemPlainDateTimeMs).durationMs).toBe(40 * MIN);
  });
});

function getItemPlainDateTimeMs() {
  return 640 * MIN;
}
