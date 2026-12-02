/**
 * Einstellungen von Vite+ für das ganze Monorepo: Formatieren (`vp fmt`), Linten (`vp lint`) und Tests (`vp test`).
 * Wie die App gebaut wird, steht getrennt in `apps/desktop/vite.config.ts`.
 */
import { rendererPlugins } from "./scripts/renderer-plugins.ts";
import { defineConfig } from "vite-plus";

export default defineConfig({
  // Für die Tests der Oberfläche: löst die Lingui-Makros auf und lädt die Kataloge, wie der Bau der App
  // (`apps/desktop/vite.config.ts`).
  plugins: rendererPlugins(),
  fmt: {
    printWidth: 120,
    ignorePatterns: ["dist/**", "out/**", ".agents/**"],
  },
  lint: {
    ignorePatterns: ["dist/**", "out/**", ".agents/**"],
    // Standard-Plugins plus React: Hook-Regeln prüfen, ob Effekte alle Werte kennen, die sie lesen.
    plugins: ["eslint", "typescript", "unicorn", "oxc", "react"],
    // Regeln des React Compilers (purity, refs, set-state-in-effect …) kommen aus eslint-plugin-react-hooks und laufen
    // über die JS-Plugins von Oxlint. Der Alias hält sie von den eingebauten react-hooks-Regeln getrennt.
    jsPlugins: [
      { name: "react-compiler", specifier: "eslint-plugin-react-hooks" },
      // Eigene Regeln für die Oberfläche (#251): Modulgrenzen, Brücke, Temporal, Länge, Farben.
      { name: "feldspur", specifier: "./scripts/lint/feldspur.mjs" },
    ],
    rules: {
      "react-hooks/rules-of-hooks": "error",
      "react-hooks/exhaustive-deps": "error",
    },
    overrides: [
      {
        // Kindprozesse nur über runTool (packages/media/src/process.ts): einheitlicher Abbruch, Zeitlimit, Fehlertext.
        files: ["packages/*/src/**", "apps/*/src/**"],
        rules: {
          "no-restricted-imports": [
            "error",
            {
              paths: [
                { name: "node:child_process", message: "ffmpeg/ffprobe über runTool aus process.ts starten." },
                { name: "child_process", message: "ffmpeg/ffprobe über runTool aus process.ts starten." },
              ],
            },
          ],
        },
      },
      { files: ["packages/media/src/process.ts"], rules: { "no-restricted-imports": "off" } },
      {
        // Fehler mit Kennung und Modul statt `new Error("Satz")`, IPC nur über `handle`: packages/core/src/errors.ts.
        files: ["packages/*/src/**", "apps/*/src/**"],
        rules: { "feldspur/no-plain-error": "error", "feldspur/ipc-through-handle": "error" },
      },
      {
        // Die Fehlerklasse selbst, die Brücke (verpackt den übertragenen Fehler) und der Viewer der Ausgabe, der als
        // eigenes Programm ohne den Kern läuft.
        files: ["packages/core/src/errors.ts", "apps/desktop/src/preload/preload.ts", "packages/media/src/viewer/**"],
        rules: { "feldspur/no-plain-error": "off" },
      },
      {
        // Oberfläche (#251): die Regeln des React Compilers und die eigenen Regeln aus scripts/lint/feldspur.mjs
        // als harte Prüfung. Erklärt in apps/desktop/src/renderer/README.md.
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
          "feldspur/no-fixed-text": "error",
          "feldspur/library-homes": "error",
          "feldspur/export-docs": "error",
        },
      },
    ],
  },
  test: {
    include: ["packages/*/test/**/*.test.ts", "apps/*/test/**/*.test.{ts,tsx}", "scripts/**/*.test.ts"],
    testTimeout: 30_000,
    // Fixtures werden mit FFmpeg erzeugt und analysiert; auf Windows-Runnern dauert das länger als 10 s.
    hookTimeout: 60_000,
  },
});
