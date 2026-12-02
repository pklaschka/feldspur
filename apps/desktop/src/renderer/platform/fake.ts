/**
 * Attrappe der Schnittstelle zum Hauptprozess für Tests und die Zustandsgalerie. Man gibt nur die Aufrufe an, die
 * der Fall braucht; jeder andere Aufruf wirft mit dem Namen der Methode, damit ein vergessener Aufruf sofort
 * auffällt statt still `undefined` zu liefern.
 */
import { bug } from "@feldspur/core/errors";
import type { Platform } from "./platform.ts";

/** Baut eine Attrappe von `Platform` aus den angegebenen Aufrufen; jeder andere Aufruf wirft mit seinem Namen. */
export function fakePlatform(calls: Partial<Platform> = {}): Platform {
  return new Proxy(calls as Platform, {
    get(target, name) {
      if (name in target) return target[name as keyof Platform];
      return () => {
        throw bug("renderer/platform", `fakePlatform: „${String(name)}“ ist in diesem Fall nicht vorgesehen`);
      };
    },
  });
}
