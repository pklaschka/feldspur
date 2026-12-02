/**
 * Build der Zustandsgalerie (`src/renderer/gallery.html`) nach `out/gallery`: dieselbe Einrichtung wie die App
 * (`vite.config.ts`), aber mit der Galerie als einzigem Einstieg und ohne Haupt- und Preload-Prozess. Aufgerufen
 * von `vp run gallery`; die ausgelieferte App enthält die Galerie nicht.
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
