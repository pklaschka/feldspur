/**
 * `window.feldspur`: die Brücke der Oberfläche zum Hauptprozess (Projektdatei, Dateien, ffmpeg). Die Methoden
 * beschreibt `FeldspurApi` in `apps/desktop/src/shared/api.ts`; die Brücke dazu legt
 * `apps/desktop/src/preload/preload.ts` an, die Handler liegen unter `apps/desktop/src/main/ipc/`. In der Oberfläche
 * greift nur `apps/desktop/src/renderer/platform/bridge.ts` darauf zu (Lint-Regel `feldspur/no-bridge`).
 */
import type { FeldspurApi } from "../shared/api.ts";

declare global {
  /** Von Vite gesetzt: `DEV` ist beim Entwickeln und in Tests wahr, in der gebauten App falsch. */
  interface ImportMeta {
    readonly env: { readonly DEV: boolean };
  }

  interface Window {
    feldspur: FeldspurApi;
  }
}
