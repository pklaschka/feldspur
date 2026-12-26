/**
 * The one place where the UI touches `window.feldspur` (bridge from `apps/desktop/src/preload/preload.ts`). All other
 * modules get the interface via `usePlatform`.
 *
 * This is also where errors from the main process become `FeldspurError` again (`packages/core/src/errors.ts`):
 * whatever a call to the interface throws is then always a `FeldspurError` with code, module and channel.
 */
import { decodeWire, toFeldspurError, type FeldspurError } from "@feldspur/core/errors";
import type { Platform } from "./platform.ts";

/** Error of a call: the transmitted one from the main process, otherwise an unexpected one from the bridge. */
export function reviveError(error: unknown): FeldspurError {
  return decodeWire(error) ?? toFeldspurError(error, "renderer/platform");
}

/** Wraps every call so that errors arrive as `FeldspurError`, whether thrown immediately or as a rejected `Promise`. */
export function addErrorRevival(api: Platform): Platform {
  const wrapWithRevival =
    (platformMethod: (...args: unknown[]) => unknown) =>
    (...args: unknown[]) => {
      try {
        const methodReturn = platformMethod(...args);
        return methodReturn instanceof Promise
          ? methodReturn.catch((error: unknown) => {
              throw reviveError(error);
            })
          : methodReturn;
      } catch (thrown) {
        throw reviveError(thrown);
      }
    };
  const revivingPlatform: Record<string, unknown> = {};
  for (const [memberName, member] of Object.entries(api)) {
    revivingPlatform[memberName] =
      typeof member === "function" ? wrapWithRevival(member as (...args: unknown[]) => unknown) : member;
  }
  return revivingPlatform as unknown as Platform;
}

/** The real interface to the main process, for starting the app in `apps/desktop/src/renderer/main.tsx`. */
export function getBridge(): Platform {
  return addErrorRevival(window.feldspur);
}
