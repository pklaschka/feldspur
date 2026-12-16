/**
 * Main process for “Feldspur zitieren” (cite Feldspur, issue #163). Asks Zenodo only on a button press and remembers
 * the DOI it found per version in the app's user data folder (not in the project file). Nothing from the project is
 * transmitted.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { app, net } from "electron";
import { log } from "@feldspur/media";
import type { CitationInfo, CitationLookup } from "../shared/api.ts";
import { pickVersionDoi, getZenodoVersionUrl, type VersionDoi } from "../shared/citation.ts";
import { getNowIso } from "@feldspur/core/time";
import { defineErrors, type ErrorsOf, outside } from "@feldspur/core/errors";

const E = defineErrors("main/citation", {
  zenodoStatus: outside<{ status: number }>(),
});
/** Errors from this module; their texts live in `apps/desktop/src/renderer/errors/texts/`. */
export type CitationErrors = ErrorsOf<typeof E>;

/** Release date of the version; set by the build (`apps/desktop/vite.config.ts`, from CITATION.cff). */
declare const __FELDSPUR_RELEASED__: string;

/** How long Feldspur waits for Zenodo. */
const LOOKUP_TIMEOUT_MS = 20_000;

type Stored = Record<string, VersionDoi & { checkedAt: string }>;
const getCitationFilePath = () => join(app.getPath("userData"), "zitieren.json");

function readStored(): Stored {
  try {
    const data = JSON.parse(readFileSync(getCitationFilePath(), "utf8")) as unknown;
    return data && typeof data === "object" ? (data as Stored) : {};
  } catch {
    return {};
  }
}

/** Version, release date and the DOI already remembered; reads only the file in the user data folder, no network. */
export function getCitationInfo(): CitationInfo {
  const version = app.getVersion();
  const known = readStored()[version];
  return {
    version,
    releasePlainDateString: __FELDSPUR_RELEASED__,
    versionDoi: known && typeof known.doi === "string" ? known : null,
  };
}

/** Running request to Zenodo, for cancelling; at most one. */
let running: AbortController | null = null;

/** Looks up the DOI of the running version on Zenodo; only after a button press in the dialog. */
export async function lookupCitationDoi(): Promise<CitationLookup> {
  const version = app.getVersion();
  running?.abort();
  const controller = new AbortController();
  running = controller;
  const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(LOOKUP_TIMEOUT_MS)]);
  const url = getZenodoVersionUrl(version);
  log("cite", `asks Zenodo for version ${version}: ${url}`);
  try {
    const response = await net.fetch(url, { signal, headers: { Accept: "application/json" } });
    if (!response.ok) throw E.zenodoStatus({ status: response.status });
    const found = pickVersionDoi(await response.json(), version);
    if (!found) {
      log("cite", `version ${version} is not on Zenodo yet`);
      return { state: "missing" };
    }
    const entry = { ...found, checkedAt: getNowIso() };
    try {
      mkdirSync(dirname(getCitationFilePath()), { recursive: true });
      writeFileSync(getCitationFilePath(), JSON.stringify({ ...readStored(), [version]: entry }, null, 2));
    } catch {
      // Remembering is a convenience; without the file the app simply asks again next time.
    }
    log("cite", `DOI of version ${version}: ${found.doi}`);
    return { state: "found", versionDoi: entry };
  } catch (error) {
    if (controller.signal.aborted) return { state: "cancelled" };
    log("cite", `Zenodo not reachable: ${error instanceof Error ? error.message : String(error)}`);
    return { state: "offline" };
  } finally {
    if (running === controller) running = null;
  }
}

export function cancelCitationLookup(): void {
  running?.abort();
}
