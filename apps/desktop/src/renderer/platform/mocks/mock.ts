/**
 * MOCK FUNCTIONS ONLY, FOR TESTS AND THE STATE GALLERY. NOTHING HERE RUNS IN THE REAL APP, SO IT NEED NOT BE REVIEWED.
 *
 * Stand-in for the interface to the main process, for tests and the state gallery. You only specify the calls the case
 * needs; every other call throws with the method's name, so a forgotten call shows up immediately instead of silently
 * returning `undefined`. The channels the main process speaks on by itself (`on…`) are the exception: the app listens
 * to them from its start, so a case that does not provide one gets a channel on which nothing is ever said.
 *
 * Ready-made answers for the calls of the transcription: `createTranscriptionStandIns` (`mockTranscription.ts`),
 * of the export: `createExportStandIns` (`mockExport.ts`).
 */
import { createBugError } from "@feldspur/core/errors";
import type { Platform } from "../platform.ts";

/** Names of the channels the main process speaks on by itself: `onCollecting`, `onMenuCommand`. */
const CHANNEL = /^on[A-Z]/;

/**
 * Builds a stand-in for `Platform` from the given calls; every other call throws with its name, and every other
 * channel (`on…`) stays silent.
 */
export function createMockPlatform(calls: Partial<Platform> = {}): Platform {
  return new Proxy(calls as Platform, {
    get(target, name) {
      if (name in target) return target[name as keyof Platform];
      // Listening returns the function that stops listening.
      if (typeof name === "string" && CHANNEL.test(name)) return () => () => {};
      return () => {
        throw createBugError("renderer/platform", `mockPlatform: “${String(name)}” is not provided for in this case`);
      };
    },
  });
}
