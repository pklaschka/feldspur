/**
 * Main process for “Feldspur zitieren” (cite Feldspur, issue #163). Asks Zenodo only on a button press and remembers
 * the DOI it found per version in the app's user data folder (not in the project file). Nothing from the project is
 * transmitted.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { app, net } from "electron";
import { log } from "@feldspur/media";
import type { CitationInfo, CitationLookup } from "../../shared/api/index.ts";
import { pickVersionDoi, getZenodoVersionUrl, type VersionDoi } from "../../shared/citation.ts";
import { getNowIso, toMilliseconds } from "@feldspur/core/time";
import { defineErrors, type ErrorsOf, defineOutsideError } from "@feldspur/core/errors";

/** Release date of the version; set by the build (`apps/desktop/vite.config.ts`, from CITATION.cff). */
declare const __FELDSPUR_RELEASED__: string;

/** The DOIs found so far, by app version, each with when Zenodo was asked (ISO, UTC). */
type StoredDois = Record<string, VersionDoi & { checkedAt: string }>;

const E = defineErrors("main/citation", {
  zenodoStatus: defineOutsideError<{ status: number }>(),
});
/** Errors from this module; their texts live in `apps/desktop/src/renderer/errors/texts/`. */
export type CitationErrors = ErrorsOf<typeof E>;

/** How long Feldspur waits for Zenodo. */
const LOOKUP_TIMEOUT_DURATION_MS = toMilliseconds({ seconds: 20 });

/** Running request to Zenodo, for cancelling; at most one. */
let runningLookup: AbortController | null = null;

/** Version, release date and the DOI already remembered; reads only the file in the user data folder, no network. */
export function getCitationInfo(): CitationInfo {
  const version = app.getVersion();
  const storedDoi = getStoredDois()[version];
  return {
    version,
    releasePlainDateString: __FELDSPUR_RELEASED__,
    versionDoi: storedDoi && typeof storedDoi.doi === "string" ? storedDoi : null,
  };
}

/** Looks up the DOI of the running version on Zenodo; only after a button press in the dialog. */
export async function lookupCitationDoi(): Promise<CitationLookup> {
  const version = app.getVersion();
  runningLookup?.abort();
  const controller = new AbortController();
  runningLookup = controller;
  const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(LOOKUP_TIMEOUT_DURATION_MS)]);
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
      writeFileSync(getCitationFilePath(), JSON.stringify({ ...getStoredDois(), [version]: entry }, null, 2));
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
    if (runningLookup === controller) runningLookup = null;
  }
}

/** Cancel the running request to Zenodo, if there is one (“Abbrechen” in the dialog). */
export function cancelCitationLookup(): void {
  runningLookup?.abort();
}

/** The remembered DOIs; none if the file is missing or unreadable. */
function getStoredDois(): StoredDois {
  try {
    const parsed = JSON.parse(readFileSync(getCitationFilePath(), "utf8")) as unknown;
    return parsed && typeof parsed === "object" ? (parsed as StoredDois) : {};
  } catch {
    return {};
  }
}

/** Where the DOIs found are remembered: in the app's user data folder, not in the project. */
function getCitationFilePath() {
  return join(app.getPath("userData"), "zitieren.json");
}
