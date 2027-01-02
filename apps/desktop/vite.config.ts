/**
 * Build of the desktop app with Vite+: the UI (renderer, `src/renderer`) to `out/renderer`, main and preload process
 * (`src/main/main.ts`, `src/preload/preload.ts`) to `out/main`. Electron loads both from there (see `createWindow` in
 * `apps/desktop/src/main/main.ts`).
 */
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { defineConfig, type UserConfig } from "vite-plus";
import { getRendererPlugins } from "../../scripts/renderer-plugins.ts";

type PackConfig = Extract<NonNullable<UserConfig["pack"]>, unknown[]>[number];

// Renderer: `vp build` / `vp dev` (root src/renderer).
// Main and preload process: `vp pack` (tsdown), both as CommonJS, because
// sandboxed preloads cannot do ESM. The workspace packages are
// TypeScript and are therefore bundled in.
// Release date of the version for “Feldspur zitieren” (cite Feldspur): set by the release workflow in CITATION.cff.
const released = /^date-released:\s*"?(\d{4}-\d{2}-\d{2})"?/m.exec(
  readFileSync(new URL("../../CITATION.cff", import.meta.url), "utf8"),
)?.[1];

/** Imports with “?raw” yield the file as its text; `vp build` and the tests can do that by themselves, `vp pack` not. */
const rawImports = {
  name: "raw-imports",
  resolveId: (specifier: string, importer: string | undefined) =>
    specifier.endsWith("?raw") && importer ? resolve(dirname(importer), specifier) : null,
  load: (id: string) =>
    id.endsWith("?raw")
      ? {
          code: `export default ${JSON.stringify(readFileSync(id.slice(0, -"?raw".length), "utf8"))};`,
          moduleType: "js" as const,
        }
      : null,
};

/** The page inside the frame of the room “Vorschau”, an entry of its own in the app and in the state gallery. */
export const EMBEDDED_VIEWER_PAGE = "src/renderer/embedded-viewer.html";

if (!released) throw new Error("CITATION.cff: date-released missing");

const shared: PackConfig = {
  plugins: [rawImports],
  outDir: "out/main",
  // Reads `apps/desktop/src/main/project/citation.ts` and passes it on to the “Feldspur zitieren” (cite Feldspur) dialog.
  define: { __FELDSPUR_RELEASED__: JSON.stringify(released) },
  format: "cjs",
  platform: "node",
  // Electron 45 ships Node 24 (Temporal exists there already, in Node itself only from 26).
  target: "node24",
  dts: false,
  deps: {
    // pdfjs-dist: the package has no node_modules, so pdf.js (page count of PDF scans) must be in the bundle too.
    alwaysBundle: [/^@feldspur\//, "better-sqlite3", /^pdfjs-dist\//],
    // The bundled dependencies are intended for the self-contained Electron output.
    onlyBundle: false,
    // better-sqlite3 is bundled in; the native library always comes via nativeBinding.
    // electron-devtools-installer: only required while developing (`src/main/react-devtools.ts`), from node_modules.
    neverBundle: ["electron", "electron-devtools-installer"],
  },
};

/** Setup of the UI; the state gallery (`vite.gallery.config.ts`) builds with the same one. */
export const renderer = {
  root: "src/renderer",
  base: "./",
  // Lingui and the React Compiler: `scripts/renderer-plugins.ts`.
  plugins: getRendererPlugins(),
  // `vp dev` looks for the dependencies of these pages before it starts. Without the list it takes `input` below, whose
  // paths it cannot find: it resolves them from `root`, `vp build` from here. Dependencies found only while the app
  // loads are bundled in several passes, which can leave two copies of React (“Invalid hook call”).
  optimizeDeps: { entries: ["index.html", "embedded-viewer.html"] },
  build: {
    outDir: "../../out/renderer",
    emptyOutDir: true,
    // The PDF worker is deliberately larger than Vite's default threshold.
    chunkSizeWarningLimit: 1200,
    rolldownOptions: {
      // Two pages: the app, and the page inside the frame of the room “Vorschau” (`rooms/preview/embeddedViewer/page`),
      // which the app loads as `./embedded-viewer.html` beside its own.
      input: ["src/renderer/index.html", EMBEDDED_VIEWER_PAGE],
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
