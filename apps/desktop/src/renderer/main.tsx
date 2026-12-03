/**
 * Entry point of the UI (Electron renderer process): `index.html` loads this file, it mounts `App` from `shell` into
 * `#root`. The module structure is described in `apps/desktop/src/renderer/README.md`.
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
