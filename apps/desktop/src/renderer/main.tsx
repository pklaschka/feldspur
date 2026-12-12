/**
 * Entry point of the UI (Electron renderer process): `index.html` loads this file, it mounts `App` from `shell` into
 * `#root`. The module structure is described in `apps/desktop/src/renderer/README.md`.
 */
// First, before anything that brings its own CSS Module: this file fixes the order of the layers.
import "./styles.css";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { getBridge } from "./platform/index.ts";
import { App } from "./shell/index.ts";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App platform={getBridge()} />
  </StrictMode>,
);
