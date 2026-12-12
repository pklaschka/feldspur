/**
 * What the UI needs from outside, as an interface. Today that is exactly the bridge to the main process (`FeldspurApi`,
 * `apps/desktop/src/shared/api.ts`); tests and the state gallery plug in a stand-in (`createFakePlatform` in `fake.ts`).
 */
import type { FeldspurApi } from "../../shared/api.ts";

/** The UI's outward interface; today the bridge to the main process. */
export type Platform = FeldspurApi;
