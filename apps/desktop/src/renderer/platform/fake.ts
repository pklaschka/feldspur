/**
 * Attrappe der Schnittstelle zum Hauptprozess für Tests und die Zustandsgalerie. Man gibt nur die Aufrufe an, die
 * der Fall braucht; jeder andere Aufruf wirft mit dem Namen der Methode, damit ein vergessener Aufruf sofort
 * auffällt statt still `undefined` zu liefern.
 */
import type { Platform } from "./platform.ts";

export function fakePlatform(calls: Partial<Platform> = {}): Platform {
  return new Proxy(calls as Platform, {
    get(target, name) {
      if (name in target) return target[name as keyof Platform];
      return () => {
        throw new Error(`fakePlatform: „${String(name)}“ ist in diesem Fall nicht vorgesehen`);
      };
    },
  });
}
