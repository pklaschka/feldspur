/**
 * Cancelling the audio analysis and the level measurement (`packages/media/src/analysis/analyze.ts`, issue #135), on a field day
 * generated with FFmpeg. Runs only if ffmpeg is available.
 */
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ProjectStore } from "@feldspur/core";
import { FeldspurError } from "@feldspur/core/errors";
import { afterAll, beforeAll, describe, expect, it } from "vite-plus/test";
import { analyzeSession, getSessionAppliedVolumes, measureMissingVolumeLevels } from "../../src/analysis/analyze.ts";
import { applyImport, scanPaths } from "../../src/import/import.ts";
import { hasFFmpeg, makeSyncDay } from "../fixtures.ts";

// Issue #135: audio analysis and level measurement can be cancelled.
describe.skipIf(!hasFFmpeg())("Cancelling analysis and level measurement", () => {
  let folder: string;
  let store: ProjectStore;
  let sessionId: string;

  // Given: a session with the invented market day, not yet analysed
  beforeAll(async () => {
    folder = mkdtempSync(join(tmpdir(), "feldspur-cancel-"));
    makeSyncDay(folder);
    store = ProjectStore.open(":memory:");
    sessionId = store.addSession({ title: "Abbruch", date: "2026-09-14" }).id;
    applyImport(store, sessionId, await scanPaths([folder]));
  });
  afterAll(() => {
    store?.close();
    rmSync(folder, { recursive: true, force: true });
  });

  it("the level measurement reports a cancellation as a cancellation, not as an unknown level", async () => {
    // When: the measurement is cancelled as soon as it has begun
    const controller = new AbortController();
    const levels = getSessionAppliedVolumes(store, sessionId, {
      measureMissing: true,
      abortSignal: controller.signal,
      onProgress: (done, total) => {
        if (done === 0 && total > 0) queueMicrotask(() => controller.abort());
      },
    });
    // Then: it ends with a cancellation
    await expect(levels).rejects.toMatchObject({ name: "AbortError" });
  });

  it("“Alle Dateien messen” says before each file how far it is, and once all are done", async () => {
    // Given: a fresh session, nothing measured yet
    const fresh = ProjectStore.open(":memory:");
    const id = fresh.addSession({ title: "Pegel", date: "2026-09-14" }).id;
    applyImport(fresh, id, await scanPaths([folder]));
    const reports: { done: number; total: number; fileName: string }[] = [];

    // When
    const { total } = await measureMissingVolumeLevels(fresh, id, {
      onProgress: (done, totalCount, fileName) => reports.push({ done, total: totalCount, fileName }),
    });
    fresh.close();

    // Then: one report per file, counting up, with its name, and a last one without a name
    expect(total).toBeGreaterThan(0);
    expect(reports.map(({ done }) => done)).toEqual([...Array(total + 1).keys()]);
    expect(reports.every((report) => report.total === total)).toBe(true);
    expect(reports.slice(0, -1).every(({ fileName }) => fileName !== "")).toBe(true);
    expect(reports.at(-1)!.fileName).toBe("");
  });

  it("“Alle Dateien messen” leaves out a file whose volume is set by hand, unless the session forms episodes", async () => {
    // Given: a session whose recordings are all set by hand
    const fresh = ProjectStore.open(":memory:");
    const id = fresh.addSession({ title: "Pegel", date: "2026-09-14" }).id;
    applyImport(fresh, id, await scanPaths([folder]));
    for (const source of fresh.listSources(id)) fresh.updateSource(source.id, { volumeMode: "off" });
    // When, Then: no level is needed for the volume
    expect((await measureMissingVolumeLevels(fresh, id)).total).toBe(0);
    // When: episodes are cut where every recording is quiet
    fresh.updateSession(id, { episodes: true });
    const { total } = await measureMissingVolumeLevels(fresh, id);
    // Then
    expect(total).toBeGreaterThan(0);
    expect(fresh.listAudioAnalyses(id)).toHaveLength(total);
    fresh.close();
  });

  it("the audio analysis stops in the middle of a file without reporting it as unreadable", async () => {
    // When: the analysis is cancelled as soon as the first file is running
    const controller = new AbortController();
    const analysis = analyzeSession(store, sessionId, {
      abortSignal: controller.signal,
      // Cancel as soon as the first file is running.
      onProgress: (done, total) => {
        if (done === 0 && total > 0) queueMicrotask(() => controller.abort());
      },
    });
    // Then: it ends with a cancellation and leaves no proposals
    await expect(analysis).rejects.toMatchObject({ name: "AbortError" });
    expect(store.listAnchors(sessionId).filter((anchor) => anchor.proposed)).toEqual([]);
  });

  it("afterwards the analysis runs through completely", async () => {
    const result = await analyzeSession(store, sessionId);
    expect(result.failed).toEqual([]);
  });

  it("reports each source without analysis with its own error and cause", async () => {
    // Given: a fresh session; the original of one recording is missing, another is reported as unreachable
    const fresh = ProjectStore.open(":memory:");
    const id = fresh.addSession({ title: "Lücken", date: "2026-09-14" }).id;
    applyImport(fresh, id, await scanPaths([folder]));
    const [gone, skipped] = fresh
      .listSources(id)
      .filter((source) => source.sourceKind === "audio" || source.sourceKind === "video");
    fresh.updateSource(gone!.id, { originalPath: join(folder, "does-not-exist.wav") });
    const reason = new FeldspurError({
      code: "main/originals.originalUnreachable",
      origin: "main/originals",
      kind: "missing",
    });
    // When: it is analysed
    const result = await analyzeSession(fresh, id, { skip: new Map([[skipped!.id, reason]]) });
    // Then: both are under failed, the reported one unchanged, the missing one with the read error as cause
    expect(result.total).toBeGreaterThanOrEqual(2);
    expect(result.failed).toEqual([
      {
        sourceId: gone!.id,
        error: expect.objectContaining({
          code: "media/analyze.sourceUnreadable",
          params: { fileName: gone!.fileName },
        }),
      },
      { sourceId: skipped!.id, error: reason },
    ]);
    expect(result.failed[0]!.error.causeChain).toBeDefined();
    fresh.close();
  });
});
