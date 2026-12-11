/**
 * The run on originals as the main process holds it (`apps/desktop/src/main/originals-run.ts`): it says start,
 * progress and end in full, also when the work fails, and lets only one run at a time.
 */
import { describe, expect, it, vi } from "vite-plus/test";
import type { OriginalsRun } from "../src/shared/api.ts";

const sent: (OriginalsRun | null)[] = [];
vi.mock("../src/main/state.ts", () => ({
  mainWindow: () => ({
    webContents: { isDestroyed: () => false, send: (_channel: string, run: OriginalsRun | null) => sent.push(run) },
  }),
}));
const { asOriginalsRun, originalsRunNow } = await import("../src/main/originals-run.ts");

describe("a run on originals", () => {
  it("says start, every progress and the end in full", async () => {
    sent.length = 0;
    const result = await asOriginalsRun({ sessionId: "s1", task: "check" }, async (progress) => {
      progress({ phase: "check", done: 0, total: 2, fileName: "a.mp4" });
      expect(originalsRunNow()?.progress?.fileName).toBe("a.mp4");
      return "fertig";
    });
    expect(result).toBe("fertig");
    expect(sent).toEqual([
      { sessionId: "s1", task: "check", progress: null },
      { sessionId: "s1", task: "check", progress: { phase: "check", done: 0, total: 2, fileName: "a.mp4" } },
      null,
    ]);
    expect(originalsRunNow()).toBeNull();
  });

  it("says that it is over when the work fails", async () => {
    sent.length = 0;
    await expect(
      asOriginalsRun({ sessionId: "s1", task: "search" }, async () => {
        throw new Error("kaputt");
      }),
    ).rejects.toThrow("kaputt");
    expect(sent.at(-1)).toBeNull();
  });

  it("refuses a second run while one is not over", async () => {
    let finish: () => void = () => {};
    const first = asOriginalsRun(
      { sessionId: "s1", task: "check" },
      () => new Promise<void>((done) => (finish = done)),
    );
    await expect(asOriginalsRun({ sessionId: "s2", task: "check" }, async () => {})).rejects.toMatchObject({
      code: "main/originals-run.originalsRunning",
    });
    finish();
    await first;
  });
});
