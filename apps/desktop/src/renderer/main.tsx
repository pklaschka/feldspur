/**
 * Einstieg der Oberfläche (Renderer-Prozess von Electron): `index.html` lädt diese Datei, sie hängt `App` aus
 * `shell` in `#root`. Der Aufbau in Modulen steht in `apps/desktop/src/renderer/README.md`.
 */
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { bridge } from "./platform/index.ts";
import { App } from "./shell/index.ts";
import "./styles.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App platform={bridge()} />
  </StrictMode>,
);
