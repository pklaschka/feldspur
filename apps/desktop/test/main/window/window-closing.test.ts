/**
 * Closing the window and opening another project (`apps/desktop/src/main/window/window-closing.ts`, `project-switch.ts`): the UI
 * saves what is typed first, and when that fails or no answer comes, the person decides.
 */
import { EventEmitter } from "node:events";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

const { ipcMain, state } = await vi.hoisted(async () => {
  const { EventEmitter: Emitter } = await import("node:events");
  /** The part of the main process's state that switching the project asks for. */
  const mainState = {
    getCurrentStore: vi.fn<() => object | null>(() => ({})),
    getMainWindow: vi.fn<() => object | null>(() => null),
    openStore: vi.fn<(path: string) => object>(() => ({ name: "Anderes" })),
    reportExternalOpenError: vi.fn<(error: unknown) => void>(),
  };
  return { ipcMain: new Emitter(), state: mainState };
});
vi.mock("electron", () => ({ ipcMain, app: { quit: vi.fn() }, powerMonitor: { on: vi.fn() } }));
vi.mock("../../../src/main/project-lifecycle/project-lifecycle.ts", () => state);
vi.mock("../../../src/main/open-project.ts", () => state);
vi.mock("../../../src/main/window/main-window.ts", () => state);
vi.mock("../../../src/main/export/export-run.ts", () => ({ isExportRunning: () => false }));
const { openProjectFromOutside, setProjectSaving, switchProject } =
  await import("../../../src/main/project-lifecycle/project-switch.ts");
