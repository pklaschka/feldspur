/**
 * The run on originals as the main process holds it (`apps/desktop/src/main/originals-run.ts`): it says start,
 * progress and end in full, also when the work fails, lets only one run at a time, and can be asked to stop.
 */
import { describe, expect, it, vi } from "vite-plus/test";
import type { OriginalsRun } from "../src/shared/api.ts";

const sent: (OriginalsRun | null)[] = [];
vi.mock("../src/main/state.ts", () => ({
  mainWindow: () => ({
    webContents: {
      isDestroyed: () => false,
      send: (_channel: string, announcedRun: OriginalsRun | null) => sent.push(announcedRun),
    },
  }),
}));
const { trackOriginalsRun, cancelOriginalsRun, originalsRunNow } = await import("../src/main/originals-run.ts");

describe("a run on originals", () => {
  it("says start, every progress and the end in full", async () => {
    sent.length = 0;
    const result = await trackOriginalsRun({ sessionId: "s1", task: "checking" }, async (progress) => {
      progress({ phase: "checking", done: 0, total: 2, fileName: "a.mp4" });
      expect(originalsRunNow()?.progress?.fileName).toBe("a.mp4");
      return "fertig";
    });
    expect(result).toBe("fertig");
    expect(sent).toEqual([
      { sessionId: "s1", task: "checking", progress: null, cancelling: false },
      {
        sessionId: "s1",
        task: "checking",
        progress: { phase: "checking", done: 0, total: 2, fileName: "a.mp4" },
        cancelling: false,
      },
      null,
    ]);
    expect(originalsRunNow()).toBeNull();
  });

  it("says that it is over when the work fails", async () => {
    sent.length = 0;
    await expect(
      trackOriginalsRun({ sessionId: "s1", task: "searching" }, async () => {
        throw new Error("kaputt");
      }),
    ).rejects.toThrow("kaputt");
    expect(sent.at(-1)).toBeNull();
  });

  it("refuses a second run while one is not over", async () => {
    let finish: () => void = () => {};
    const first = trackOriginalsRun(
      { sessionId: "s1", task: "checking" },
      () => new Promise<void>((done) => (finish = done)),
    );
    await expect(trackOriginalsRun({ sessionId: "s2", task: "checking" }, async () => {})).rejects.toMatchObject({
      code: "main/originals-run.originalsRunning",
    });
    finish();
    await first;
  });

  it("passes a request to stop on to the work and says that it stops", async () => {
    sent.length = 0;
    let finish: () => void = () => {};
    let signal: AbortSignal | undefined;
    const trackedRun = trackOriginalsRun({ sessionId: null, task: "checking" }, (_reportProgress, given) => {
      signal = given;
      return new Promise<void>((done) => (finish = done));
    });
    cancelOriginalsRun();
    expect(signal?.aborted).toBe(true);
    expect(originalsRunNow()?.cancelling).toBe(true);
    cancelOriginalsRun();
    expect(sent).toHaveLength(2);
    finish();
    await trackedRun;
    expect(sent.at(-1)).toBeNull();
  });
});
