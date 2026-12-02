/**
 * Die eine Stelle, an der die Oberfläche `window.feldspur` anfasst (Brücke aus
 * `apps/desktop/src/preload/preload.ts`). Alle anderen Module bekommen die Schnittstelle über `usePlatform`.
 *
 * Hier werden auch Fehler aus dem Hauptprozess wieder zu `FeldspurError` (`packages/core/src/errors.ts`): Was ein
 * Aufruf der Schnittstelle wirft, ist danach immer ein `FeldspurError` mit Kennung, Modul und Kanal.
 */
import { decodeWire, toFeldspurError, type FeldspurError } from "@feldspur/core/errors";
import type { Platform } from "./platform.ts";

/** Fehler eines Aufrufs: der übertragene aus dem Hauptprozess, sonst ein unerwarteter aus der Brücke. */
export function reviveError(e: unknown): FeldspurError {
  return decodeWire(e) ?? toFeldspurError(e, "renderer/platform");
}

/** Hüllt jeden Aufruf so ein, dass Fehler als `FeldspurError` ankommen, gleich ob sofort geworfen oder als abgelehnte `Promise`. */
export function withErrors(api: Platform): Platform {
  const wrap =
    (fn: (...args: unknown[]) => unknown) =>
    (...args: unknown[]) => {
      try {
        const result = fn(...args);
        return result instanceof Promise
          ? result.catch((e: unknown) => {
              throw reviveError(e);
            })
          : result;
      } catch (e) {
        throw reviveError(e);
      }
    };
  const out: Record<string, unknown> = {};
  for (const [name, value] of Object.entries(api)) {
    out[name] = typeof value === "function" ? wrap(value as (...args: unknown[]) => unknown) : value;
  }
  return out as unknown as Platform;
}

/** Die echte Schnittstelle zum Hauptprozess, für den Start der App in `apps/desktop/src/renderer/main.tsx`. */
export function bridge(): Platform {
  return withErrors(window.feldspur);
}