const { isCalledByOutdatedWindowPage } = await import("../../../src/main/window/outdated-window-page.ts");
const { keepAtFullSpeed } = await import("../../../src/main/window/background-throttling.ts");
const { closeWhenSystemSessionEnds, saveBeforeClosing } = await import("../../../src/main/window/window-closing.ts");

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

  it.each`
    exportStarts                | startsBefore
    ${"before the UI is asked"} | ${true}
    ${"while the UI is saving"} | ${false}
  `("keeps the page at full speed for an export that starts $exportStarts, until both are over", ({ startsBefore }) => {
    // Given: a window that stays open, and an export that needs its page
    const { window, browserWindow, answer } = createWindow();
    const { setBackgroundThrottling } = window.webContents;
    let endExport = () => {};
    const startExport = () => (endExport = keepAtFullSpeed(browserWindow.webContents));
    if (startsBefore) startExport();
    window.close();
    if (!startsBefore) startExport();
    // When: not everything could be saved, and the person goes back
    answer(1, false);
    // Then
    expect(setBackgroundThrottling.mock.calls).toEqual([[false]]);
    // When, Then: the export is over
    endExport();
    expect(setBackgroundThrottling.mock.calls).toEqual([[false], [true]]);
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

describe("the system's session ends (Windows)", () => {
  it("asks the system to wait and closes the window the usual way", async () => {
    // Given
    const { window, browserWindow, send, answer, isClosed } = createWindow();
    closeWhenSystemSessionEnds(browserWindow);
    const preventDefault = vi.fn();
    // When
    window.emit("query-session-end", { preventDefault });
    // Then
    expect(preventDefault).toHaveBeenCalledOnce();
    await vi.waitFor(() => expect(send).toHaveBeenCalledOnce());
    answer(1, true);
    expect(isClosed()).toBe(true);
  });
});

describe("opening another project", () => {
  /** A window with an open project, whose person answers the question with `losesUnsaved`. */
  function createOpenProject({ losesUnsaved = false } = {}) {
    const createdWindow = createWindow();
    const mayLoseUnsaved = vi.fn(() => losesUnsaved);
    setProjectSaving(createdWindow.saveBeforeLeaving, mayLoseUnsaved);
    state.getMainWindow.mockReturnValue(createdWindow.window);
    return { ...createdWindow, mayLoseUnsaved, reload: createdWindow.window.webContents.reload };
  }
  const waitForReload = () => new Promise((resolve) => setImmediate(resolve));

  beforeEach(() => vi.clearAllMocks());
  afterEach(() => void ipcMain.removeAllListeners());

  it("opens it once the UI has saved, and leaves the page alone", async () => {
    const { send, answer, mayLoseUnsaved, reload, isClosed } = createOpenProject();
    const openOther = vi.fn(() => "opened");
    // When
    const projectSwitch = switchProject(openOther);
    // Then: it waits for the answer
    expect(send).toHaveBeenCalledExactlyOnceWith("window:closing", 1);
    expect(openOther).not.toHaveBeenCalled();
    answer(1, true);
    expect(await projectSwitch).toBe("opened");
    await waitForReload();
    expect(mayLoseUnsaved).not.toHaveBeenCalled();
    expect(reload).not.toHaveBeenCalled();
    expect(isClosed()).toBe(false);
  });

  it("stays with the open project when the person goes back; the window then closes as ever", async () => {
    const { window, answer, isClosed } = createOpenProject();
    const openOther = vi.fn(() => "opened");
    const projectSwitch = switchProject(openOther);
    answer(1, false);
    expect(await projectSwitch).toBeNull();
    expect(openOther).not.toHaveBeenCalled();
    // When, Then
    window.close();
    answer(2, true);
    expect(isClosed()).toBe(true);
  });

  it("starts the page afresh when the person gives up what is not saved", async () => {
    const { answer, reload } = createOpenProject({ losesUnsaved: true });
    const projectSwitch = switchProject(() => "opened");
    answer(1, false);
    expect(await projectSwitch).toBe("opened");
    // Then: calls the old page still had on their way count no more, until the new page is there
    expect(isCalledByOutdatedWindowPage()).toBe(true);
    await waitForReload();
    expect(reload).toHaveBeenCalledOnce();
    expect(isCalledByOutdatedWindowPage()).toBe(false);
  });

  it("does not open a second one while the window saves for the first", async () => {
    const { answer } = createOpenProject();
    const firstSwitch = switchProject(() => "first");
    expect(await switchProject(() => "second")).toBeNull();
    answer(1, true);
    expect(await firstSwitch).toBe("first");
  });

  it("asks nothing while no project is open", async () => {
    const { send } = createOpenProject();
    state.getCurrentStore.mockReturnValueOnce(null);
    expect(await switchProject(() => "opened")).toBe("opened");
    expect(send).not.toHaveBeenCalled();
  });

  it("saves before a file opened from outside, and keeps page and text when that file cannot be opened", async () => {
    // Given
    const { path, remove } = createProjectFile();
    const { answer, reload } = createOpenProject();
    // When
    const opening = openProjectFromOutside(path);
    expect(state.openStore).not.toHaveBeenCalled();
    answer(1, true);
    await opening;
    await waitForReload();
    // Then
    expect(state.openStore).toHaveBeenCalledExactlyOnceWith(path, { create: false });
    expect(reload).toHaveBeenCalledOnce();
    // When: the next one is damaged
    const failure = new Error("damaged");
    state.openStore.mockImplementationOnce(() => {
      throw failure;
    });
    const failedOpening = openProjectFromOutside(path);
    answer(2, true);
    await failedOpening;
    await waitForReload();
    // Then
    expect(state.reportExternalOpenError).toHaveBeenCalledExactlyOnceWith(failure);
    expect(reload).toHaveBeenCalledOnce();
    remove();
  });
});

/** A window that closes unless a listener prevents it. The answers of the person are given up front. */
function createWindow({ isCrashed = false, isLoadingMainFrame = false } = {}) {
  const events = new EventEmitter();
  const page = new EventEmitter();
  const send = vi.fn();
  let isClosed = false;
  const window = Object.assign(events, {
    webContents: {
      isCrashed: () => isCrashed,
      isLoadingMainFrame: () => isLoadingMainFrame,
      isDestroyed: () => false,
      setBackgroundThrottling: vi.fn(),
      send,
      reload: vi.fn<() => void>(() => void page.emit("did-navigate")),
      once: page.once.bind(page),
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
  const browserWindow = window as unknown as Parameters<typeof saveBeforeClosing>[0];
  const saveBeforeLeaving = saveBeforeClosing(browserWindow, steps);
  /** The UI answers an attempt. */
  const answer = (attemptNumber: number, isEverythingSaved: boolean) =>
    ipcMain.emit("window:saved", {}, attemptNumber, isEverythingSaved);
  return { window, browserWindow, saveBeforeLeaving, send, answer, ...steps, isClosed: () => isClosed };
}

/** An empty file with the ending of a project file; only that it is there counts. */
function createProjectFile() {
  const folder = mkdtempSync(join(tmpdir(), "feldspur-project-switch-"));
  const path = join(folder, "Anderes.feldspur");
  writeFileSync(path, "");
  return { path, remove: () => rmSync(folder, { recursive: true }) };
}
