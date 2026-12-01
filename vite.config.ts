/**
 * Einstellungen von Vite+ für das ganze Monorepo: Formatieren (`vp fmt`), Linten (`vp lint`) und Tests (`vp test`).
 * Wie die App gebaut wird, steht getrennt in `apps/desktop/vite.config.ts`.
 */
import { defineConfig } from "vite-plus";

export default defineConfig({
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
    jsPlugins: [{ name: "react-compiler", specifier: "eslint-plugin-react-hooks" }],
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
        // Neue Oberfläche (#251): die Regeln des React Compilers als harte Prüfung. Die alte Oberfläche bleibt außen vor
        // (dort 22 Treffer in Review.tsx und Sync.tsx, Stand 01.12.2026); sie verschwindet mit dem Umbau.
        files: ["apps/desktop/src/renderer/{shell,rooms,project,ui,platform}/**"],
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
