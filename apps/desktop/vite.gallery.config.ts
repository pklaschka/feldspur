/**
 * Build of the state gallery (`src/renderer/gallery.html`) to `out/gallery`: the same setup as the app
 * (`vite.config.ts`), but with the gallery in place of the app's page (the page of the embedded viewer stays, the room
 * “Vorschau” loads it there too) and without main and preload process. Called by `vp run gallery`; the shipped app
 * does not contain the gallery.
 */
import { defineConfig } from "vite-plus";
import { EMBEDDED_VIEWER_PAGE, renderer } from "./vite.config.ts";

export default defineConfig({
  ...renderer,
  build: {
    ...renderer.build,
    outDir: "../../out/gallery",
    rolldownOptions: { ...renderer.build.rolldownOptions, input: ["src/renderer/gallery.html", EMBEDDED_VIEWER_PAGE] },
  },
});
