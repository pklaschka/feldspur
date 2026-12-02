/**
 * Die eine Stelle, an der die Oberfläche `window.feldspur` anfasst (Brücke aus
 * `apps/desktop/src/preload/preload.ts`). Alle anderen Module bekommen die Schnittstelle über `usePlatform`.
 */
import type { Platform } from "./platform.ts";

/** Die echte Schnittstelle zum Hauptprozess, für den Start der App in `apps/desktop/src/renderer/main.tsx`. */
export function bridge(): Platform {
  return window.feldspur;
}
