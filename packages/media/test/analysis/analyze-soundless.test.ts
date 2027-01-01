/**
 * Videos without an audio track (`isRecordingWithSound` in `packages/media/src/import/probe.ts`): measuring the volume levels
 * leaves them out instead of failing at them each time anew. Real files; runs only if ffmpeg is available.
 */
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ProjectStore } from "@feldspur/core";
import { afterAll, beforeAll, describe, expect, it } from "vite-plus/test";
import { analyzeSession, getSessionAppliedVolumes, measureMissingVolumeLevels } from "../../src/analysis/analyze.ts";
import { applyImport, scanPaths } from "../../src/import/import.ts";
import { getH264Args, hasFFmpeg, makeSyncDay, runFFmpeg } from "../fixtures.ts";

describe.skipIf(!hasFFmpeg())("Videos without an audio track", () => {
  let folder: string;
  let store: ProjectStore;
  let sessionId: string;
  let soundlessSourceId: string;

  // Given: a session that forms episodes, with the invented market day and a video that has no audio track
  beforeAll(async () => {
    folder = mkdtempSync(join(tmpdir(), "feldspur-soundless-"));
    makeSyncDay(folder);
    mkdirSync(join(folder, "Actioncam"));
    const testPicture = "testsrc2=size=160x90:rate=10:duration=2";
    runFFmpeg("-f", "lavfi", "-i", testPicture, ...getH264Args(), join(folder, "Actioncam", "STUMM.MP4"));
    store = ProjectStore.open(":memory:");
    sessionId = store.addSession({ title: "Stumm", date: "2026-09-14" }).id;
    store.updateSession(sessionId, { episodes: true });
    applyImport(store, sessionId, await scanPaths([folder]));
    soundlessSourceId = store.listSources(sessionId).find((source) => source.fileName === "STUMM.MP4")!.id;
  });
  afterAll(() => {
    store?.close();
    rmSync(folder, { recursive: true, force: true });
  });

  it("“Alle Dateien messen” leaves them out and reports no failure", async () => {
    // When
    const { errors, total } = await measureMissingVolumeLevels(store, sessionId);
    // Then: every other recording is measured, and nothing is left to measure
    expect(errors).toEqual([]);
    expect(total).toBeGreaterThan(0);
    expect(store.listAudioAnalyses(sessionId)).toHaveLength(total);
    expect((await measureMissingVolumeLevels(store, sessionId)).total).toBe(0);
  });

  it("the export does not try to measure them either", async () => {
    // Given
    const unmeasuredCounts: number[] = [];
    // When
    const appliedVolumes = await getSessionAppliedVolumes(store, sessionId, {
      measureMissing: true,
      onProgress: (_done, total) => unmeasuredCounts.push(total),
    });
    // Then: nothing to measure, and its volume stays unchanged
    expect(unmeasuredCounts.every((count) => count === 0)).toBe(true);
    expect(appliedVolumes.get(soundlessSourceId)).toMatchObject({ gainDb: 0 });
  });

  it("the audio analysis still names them as files without analysis", async () => {
    const { failed } = await analyzeSession(store, sessionId);
    expect(failed.map(({ sourceId }) => sourceId)).toEqual([soundlessSourceId]);
  });
});
