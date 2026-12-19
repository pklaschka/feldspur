/**
 * Vite+ settings for the whole monorepo: formatting (`vp fmt`), linting (`vp lint`) and tests (`vp test`).
 * How the app is built is separately in `apps/desktop/vite.config.ts`.
 */
import { getRendererPlugins } from "./scripts/renderer-plugins.ts";
import { defineConfig } from "vite-plus";

export default defineConfig({
  // For the UI tests: resolves the Lingui macros and loads the catalogs, like the app build
  // (`apps/desktop/vite.config.ts`).
  plugins: getRendererPlugins(),
  // `docs/redesign/entwurf` is the approved design mock-up: a reference kept as drawn, not code of the app.
  fmt: {
    printWidth: 120,
    ignorePatterns: ["dist/**", "out/**", ".agents/**", "docs/redesign/entwurf/**"],
  },
  lint: {
    ignorePatterns: ["dist/**", "out/**", ".agents/**", "docs/redesign/entwurf/**"],
    // Default plugins plus React: hook rules check whether effects know all values they read.
    plugins: ["eslint", "typescript", "unicorn", "oxc", "react"],
    // React Compiler rules (purity, refs, set-state-in-effect …) come from eslint-plugin-react-hooks and run
    // via Oxlint's JS plugins. The alias keeps them separate from the built-in react-hooks rules.
    jsPlugins: [
      { name: "react-compiler", specifier: "eslint-plugin-react-hooks" },
      // Own rules for the UI (#251): module boundaries, bridge, Temporal, length, colours.
      { name: "feldspur", specifier: "./scripts/lint/feldspur.mjs" },
    ],
    rules: {
      "react-hooks/rules-of-hooks": "error",
      "react-hooks/exhaustive-deps": "error",
    },
    overrides: [
      {
        // Child processes only via runTool (packages/media/src/process.ts): uniform cancellation, time limit, error
        // text.
        files: ["packages/*/src/**", "apps/*/src/**"],
        rules: {
          "no-restricted-imports": [
            "error",
            {
              paths: [
                { name: "node:child_process", message: "Start ffmpeg/ffprobe via runTool from process.ts." },
                { name: "child_process", message: "Start ffmpeg/ffprobe via runTool from process.ts." },
              ],
            },
          ],
        },
      },
      { files: ["packages/media/src/process.ts"], rules: { "no-restricted-imports": "off" } },
      {
        // Code is in English, the UI stays German (AGENTS.md, “Sprache”).
        files: ["packages/**", "apps/**", "scripts/**", "handbuch/*.ts"],
        rules: { "feldspur/english-code": "error" },
      },
      {
        // Names say what something is, single letters only where a convention makes them clear (AGENTS.md, “Namen
        // sagen, was etwas ist”).
        files: ["packages/**", "apps/**", "scripts/**", "handbuch/*.ts"],
        rules: { "feldspur/no-single-letter-names": "error", "feldspur/uppercase-ui": "error" },
      },
      {
        // Errors with code and module instead of `new Error("sentence")`, IPC only via `handle`:
        // packages/core/src/errors.ts.
        files: ["packages/*/src/**", "apps/*/src/**"],
        rules: { "feldspur/no-plain-error": "error", "feldspur/ipc-through-handle": "error" },
      },
      {
        // The error class itself, the bridge (wraps the transferred error) and the export's viewer, which runs as
        // a program of its own without the core.
        files: ["packages/core/src/errors.ts", "apps/desktop/src/preload/preload.ts", "packages/media/src/viewer/**"],
        rules: { "feldspur/no-plain-error": "off" },
      },
      {
        // UI (#251): the React Compiler rules and the own rules from scripts/lint/feldspur.mjs
        // as a hard check. Explained in apps/desktop/src/renderer/README.md.
        files: ["apps/desktop/src/renderer/**"],
        rules: {
          "react-compiler/component-hook-factories": "error",
          "react-compiler/error-boundaries": "error",
          "react-compiler/globals": "error",
          "react-compiler/immutability": "error",
          "react-compiler/incompatible-library": "error",
          "react-compiler/preserve-manual-memoization": "error",
          "react-compiler/purity": "error",
          "react-compiler/refs": "error",
          "react-compiler/set-state-in-effect": "error",
          "react-compiler/set-state-in-render": "error",
          "react-compiler/static-components": "error",
          "react-compiler/unsupported-syntax": "error",
          "react-compiler/use-memo": "error",
          "feldspur/module-boundaries": "error",
          "feldspur/no-bridge": "error",
          "feldspur/no-date": "error",
          "feldspur/max-lines": ["error", 300],
          "feldspur/max-function-lines": ["error", 60],
          "feldspur/no-raw-color": "error",
          "feldspur/no-raw-motion": "error",
          "feldspur/no-fixed-text": "error",
          "feldspur/library-homes": "error",
          "feldspur/css-module-classes": "error",
          "feldspur/enum-from-list": "error",
          "feldspur/data-flags": "error",
          "feldspur/export-docs": "error",
          "feldspur/key-names": "error",
        },
      },
    ],
  },
  test: {
    include: ["packages/*/test/**/*.test.ts", "apps/*/test/**/*.test.{ts,tsx}", "scripts/**/*.test.ts"],
    // A test fails on unexpected console.error/warn (React warnings, crashes caught by an error boundary).
    setupFiles: ["scripts/quiet-console.ts"],
    testTimeout: 30_000,
    // Fixtures are generated and analysed with FFmpeg; on Windows runners that takes longer than 10 s.
    hookTimeout: 60_000,
  },
});
