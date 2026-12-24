// @vitest-environment happy-dom
/**
 * What the UI draws for the export (`renderer/platform/MontageVideoImageRenderer.tsx`): the open app answers the main
 * process, and a picture that cannot be drawn does not stop the export.
 */
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import type { Platform } from "../src/renderer/platform/index.ts";
import { closeApps, openApp } from "./shell-app.tsx";

type RenderStill = Parameters<Platform["onStillRequest"]>[0];

afterEach(() => {
  closeApps();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("The open app", () => {
  it("answers the main process as long as it stands, whatever page it shows", async () => {
    const stopOverlays = vi.fn();
    const stopStills = vi.fn();
    const onOverlayRequest = vi.fn<Platform["onOverlayRequest"]>(() => stopOverlays);
    const onStillRequest = vi.fn<Platform["onStillRequest"]>(() => stopStills);
    // When: the app opens without a project
    await openApp("/", null, { onOverlayRequest, onStillRequest });
    // Then: it has said once that it draws
    expect(onOverlayRequest).toHaveBeenCalledOnce();
    expect(onStillRequest).toHaveBeenCalledOnce();
    // When: it closes, then it no longer answers
    closeApps();
    expect(stopOverlays).toHaveBeenCalledOnce();
    expect(stopStills).toHaveBeenCalledOnce();
  });

  it("answers with nothing for a picture that cannot be read, so the export goes on without it", async () => {
    let renderStill: RenderStill | undefined;
    await openApp("/", null, {
      onStillRequest: (render) => {
        renderStill = render;
        return () => {};
      },
    });
    vi.stubGlobal("fetch", async () => new Response(null, { status: 404 }));
    expect(await renderStill!({ sourceId: "gone" }, false)).toBeNull();
  });

  it("gives up a picture that never comes back, so the preview's pictures and later exports get their turn", async () => {
    // Given: the time limit runs out when the test says so
    const timeLimit = new AbortController();
    vi.spyOn(AbortSignal, "timeout").mockReturnValue(timeLimit.signal);
    let renderStill: RenderStill | undefined;
    await openApp("/", null, {
      onStillRequest: (render) => {
        renderStill = render;
        return () => {};
      },
    });
    vi.stubGlobal("fetch", () => new Promise(() => {}));
    // When: as many pictures as are drawn at once never come back
    const stuckStills = [renderStill!({ sourceId: "stuck1" }, false), renderStill!({ sourceId: "stuck2" }, false)];
    timeLimit.abort();
    // Then
    expect(await Promise.all(stuckStills)).toEqual([null, null]);
  });
});
