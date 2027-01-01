/**
 * The run on originals as the main process holds it (`apps/desktop/src/main/material/file-check-run.ts`): it says start,
 * progress and end in full, also when the work fails, lets only one run at a time, and can be asked to stop.
 */
import { describe, expect, it, vi } from "vite-plus/test";
import type { FileCheckRun } from "../../src/shared/api/index.ts";

const sent: (FileCheckRun | null)[] = [];
vi.mock("../../src/main/window/main-window.ts", () => ({
  getMainWindow: () => ({
    webContents: {
      isDestroyed: () => false,
      send: (_channel: string, announcedRun: FileCheckRun | null) => sent.push(announcedRun),
    },
  }),
}));
const { trackFileCheckRun, cancelFileCheckRun, getCurrentFileCheckRun } =
  await import("../../src/main/material/file-check-run.ts");

describe("a run on originals", () => {
  it("says start, every progress and the end in full", async () => {
    sent.length = 0;
    const result = await trackFileCheckRun({ sessionId: "s1", task: "checking" }, async (progress) => {
      progress({ phase: "checking", done: 0, total: 2, fileName: "a.mp4" });
      expect(getCurrentFileCheckRun()?.progress?.fileName).toBe("a.mp4");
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
    expect(getCurrentFileCheckRun()).toBeNull();
  });

  it("says that it is over when the work fails", async () => {
    sent.length = 0;
    await expect(
      trackFileCheckRun({ sessionId: "s1", task: "searching" }, async () => {
        throw new Error("kaputt");
      }),
    ).rejects.toThrow("kaputt");
    expect(sent.at(-1)).toBeNull();
  });

  it("refuses a second run while one is not over", async () => {
    let finish: () => void = () => {};
    const first = trackFileCheckRun(
      { sessionId: "s1", task: "checking" },
      () => new Promise<void>((done) => (finish = done)),
    );
    await expect(trackFileCheckRun({ sessionId: "s2", task: "checking" }, async () => {})).rejects.toMatchObject({
      code: "main/file-check-run.fileCheckRunning",
    });
    finish();
    await first;
  });

  it("passes a request to stop on to the work and says that it stops", async () => {
    sent.length = 0;
    let finish: () => void = () => {};
    let abortSignal: AbortSignal | undefined;
    const trackedRun = trackFileCheckRun({ sessionId: null, task: "checking" }, (_reportProgress, given) => {
      abortSignal = given;
      return new Promise<void>((done) => (finish = done));
    });
    cancelFileCheckRun();
    expect(abortSignal?.aborted).toBe(true);
    expect(getCurrentFileCheckRun()?.cancelling).toBe(true);
    cancelFileCheckRun();
    expect(sent).toHaveLength(2);
    finish();
    await trackedRun;
    expect(sent.at(-1)).toBeNull();
  });
});
