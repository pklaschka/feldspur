/**
 * Build of the desktop app with Vite+: the UI (renderer, `src/renderer`) to `out/renderer`, main and preload process
 * (`src/main/main.ts`, `src/preload/preload.ts`) to `out/main`. Electron loads both from there (see `createWindow` in
 * `apps/desktop/src/main/main.ts`).
 */
import tailwindcss from "@tailwindcss/vite";
import { readFileSync } from "node:fs";
import { defineConfig, type UserConfig } from "vite-plus";
import { rendererPlugins } from "../../scripts/renderer-plugins.ts";

type PackConfig = Extract<NonNullable<UserConfig["pack"]>, unknown[]>[number];

// Renderer: `vp build` / `vp dev` (root src/renderer).
// Main and preload process: `vp pack` (tsdown), both as CommonJS, because
// sandboxed preloads cannot do ESM. The workspace packages are
// TypeScript and are therefore bundled in.
// Release date of the version for “Feldspur zitieren” (cite Feldspur): set by the release workflow in CITATION.cff.
const released = /^date-released:\s*"?(\d{4}-\d{2}-\d{2})"?/m.exec(
  readFileSync(new URL("../../CITATION.cff", import.meta.url), "utf8"),
)?.[1];
if (!released) throw new Error("CITATION.cff: date-released missing");

const shared: PackConfig = {
  outDir: "out/main",
  // Reads `apps/desktop/src/main/citation.ts` and passes it on to the “Feldspur zitieren” (cite Feldspur) dialog.
  define: { __FELDSPUR_RELEASED__: JSON.stringify(released) },
  format: "cjs",
  platform: "node",
  // Electron 45 ships Node 24 (Temporal exists there already, in Node itself only from 26).
  target: "node24",
  dts: false,
  deps: {
    alwaysBundle: [/^@feldspur\//, "better-sqlite3"],
    // The bundled dependencies are intended for the self-contained Electron output.
    onlyBundle: false,
    // better-sqlite3 is bundled in; the native library always comes via nativeBinding.
    neverBundle: ["electron"],
  },
};

/** Setup of the UI; the state gallery (`vite.gallery.config.ts`) builds with the same one. */
export const renderer = {
  root: "src/renderer",
  base: "./",
  // Tailwind brings the plugin types of plain Vite; at runtime they fit Vite+.
  // Lingui and the React Compiler: `scripts/renderer-plugins.ts`.
  plugins: [tailwindcss() as unknown as NonNullable<UserConfig["plugins"]>[number], ...rendererPlugins()],
  build: {
    outDir: "../../out/renderer",
    emptyOutDir: true,
    // The PDF worker is deliberately larger than Vite's default threshold.
    chunkSizeWarningLimit: 1200,
    rolldownOptions: {
      onLog(level, log, defaultHandler) {
        if (level === "warn" && log.code === "MODULE_LEVEL_DIRECTIVE" && log.message.includes('"use client"')) {
          return;
        }
        defaultHandler(level, log);
      },
    },
  },
} satisfies UserConfig;

export default defineConfig({
  ...renderer,
  pack: [
    { ...shared, entry: { main: "src/main/main.ts" }, clean: true },
    // Separate pass so the preload stays a single file without require() of neighbouring files.
    { ...shared, entry: { preload: "src/preload/preload.ts" }, clean: false },
  ],
});
