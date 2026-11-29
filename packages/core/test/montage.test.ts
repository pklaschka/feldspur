import { describe, expect, it } from "vite-plus/test";
import type { EpisodeResult } from "../src/episodes.ts";
import { planMontage, sessionSegments } from "../src/montage.ts";

const MIN = 60_000;
// Eine Episode 10:00–10:30, danach ein Foto um 10:40 (Zwischenzeit bis zum Foto).
const ep: EpisodeResult = {
  episodes: [{ index: 1, startMs: 600 * MIN, endMs: 630 * MIN, sourceIds: ["a"] }],
  gaps: [{ startMs: 630 * MIN, endMs: 640 * MIN, sourceIds: ["foto"], diaryEntryIds: [] }],
};
const timeOf = () => 640 * MIN;

describe("Nachlauf nach dem letzten Ereignis", () => {
  it("lässt das Echtzeit-Video eine Minute nach dem letzten Foto enden", () => {
    const plan = planMontage(ep, timeOf, { lastEventMs: 640 * MIN });
    expect(plan.durationMs).toBe(41 * MIN);
    expect(plan.toMontage(640 * MIN)).toBe(40 * MIN);
    const tail = plan.segments.at(-1)!;
    expect(tail).toMatchObject({ kind: "card", tail: true, fromMs: 640 * MIN, toMs: 641 * MIN, montageMs: MIN });
    // Zum Einsatz gehört der Nachlauf nicht.
    expect(sessionSegments(plan).at(-1)!.toMs).toBe(640 * MIN);
  });

  it("verlängert auch, wenn das letzte Ereignis kurz vor dem Ende einer Episode liegt", () => {
    const plan = planMontage({ episodes: ep.episodes, gaps: [] }, () => undefined, { lastEventMs: 629.5 * MIN });
    expect(plan.durationMs).toBe(30.5 * MIN);
    expect(plan.segments).toHaveLength(2);
  });

  it("verlängert nicht, wenn danach ohnehin eine Minute folgt", () => {
    const plan = planMontage({ episodes: ep.episodes, gaps: [] }, () => undefined, { lastEventMs: 620 * MIN });
    expect(plan.durationMs).toBe(30 * MIN);
    expect(plan.segments).toHaveLength(1);
  });

  it("misst bei Episoden im Video: Die Tafel des Fotos bekommt eine Minute Nachlauf, die Uhr steht", () => {
    const plan = planMontage(ep, timeOf, { mode: "episodes", lastEventMs: 640 * MIN });
    // Episode 30 min + Tafel 3 s + Nachlauf bis eine Minute nach Beginn der Tafel.
    expect(plan.toMontage(640 * MIN, "foto")).toBe(30 * MIN);
    expect(plan.durationMs).toBe(31 * MIN);
    expect(plan.segments.at(-1)).toMatchObject({ tail: true, fromMs: 640 * MIN, toMs: 640 * MIN });
  });

  it("ohne Ereignis bleibt alles wie bisher", () => {
    expect(planMontage(ep, timeOf).durationMs).toBe(40 * MIN);
  });
});
