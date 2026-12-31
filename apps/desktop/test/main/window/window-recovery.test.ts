/**
 * The window coming back after its page crashed or hung (`apps/desktop/src/main/window/window-recovery.ts`): the page is loaded
 * anew once by itself, a second crash and a hanging page are the person's decision, and each is noted in the log file.
 */
import { EventEmitter } from "node:events";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

const { app, logs } = await vi.hoisted(async () => {
  const { EventEmitter: Emitter } = await import("node:events");
  const logsFolder = { path: "" };
  const electronApp = Object.assign(new Emitter(), {
    getPath: () => logsFolder.path,
    getVersion: () => "1.2.3",
    getAppMetrics: () => [{ type: "Tab", memory: { workingSetSize: 512 * 1024 } }],
  });
  return { app: electronApp, logs: logsFolder };
});
vi.mock("electron", () => ({ app }));
const { recoverWindow } = await import("../../../src/main/window/window-recovery.ts");

const folder = mkdtempSync(join(tmpdir(), "feldspur-window-recovery-"));
logs.path = join(folder, "logs");
afterAll(() => rmSync(folder, { recursive: true }));

describe("recoverWindow", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.spyOn(process.stderr, "write").mockReturnValue(true);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    app.removeAllListeners();
  });

  it("loads a crashed page anew, says so and notes the reason", async () => {
    const { crash, page, onLoadedAnew, mayLoadAgain } = createWindow();
    crash("oom");
    await settle();
    expect(page.reload).toHaveBeenCalledTimes(1);
    expect(onLoadedAnew).toHaveBeenCalledTimes(1);
    expect(mayLoadAgain).not.toHaveBeenCalled();
    expect(readLog()).toContain("Feldspur 1.2.3");
    expect(readLog()).toContain("page gone (oom, exit code 5) [Tab 512 MB]");
  });

  it("leaves a page alone that ends as it should", async () => {
    const { crash, page } = createWindow();
    crash("clean-exit");
    await settle();
    expect(page.reload).not.toHaveBeenCalled();
  });

  it.each`
    mayLoadAgain | reloadCount | quitCount | what
    ${true}      | ${2}        | ${0}      | ${"loads it once more"}
    ${false}     | ${1}        | ${1}      | ${"ends the app"}
  `("asks when the page crashes again right away, and $what", async ({ mayLoadAgain, reloadCount, quitCount }) => {
    const { crash, page, quit } = createWindow({ mayLoadAgain: mayLoadAgain as boolean });
    crash("crashed");
    await settle();
    crash("crashed");
    await settle();
    expect(page.reload).toHaveBeenCalledTimes(reloadCount as number);
    expect(quit).toHaveBeenCalledTimes(quitCount as number);
  });

  it("loads the page by itself again when the last crash is long ago", async () => {
    const { crash, page, mayLoadAgain } = createWindow();
    crash("crashed");
    await settle();
    await vi.advanceTimersByTimeAsync(61_000);
    crash("crashed");
    await settle();
    expect(page.reload).toHaveBeenCalledTimes(2);
    expect(mayLoadAgain).not.toHaveBeenCalled();
  });

  it("gives up a hanging page only when the person wants it", async () => {
    const waiting = createWindow({ mayGiveUpHanging: false });
    waiting.window.emit("unresponsive");
    await settle();
    expect(waiting.page.forcefullyCrashRenderer).not.toHaveBeenCalled();
    const givingUp = createWindow({ mayGiveUpHanging: true });
    givingUp.window.emit("unresponsive");
    await settle();
    expect(givingUp.page.reload).toHaveBeenCalledTimes(1);
    expect(readLog()).toContain("page hangs");
  });

  it("takes the question back when the page answers again; what is answered then no longer counts", async () => {
    // Given: the page hangs, and the person is asked
    const { window, page, mayGiveUpHanging } = createWindow();
    let answer: (isGivenUp: boolean) => void = () => {};
    mayGiveUpHanging.mockReturnValueOnce(new Promise((resolve) => (answer = resolve)));
    window.emit("unresponsive");
    const abortSignal = mayGiveUpHanging.mock.calls[0]![0];
    expect(abortSignal.aborted).toBe(false);
    // When: the page answers again, and the closing question still says yes
    window.emit("responsive");
    expect(abortSignal.aborted).toBe(true);
    answer(true);
    await settle();
    // Then: the page stays, and the next time it hangs the person is asked again
    expect(page.forcefullyCrashRenderer).not.toHaveBeenCalled();
    window.emit("unresponsive");
    expect(mayGiveUpHanging).toHaveBeenCalledTimes(2);
  });

  it("does not ask a second time when a page given up is loaded anew right after a crash", async () => {
    const { window, crash, page, mayLoadAgain } = createWindow({ mayGiveUpHanging: true });
    crash("crashed");
    await settle();
    window.emit("unresponsive");
    await settle();
    expect(page.reload).toHaveBeenCalledTimes(2);
    expect(mayLoadAgain).not.toHaveBeenCalled();
  });
});

/** A window whose page loads as soon as it is asked to. The answers of the person are given up front. */
function createWindow({ mayLoadAgain = false, mayGiveUpHanging = false } = {}) {
  const page = Object.assign(new EventEmitter(), {
    reload: vi.fn<() => void>(() => void page.emit("did-finish-load")),
    forcefullyCrashRenderer: vi.fn<() => void>(() => crash("killed")),
  });
  const crash = (reason: string) => void page.emit("render-process-gone", {}, { reason, exitCode: 5 });
  const window = Object.assign(new EventEmitter(), { webContents: page, isDestroyed: () => false });
  const steps = {
    mayLoadAgain: vi.fn(async () => mayLoadAgain),
    mayGiveUpHanging: vi.fn(async (_signal: AbortSignal) => mayGiveUpHanging),
    onLoadedAnew: vi.fn<() => void>(),
    quit: vi.fn<() => void>(),
  };
  recoverWindow(window as unknown as Parameters<typeof recoverWindow>[0], steps);
  return { window, page, crash, ...steps };
}

function readLog() {
  return readFileSync(join(logs.path, "window-problems.log"), "utf8");
}
/** Lets what the crash has set going run to its end. */
function settle() {
  return vi.advanceTimersByTimeAsync(1);
}
