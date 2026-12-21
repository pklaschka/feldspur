// Sucht ungenutzte Dateien, Exporte und Abhängigkeiten (`vp run knip`, Teil von `vp run check`).
// TypeScript instead of JSON because CSS needs a compiler of its own (see `compilers`).
import type { KnipConfig } from "knip";

/** Reads a stylesheet's `@import`s as imports, so knip sees which packages and files CSS uses. */
function cssImports(text: string): string {
  return [...text.matchAll(/@import\s+(?:url\()?["']([^"']+)["']/g)].map((match) => `import "${match[1]}";`).join("\n");
}

const config: KnipConfig = {
  workspaces: {
    ".": {
      entry: ["scripts/*.{ts,mjs}", "scripts/lint/*.{ts,mjs}", "handbuch/*.ts"],
      // Every workspace lists `css`, even without stylesheets: knip wants each workspace to name the compiled
      // extensions, and a stylesheet added later is checked right away.
      project: ["scripts/**/*.{ts,mjs,css}", "handbuch/**/*.{ts,css}"],
      // Die Paketskripte laufen im Wurzelordner, ihre Werkzeuge gehören zur App (apps/desktop).
      ignoreDependencies: ["better-sqlite3", "electron", "electron-builder"],
    },
    "apps/desktop": {
      // Die Zustandsgalerie hat einen eigenen Einstieg (gallery.html) und Build (vite.gallery.config.ts).
      entry: [
        "src/main/main.ts",
        "src/preload/preload.ts",
        "src/renderer/gallery/main.tsx",
        "vite.gallery.config.ts",
        "test/**/*.{ts,tsx,cjs}",
      ],
      project: ["src/**/*.{ts,tsx,css}", "test/**/*.{ts,tsx}"],
      // Umbau der Oberfläche (#251): Texte und Typen in `src/shared`, die nur die alte Oberfläche nutzte, bleiben
      // für die neue liegen. Mit Stufe 10 wieder streichen; was dann noch ungenutzt ist, fliegt raus.
      ignoreIssues: {
        "src/shared/**": ["exports", "types"],
        // Stufe 6 (Transkription): Verträge, gegen die die Pakete B bis F parallel bauen. Paket G streicht diese
        // drei Zeilen wieder, sobald alle zusammengeführt sind; was dann ungenutzt ist, fliegt raus.
        "src/renderer/rooms/transcription/{store,commands,subject}.ts": ["exports", "types"],
        "src/renderer/rooms/transcription/recording/recordingPlayer.ts": ["exports", "types"],
      },
      ignoreDependencies: [
        // Wird über @feldspur/core gebündelt; die App braucht es selbst für die native Bibliothek im Paket.
        "better-sqlite3",
        // Ruft scripts/package-desktop.mjs auf.
        "electron-builder",
        // Lädt apps/desktop/test/gallery.a11y.ts als Quelltext (require.resolve) und setzt es in die Seite ein.
        "axe-core",
      ],
    },
    "packages/*": {
      entry: ["test/**/*.ts"],
      project: ["src/**/*.{ts,css}", "test/**/*.ts"],
    },
  },
  // Kommen vom System bzw. aus CI, nicht aus npm.
  ignoreBinaries: ["ffmpeg", "ffprobe", "quarto"],
  // Until Tailwind left (Stufe 2.5) its plugin compiled CSS for knip; without it, knip reads CSS only through this.
  compilers: { css: cssImports },
};

export default config;
