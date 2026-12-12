/**
 * The run on originals as the main process holds it (`apps/desktop/src/main/file-check-run.ts`): it says start,
 * progress and end in full, also when the work fails, and lets only one run at a time.
 */
import { describe, expect, it, vi } from "vite-plus/test";
import type { FileCheckRun } from "../src/shared/api.ts";

const sent: (FileCheckRun | null)[] = [];
vi.mock("../src/main/state.ts", () => ({
  mainWindow: () => ({
    webContents: {
      isDestroyed: () => false,
      send: (_channel: string, announcedRun: FileCheckRun | null) => sent.push(announcedRun),
    },
  }),
}));
const { trackFileCheckRun, fileCheckRunNow } = await import("../src/main/file-check-run.ts");

describe("a run on originals", () => {
  it("says start, every progress and the end in full", async () => {
    sent.length = 0;
    const result = await trackFileCheckRun({ sessionId: "s1", task: "checking" }, async (progress) => {
      progress({ phase: "checking", done: 0, total: 2, fileName: "a.mp4" });
      expect(fileCheckRunNow()?.progress?.fileName).toBe("a.mp4");
      return "fertig";
    });
    expect(result).toBe("fertig");
    expect(sent).toEqual([
      { sessionId: "s1", task: "checking", progress: null },
      { sessionId: "s1", task: "checking", progress: { phase: "checking", done: 0, total: 2, fileName: "a.mp4" } },
      null,
    ]);
    expect(fileCheckRunNow()).toBeNull();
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
});
