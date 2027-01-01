/**
 * Align step on a field day generated with FFmpeg: anchor proposals from sharp sounds, even with a
 * badly wrong clock, and the day's episodes (`packages/media/src/analysis/analyze.ts`, `packages/media/src/analysis/sync.ts`).
 */
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { toPlainTimeString, ProjectStore, resolveTimeline } from "@feldspur/core";
import { afterAll, beforeAll, describe, expect, it } from "vite-plus/test";
import { analyzeSession, getSessionEpisodes } from "../../src/analysis/analyze.ts";
import { applyImport, scanPaths } from "../../src/import/import.ts";
import { hasFFmpeg, makeSyncDay } from "../fixtures.ts";

describe.skipIf(!hasFFmpeg())("Alignment and episodes on a generated field day", () => {
  let folder: string;
  let store: ProjectStore;
  let sessionId: string;
  const findSource = (fileName: string) => store.listSources(sessionId).find((source) => source.fileName === fileName)!;

  beforeAll(async () => {
    folder = mkdtempSync(join(tmpdir(), "feldspur-sync-"));
    makeSyncDay(folder);
    store = ProjectStore.open(":memory:");
    sessionId = store.addSession({ title: "Sync", date: "2026-09-14" }).id;
    applyImport(store, sessionId, await scanPaths([folder]));
    store.setReferenceDevice(findSource("ZOOM0001.m4a").deviceId!);
  });
  afterAll(() => {
    store?.close();
    rmSync(folder, { recursive: true, force: true });
  });

  it("proposes the sharp sound for both clips, with camera +2:47", async () => {
    // When: the day is analysed (recorder as reference)
    const result = await analyzeSession(store, sessionId);
    // Then: two reliable sharp sound proposals, camera +2:47, to within 30 ms
    expect(result.failed).toEqual([]);
    expect(result.analyzed).toBe(3);
    const byClip = new Map(result.proposals.map((proposal) => [proposal.sourceId, proposal]));
    const p1 = byClip.get(findSource("C0001.MP4").id)!;
    const p2 = byClip.get(findSource("C0002.MP4").id)!;
    expect(p1.method).toBe("sharp-sound");
    expect(p1.confidence).toBe("high");
    expect(Math.abs(p1.impliedDeviceOffsetMs! - 167_000)).toBeLessThanOrEqual(30);
    expect(Math.abs(p1.refAtMediaMs - 80_000)).toBeLessThanOrEqual(30);
    expect(Math.abs(p2.refAtMediaMs - 502_500)).toBeLessThanOrEqual(30);
  });

  it("proposals count only after confirmation", () => {
    // Given: two proposals, not yet confirmed; the camera is not aligned
    const before = resolveTimeline(store.loadResolveInput(sessionId));
    expect(before.deviceClocks.get(findSource("C0001.MP4").deviceId!)!.offsetMs).toBeNull();
    const proposed = store.listAnchors(sessionId).filter((anchor) => anchor.proposed);
    expect(proposed).toHaveLength(2);
    // And: each stores how many sharp sounds matched, and leaves the note to the researcher
    expect(
      proposed.map(({ kind, note, matchingSharpSoundCount }) => ({ kind, note, matchingSharpSoundCount })),
    ).toEqual([
      { kind: "sharp-sound", note: "", matchingSharpSoundCount: 2 },
      { kind: "sharp-sound", note: "", matchingSharpSoundCount: 2 },
    ]);
    // When: one is confirmed
    store.confirmAnchor(proposed[0]!.id);
    // Then: both clips are placed correctly
    const after = resolveTimeline(store.loadResolveInput(sessionId));
    expect(toPlainTimeString(after.placements.get(findSource("C0001.MP4").id)!.startPlainDateTimeMs)).toBe("10:16:00");
    expect(toPlainTimeString(after.placements.get(findSource("C0002.MP4").id)!.startPlainDateTimeMs)).toBe("10:23:00");
  });

  it("second analysis uses the cache", async () => {
    // When: analysed once more
    const result = await analyzeSession(store, sessionId);
    // Then: no file is rendered again
    expect(result.analyzed).toBe(0);
    // After the confirmation nothing is open any more.
    expect(store.listAnchors(sessionId).filter((anchor) => anchor.proposed)).toHaveLength(0);
  });

  it("splits the day into two episodes, the silence in between is an idle gap", () => {
    // When: episodes are formed
    const { episodes, gaps } = getSessionEpisodes(store, sessionId);
    // Then: two episodes, idle gap in between
    expect(
      episodes.map((episode) => [
        toPlainTimeString(episode.startPlainDateTimeMs),
        toPlainTimeString(episode.endPlainDateTimeMs),
      ]),
    ).toEqual([
      ["10:15:00", "10:16:30"],
      ["10:22:50", "10:25:00"],
    ]);
    expect(episodes[1]!.sourceIds).toContain(findSource("C0002.MP4").id);
    expect(
      gaps.map((gap) => [toPlainTimeString(gap.startPlainDateTimeMs), toPlainTimeString(gap.endPlainDateTimeMs)]),
    ).toEqual([["10:16:30", "10:22:50"]]);
    const analysis = store
      .listAudioAnalyses(sessionId)
      .find((audioAnalysis) => audioAnalysis.sourceId === findSource("ZOOM0001.m4a").id)!;
    // Watchdog: the sharp sound at 5:00 in the middle of the silence is reported.
    expect(analysis.loudInIdle.some((loudEvent) => Math.abs(loudEvent.atMediaMs - 300_000) < 200)).toBe(true);
  });
});

describe.skipIf(!hasFFmpeg())("Alignment with a badly wrong clock", () => {
  let folder: string;
  let store: ProjectStore;
  let sessionId: string;

  beforeAll(async () => {
    folder = mkdtempSync(join(tmpdir(), "feldspur-sync-long-"));
    makeSyncDay(folder);
    store = ProjectStore.open(":memory:");
    sessionId = store.addSession({ title: "Sync", date: "2026-09-14" }).id;
    const result = applyImport(store, sessionId, await scanPaths([folder]));
    const findByName = (fileName: string) => result.sources.find((source) => source.fileName === fileName)!;
    store.setReferenceDevice(findByName("ZOOM0001.m4a").deviceId!);
    // The camera shows a day and five hours too much (date and time zone never set).
    const camera = store.getDevice(findByName("C0001.MP4").deviceId!);
    store.updateDevice(camera.id, { timestampsAreUTC: false });
    for (const evidence of store.listEvidence(sessionId))
      if (store.getSource(evidence.sourceId).deviceId === camera.id)
        store.updateEvidenceTime(evidence.id, evidence.plainDateTimeMs + 29 * 3600_000);
  });
  afterAll(() => {
    store?.close();
    rmSync(folder, { recursive: true, force: true });
  });

  it("still finds sharp sounds and offset, even across days", async () => {
    // When: analysed although the camera is 29 hours fast
    const result = await analyzeSession(store, sessionId);
    // Then: the alignment reliably finds the sharp sound and the large offset
    expect(result.proposals.length).toBeGreaterThanOrEqual(2);
    const proposal = result.proposals.find((sharpSoundProposal) => sharpSoundProposal.method === "sharp-sound")!;
    // Camera was at 8:18:47 UTC = 10:18:47 local time before; now +29 h, clock shows timestamp without UTC conversion.
    expect(proposal.impliedDeviceOffsetMs).toBeGreaterThan(24 * 3600_000);
    expect(proposal.confidence).toBe("high");
  });
});
