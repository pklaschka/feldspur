/**
 * Closing the window (`apps/desktop/src/main/window-closing.ts`): the UI saves what is typed first, and a UI that does
 * not answer holds nothing up for long.
 */
import { EventEmitter } from "node:events";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

const { ipcMain } = await vi.hoisted(async () => {
  const { EventEmitter: Emitter } = await import("node:events");
  return { ipcMain: new Emitter() };
});
vi.mock("electron", () => ({ ipcMain }));
const { saveBeforeClosing } = await import("../src/main/window-closing.ts");

/** A window that closes unless a listener prevents it. */
function createWindow({
  mayClose = () => true,
  isCrashed = false,
}: { mayClose?: () => boolean; isCrashed?: boolean } = {}) {
  const events = new EventEmitter();
  const send = vi.fn();
  let isClosed = false;
  const window = Object.assign(events, {
    webContents: { isCrashed: () => isCrashed, send },
    isDestroyed: () => isClosed,
    close: () => {
      let isPrevented = false;
      events.emit("close", { preventDefault: () => (isPrevented = true) });
      if (!isPrevented) isClosed = true;
    },
  });
  saveBeforeClosing(window as unknown as Parameters<typeof saveBeforeClosing>[0], mayClose);
  return { window, send, isClosed: () => isClosed };
}

describe("closing the window", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    ipcMain.removeAllListeners();
  });

  it("asks the UI to save once and closes when it answers", () => {
    const { window, send, isClosed } = createWindow();
    // When: closed twice in a row
    window.close();
    window.close();
    // Then: the UI is asked once, and the window waits
    expect(send).toHaveBeenCalledExactlyOnceWith("window:closing");
    expect(isClosed()).toBe(false);
    // When, Then
    ipcMain.emit("window:saved");
    expect(isClosed()).toBe(true);
  });

  it("closes after a few seconds when the UI does not answer", () => {
    const { window, isClosed } = createWindow();
    window.close();
    vi.advanceTimersByTime(4999);
    expect(isClosed()).toBe(false);
    vi.advanceTimersByTime(1);
    expect(isClosed()).toBe(true);
  });

  it("closes at once when the UI has crashed", () => {
    const { window, send, isClosed } = createWindow({ isCrashed: true });
    window.close();
    expect(isClosed()).toBe(true);
    expect(send).not.toHaveBeenCalled();
  });

  it("stays open when the person keeps the export, and asks again next time", () => {
    // Given
    const mayClose = vi.fn<() => boolean>(() => false);
    const { window, send, isClosed } = createWindow({ mayClose });
    // When
    window.close();
    // Then
    expect(isClosed()).toBe(false);
    expect(send).not.toHaveBeenCalled();
    // When: closed again, now allowed; Then: the question is not asked a third time as the window closes
    mayClose.mockReturnValue(true);
    window.close();
    ipcMain.emit("window:saved");
    expect(isClosed()).toBe(true);
    expect(mayClose).toHaveBeenCalledTimes(2);
  });
});
