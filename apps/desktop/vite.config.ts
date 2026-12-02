/**
 * Build der Desktop-App mit Vite+: die Oberfläche (Renderer, `src/renderer`) nach `out/renderer`, Haupt- und
 * Preload-Prozess (`src/main/main.ts`, `src/preload/preload.ts`) nach `out/main`. Von dort lädt Electron beides
 * (siehe `createWindow` in `apps/desktop/src/main/main.ts`).
 */
import { lingui } from "@lingui/vite-plugin";
import tailwindcss from "@tailwindcss/vite";
import { readFileSync } from "node:fs";
import { defineConfig, type UserConfig } from "vite-plus";

type PackConfig = Extract<NonNullable<UserConfig["pack"]>, unknown[]>[number];

// Renderer: `vp build` / `vp dev` (Wurzel src/renderer).
// Haupt- und Preload-Prozess: `vp pack` (tsdown), beide als CommonJS, weil
// sandboxed Preloads kein ESM können. Die Workspace-Pakete liegen als
// TypeScript vor und werden deshalb mit eingebündelt.
// Erscheinungsdatum der Version für „Feldspur zitieren“: setzt der Release-Workflow in CITATION.cff.
const released = /^date-released:\s*"?(\d{4}-\d{2}-\d{2})"?/m.exec(
  readFileSync(new URL("../../CITATION.cff", import.meta.url), "utf8"),
)?.[1];
if (!released) throw new Error("CITATION.cff: date-released fehlt");

const shared: PackConfig = {
  outDir: "out/main",
  // Liest `apps/desktop/src/main/citation.ts` und reicht es an den Dialog „Feldspur zitieren“ weiter.
  define: { __FELDSPUR_RELEASED__: JSON.stringify(released) },
  format: "cjs",
  platform: "node",
  // Electron 45 bringt Node 24 mit (dort gibt es Temporal schon, in Node selbst erst ab 26).
  target: "node24",
  dts: false,
  deps: {
    alwaysBundle: [/^@feldspur\//, "better-sqlite3"],
    // Die gebündelten Abhängigkeiten sind für die eigenständige Electron-Ausgabe beabsichtigt.
    onlyBundle: false,
    // better-sqlite3 wird mit eingebündelt; die native Bibliothek kommt immer über nativeBinding.
    neverBundle: ["electron"],
  },
};

/** Einrichtung der Oberfläche; die Zustandsgalerie (`vite.gallery.config.ts`) baut mit derselben. */
export const renderer = {
  root: "src/renderer",
  base: "./",
  // Tailwind bringt die Plugin-Typen des normalen Vite mit; zur Laufzeit passen sie zu Vite+.
  // Lingui löst die Makros (`Trans`, `t`, `msg`) beim Bauen auf und lädt die Kataloge (`.po`).
  plugins: [tailwindcss(), lingui({ macroTransform: true })] as unknown as NonNullable<UserConfig["plugins"]>,
  build: {
    outDir: "../../out/renderer",
    emptyOutDir: true,
    // Der PDF-Worker ist absichtlich größer als Vites Standard-Schwelle.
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
    // Eigener Durchlauf, damit der Preload eine einzige Datei ohne require() auf Nachbardateien bleibt.
    { ...shared, entry: { preload: "src/preload/preload.ts" }, clean: false },
  ],
});
