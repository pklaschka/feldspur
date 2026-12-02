/**
 * `window.feldspur`: die Brücke der Oberfläche zum Hauptprozess (Projektdatei, Dateien, ffmpeg). Die Methoden
 * beschreibt `FeldspurApi` in `apps/desktop/src/shared/api.ts`; die Brücke dazu legt
 * `apps/desktop/src/preload/preload.ts` an, die Handler liegen unter `apps/desktop/src/main/ipc/`. In der Oberfläche
 * greift nur `apps/desktop/src/renderer/platform/bridge.ts` darauf zu (Lint-Regel `feldspur/no-bridge`).
 */
import type { FeldspurApi } from "../shared/api.ts";

declare global {
  interface Window {
    feldspur: FeldspurApi;
  }
}
