/**
 * `window.feldspur`: the UI's bridge to the main process (project file, files, ffmpeg). The methods are described by
 * `FeldspurApi` in `apps/desktop/src/shared/api/index.ts`; the bridge is set up by `apps/desktop/src/preload/preload.ts`, the
 * handlers live under `apps/desktop/src/main/ipc/`. In the UI only `apps/desktop/src/renderer/platform/bridge.ts`
 * accesses it (lint rule `feldspur/no-bridge`).
 */
import type { FeldspurApi } from "../shared/api/index.ts";

declare global {
  /**
   * Set by Vite: `DEV` is true during development and in tests, false in the built app. `MODE` is `"development"`,
   * `"production"` or, in Vitest, `"test"`.
   */
  interface ImportMeta {
    // generic: `MODE` is the name Vite gives it.
    readonly env: { readonly DEV: boolean; readonly MODE: string };
  }

  interface Window {
    feldspur: FeldspurApi;
  }
}
