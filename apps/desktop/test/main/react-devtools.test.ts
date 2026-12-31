/**
 * React DevTools while developing (`apps/desktop/src/main/react-devtools.ts`): the window waits for the extension, but
 * not forever, and a failure never stops the app.
 */
import { afterEach, describe, expect, it, vi } from "vite-plus/test";

const installer = vi.hoisted(() => ({ install: vi.fn() }));

vi.mock("electron", () => ({
  session: { defaultSession: { serviceWorkers: { startWorkerForScope: async () => {} } } },
}));
vi.mock("electron-devtools-installer", () => ({
  installExtension: installer.install,
  REACT_DEVELOPER_TOOLS: { id: "react" },
}));

const { loadReactDevtools } = await import("../../src/main/react-devtools.ts");

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("loadReactDevtools", () => {
  it("resolves once the extension is installed", async () => {
    installer.install.mockResolvedValueOnce({ url: "chrome-extension://react/", version: "7" });
    const info = vi.spyOn(console, "info").mockImplementation(() => {});
    await loadReactDevtools();
    expect(info).toHaveBeenCalledWith("React DevTools 7 loaded");
  });

  it("gives up waiting when the download stalls, so the window still opens", async () => {
    // Given: a download that never finishes
    vi.useFakeTimers();
    installer.install.mockReturnValueOnce(new Promise(() => {}));
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    // When: the waiting time passes
    const loading = loadReactDevtools();
    await vi.advanceTimersByTimeAsync(15_000);
    // Then: loading is over, with a warning
    await loading;
    expect(warn).toHaveBeenCalledWith(expect.stringContaining("not loaded within 15 s"));
  });

  it("goes on without the extension when installing fails", async () => {
    installer.install.mockRejectedValueOnce(new TypeError("offline"));
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    await loadReactDevtools();
    expect(warn).toHaveBeenCalledWith("React DevTools not loaded:", expect.any(TypeError));
  });
});
