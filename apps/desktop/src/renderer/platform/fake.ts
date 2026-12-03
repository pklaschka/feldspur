/**
 * Stand-in for the interface to the main process, for tests and the state gallery. You only specify the calls the case
 * needs; every other call throws with the method's name, so a forgotten call shows up immediately instead of silently
 * returning `undefined`.
 */
import { bug } from "@feldspur/core/errors";
import type { Platform } from "./platform.ts";

/** Builds a stand-in for `Platform` from the given calls; every other call throws with its name. */
export function fakePlatform(calls: Partial<Platform> = {}): Platform {
  return new Proxy(calls as Platform, {
    get(target, name) {
      if (name in target) return target[name as keyof Platform];
      return () => {
        throw bug("renderer/platform", `fakePlatform: “${String(name)}” is not provided for in this case`);
      };
    },
  });
}
