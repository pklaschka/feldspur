/**
 * Build of the state gallery (`src/renderer/gallery.html`) to `out/gallery`: the same setup as the app
 * (`vite.config.ts`), but with the gallery as the only entry and without main and preload process. Called by `vp run
 * gallery`; the shipped app does not contain the gallery.
 */
import { defineConfig } from "vite-plus";
import { renderer } from "./vite.config.ts";

export default defineConfig({
  ...renderer,
  build: {
    ...renderer.build,
    outDir: "../../out/gallery",
    rolldownOptions: { ...renderer.build.rolldownOptions, input: "src/renderer/gallery.html" },
  },
});
