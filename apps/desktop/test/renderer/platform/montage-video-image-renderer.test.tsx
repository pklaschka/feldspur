// @vitest-environment happy-dom
/**
 * What the UI draws for the export (`renderer/platform/images/MontageVideoImageRenderer.tsx`): the open app answers the main
 * process, and a picture that cannot be drawn does not stop the export.
 */
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import type { Platform } from "../../../src/renderer/platform/index.ts";
import { closeApps, openApp } from "../shell/shell-app.tsx";

type RenderExportImage = Parameters<Platform["onImageRefJPEGRequest"]>[0];

afterEach(() => {
  closeApps();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("The open app", () => {
  it("answers the main process as long as it stands, whatever page it shows", async () => {
    const stopOverlays = vi.fn();
    const stopImageRefJPEGs = vi.fn();
    const onOverlayRequest = vi.fn<Platform["onOverlayRequest"]>(() => stopOverlays);
    const onImageRefJPEGRequest = vi.fn<Platform["onImageRefJPEGRequest"]>(() => stopImageRefJPEGs);
    // When: the app opens without a project
    await openApp("/", null, { onOverlayRequest, onImageRefJPEGRequest });
    // Then: it has said once that it draws
    expect(onOverlayRequest).toHaveBeenCalledOnce();
    expect(onImageRefJPEGRequest).toHaveBeenCalledOnce();
    // When: it closes, then it no longer answers
    closeApps();
    expect(stopOverlays).toHaveBeenCalledOnce();
    expect(stopImageRefJPEGs).toHaveBeenCalledOnce();
  });

  it("answers with nothing for a picture that cannot be read, so the export goes on without it", async () => {
    let renderExportImage: RenderExportImage | undefined;
    await openApp("/", null, {
      onImageRefJPEGRequest: (render) => {
        renderExportImage = render;
        return () => {};
      },
    });
    vi.stubGlobal("fetch", async () => new Response(null, { status: 404 }));
    expect(await renderExportImage!({ sourceId: "gone" }, false)).toBeNull();
  });

  it("gives up a picture that never comes back, so the preview's pictures and later exports get their turn", async () => {
    // Given: the time limit runs out when the test says so
    const timeLimit = new AbortController();
    vi.spyOn(AbortSignal, "timeout").mockReturnValue(timeLimit.signal);
    let renderExportImage: RenderExportImage | undefined;
    await openApp("/", null, {
      onImageRefJPEGRequest: (render) => {
        renderExportImage = render;
        return () => {};
      },
    });
    vi.stubGlobal("fetch", () => new Promise(() => {}));
    // When: as many pictures as are drawn at once never come back
    const stuckImages = [
      renderExportImage!({ sourceId: "stuck1" }, false),
      renderExportImage!({ sourceId: "stuck2" }, false),
    ];
    timeLimit.abort();
    // Then
    expect(await Promise.all(stuckImages)).toEqual([null, null]);
  });
});
