/**
 * Cancelling the audio analysis and the level measurement (`packages/media/src/analyze.ts`, issue #135), on a field day
 * generated with FFmpeg. Runs only if ffmpeg is available.
 */
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ProjectStore } from "@feldspur/core";
import { FeldspurError } from "@feldspur/core/errors";
import { afterAll, beforeAll, describe, expect, it } from "vite-plus/test";
import { analyzeSession, measureSessionLevels } from "../src/analyze.ts";
import { applyImport, scanPaths } from "../src/import.ts";
import { hasFfmpeg, makeSyncDay } from "./fixtures.ts";

// Issue #135: audio analysis and level measurement can be cancelled.
describe.skipIf(!hasFfmpeg())("Cancelling analysis and level measurement", () => {
  let dir: string;
  let store: ProjectStore;
  let sessionId: string;

  // Given: a session with the invented market day, not yet analysed
  beforeAll(async () => {
    dir = mkdtempSync(join(tmpdir(), "feldspur-cancel-"));
    makeSyncDay(dir);
    store = ProjectStore.open(":memory:");
    sessionId = store.addSession({ title: "Abbruch", date: "2026-09-14" }).id;
    applyImport(store, sessionId, await scanPaths([dir]));
  });
  afterAll(() => {
    store?.close();
    rmSync(dir, { recursive: true, force: true });
  });

  it("the level measurement reports a cancellation as a cancellation, not as an unknown level", async () => {
    // When: the measurement is cancelled as soon as it has begun
    const ctrl = new AbortController();
    const run = measureSessionLevels(store, sessionId, {
      measureMissing: true,
      signal: ctrl.signal,
      onProgress: (done, total) => {
        if (done === 0 && total > 0) queueMicrotask(() => ctrl.abort());
      },
    });
    // Then: it ends with a cancellation
    await expect(run).rejects.toMatchObject({ name: "AbortError" });
  });

  it("the audio analysis stops in the middle of a file without reporting it as unreadable", async () => {
    // When: the analysis is cancelled as soon as the first file is running
    const ctrl = new AbortController();
    const run = analyzeSession(store, sessionId, {
      signal: ctrl.signal,
      // Cancel as soon as the first file is running.
      onProgress: (done, total) => {
        if (done === 0 && total > 0) queueMicrotask(() => ctrl.abort());
      },
    });
    // Then: it ends with a cancellation and leaves no proposals
    await expect(run).rejects.toMatchObject({ name: "AbortError" });
    expect(store.listAnchors(sessionId).filter((a) => a.proposed)).toEqual([]);
  });

  it("afterwards the analysis runs through completely", async () => {
    const r = await analyzeSession(store, sessionId);
    expect(r.failed).toEqual([]);
  });

  it("reports each source without analysis with its own error and cause", async () => {
    // Given: a fresh session; the original of one recording is missing, another is reported as unreachable
    const fresh = ProjectStore.open(":memory:");
    const id = fresh.addSession({ title: "Lücken", date: "2026-09-14" }).id;
    applyImport(fresh, id, await scanPaths([dir]));
    const [gone, skipped] = fresh.listSources(id).filter((x) => x.kind === "audio" || x.kind === "video");
    fresh.updateSource(gone!.id, { originalPath: join(dir, "does-not-exist.wav") });
    const reason = new FeldspurError({
      code: "main/originals.originalUnreachable",
      origin: "main/originals",
      kind: "missing",
    });
    // When: it is analysed
    const r = await analyzeSession(fresh, id, { skip: new Map([[skipped!.id, reason]]) });
    // Then: both are under failed, the reported one unchanged, the missing one with the read error as cause
    expect(r.total).toBeGreaterThanOrEqual(2);
    expect(r.failed).toEqual([
      {
        sourceId: gone!.id,
        error: expect.objectContaining({
          code: "media/analyze.sourceUnreadable",
          params: { fileName: gone!.fileName },
        }),
      },
      { sourceId: skipped!.id, error: reason },
    ]);
    expect(r.failed[0]!.error.causeChain).toBeDefined();
    fresh.close();
  });
});
