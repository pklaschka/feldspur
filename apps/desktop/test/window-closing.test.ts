/**
 * Closing the window (`apps/desktop/src/main/window-closing.ts`): the UI saves what is typed first, and when that fails or no
 * answer comes, the person decides.
 */
import { EventEmitter } from "node:events";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

const { ipcMain } = await vi.hoisted(async () => {
  const { EventEmitter: Emitter } = await import("node:events");
  return { ipcMain: new Emitter() };
});
vi.mock("electron", () => ({ ipcMain }));
const { saveBeforeClosing } = await import("../src/main/window-closing.ts");

/** A window that closes unless a listener prevents it. The answers of the person are given up front. */
function createWindow({ isCrashed = false, isLoadingMainFrame = false } = {}) {
  const events = new EventEmitter();
  const send = vi.fn();
  let isClosed = false;
  const window = Object.assign(events, {
    webContents: {
      isCrashed: () => isCrashed,
      isLoadingMainFrame: () => isLoadingMainFrame,
      setBackgroundThrottling: vi.fn(),
      send,
    },
    isDestroyed: () => isClosed,
    close: () => {
      let isPrevented = false;
      events.emit("close", { preventDefault: () => (isPrevented = true) });
      if (isPrevented) return;
      isClosed = true;
      events.emit("closed");
    },
  });
  const steps = {
    mayClose: vi.fn<() => boolean>(() => true),
    mayCloseUnsaved: vi.fn<() => boolean>(() => false),
    beforeClosing: vi.fn<() => void>(),
  };
  saveBeforeClosing(window as unknown as Parameters<typeof saveBeforeClosing>[0], steps);
  /** The UI answers an attempt. */
  const answer = (attemptNumber: number, isEverythingSaved: boolean) =>
    ipcMain.emit("window:saved", {}, attemptNumber, isEverythingSaved);
  return { window, send, answer, ...steps, isClosed: () => isClosed };
}

describe("closing the window", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    ipcMain.removeAllListeners();
  });

  it("asks the UI to save once and closes when it answers", () => {
    const { window, send, answer, mayCloseUnsaved, isClosed } = createWindow();
    // When: closed twice in a row
    window.close();
    window.close();
    // Then: the UI is asked once, and the window waits
    expect(send).toHaveBeenCalledExactlyOnceWith("window:closing", 1);
    expect(isClosed()).toBe(false);
    // When, Then
    answer(1, true);
    expect(isClosed()).toBe(true);
    expect(mayCloseUnsaved).not.toHaveBeenCalled();
    expect(ipcMain.listenerCount("window:saved")).toBe(0);
  });

  it("stays open when saving failed and the person goes back, and tries again next time", () => {
    const { window, send, answer, mayCloseUnsaved, beforeClosing, isClosed } = createWindow();
    // When: not everything could be saved, and the person chooses “Zurück”
    window.close();
    answer(1, false);
    // Then: the window stays, nothing was cancelled, and the limit of the attempt is over
    expect(mayCloseUnsaved).toHaveBeenCalledOnce();
    vi.advanceTimersByTime(10_000);
    expect(mayCloseUnsaved).toHaveBeenCalledOnce();
    expect(beforeClosing).not.toHaveBeenCalled();
    expect(isClosed()).toBe(false);
    // When: closed again; Then: the UI saves again, and a late answer to the first attempt does not count
    window.close();
    expect(send).toHaveBeenLastCalledWith("window:closing", 2);
    answer(1, true);
    expect(isClosed()).toBe(false);
    answer(2, true);
    expect(isClosed()).toBe(true);
    expect(beforeClosing).toHaveBeenCalledOnce();
  });

  it("closes without the unsaved changes when the person says so", () => {
    const { window, answer, mayCloseUnsaved, isClosed } = createWindow();
    mayCloseUnsaved.mockReturnValue(true);
    window.close();
    answer(1, false);
    expect(isClosed()).toBe(true);
  });

  it("asks after a few seconds when the UI does not answer", () => {
    const { window, mayCloseUnsaved, isClosed } = createWindow();
    mayCloseUnsaved.mockReturnValue(true);
    window.close();
    vi.advanceTimersByTime(4999);
    expect(mayCloseUnsaved).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(mayCloseUnsaved).toHaveBeenCalledOnce();
    expect(isClosed()).toBe(true);
  });

  it("ignores closing and answers while the question is open", () => {
    const { window, answer, mayCloseUnsaved, isClosed } = createWindow();
    // Given: a system message box lets events through while it waits
    mayCloseUnsaved.mockImplementation(() => {
      window.close();
      answer(1, true);
      return false;
    });
    window.close();
    answer(1, false);
    expect(mayCloseUnsaved).toHaveBeenCalledOnce();
    expect(isClosed()).toBe(false);
  });

  it.each([{ isCrashed: true }, { isLoadingMainFrame: true }])(
    "closes at once when nobody is there who could save: %o",
    (page) => {
      const { window, send, beforeClosing, isClosed } = createWindow(page);
      window.close();
      expect(isClosed()).toBe(true);
      expect(beforeClosing).toHaveBeenCalledOnce();
      expect(send).not.toHaveBeenCalled();
    },
  );

  it("stays open when the person keeps the export, and asks again next time", () => {
    // Given
    const { window, send, answer, mayClose, beforeClosing, isClosed } = createWindow();
    mayClose.mockReturnValue(false);
    // When
    window.close();
    // Then
    expect(isClosed()).toBe(false);
    expect(send).not.toHaveBeenCalled();
    // When: closed again, now allowed; Then: the export is cancelled only once everything is saved
    mayClose.mockReturnValue(true);
    window.close();
    expect(beforeClosing).not.toHaveBeenCalled();
    answer(1, true);
    expect(beforeClosing).toHaveBeenCalledOnce();
    expect(isClosed()).toBe(true);
    expect(mayClose).toHaveBeenCalledTimes(2);
  });
});
