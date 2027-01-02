/**
 * Citation details for Feldspur itself (issue #163): texts for the “Feldspur zitieren” (cite Feldspur) dialog and
 * parsing Zenodo's version list. Without Electron, so main process, UI and tests use the same details.
 *
 * The DOI for all versions and the details about the software are also in CITATION.cff; version and release date come
 * from the built app (the release workflow sets them, see scripts/release.ts).
 */
import { defineErrors, type ErrorsOf, defineOutsideError } from "@feldspur/core/errors";
import type { CitationInfo } from "./api/index.ts";

/** A piece of citation text; `italic` for the title (APA), `doi` for the highlighted DOI. */
export interface CitationPart {
  text: string;
  italic?: boolean;
  doi?: boolean;
}

/** What a citation needs: the version and the DOI to be named (of the version or of all versions). */
export interface CitationInput {
  version: string;
  /** Release date of the version, "2026-12-03". */
  releasePlainDateString: string;
  doi: string;
}

/** DOI of a version on Zenodo, as Feldspur looked it up. */
export interface VersionDoi {
  doi: string;
  /** Page of the version on Zenodo. */
  url: string;
}

const E = defineErrors("shared/citation", {
  zenodoShape: defineOutsideError(),
});
/** Errors from this module; their texts live in `apps/desktop/src/renderer/errors/texts/`. */
export type SharedCitationErrors = ErrorsOf<typeof E>;

/** DOI for all versions (concept DOI on Zenodo); always leads to the newest version. */
export const ALL_VERSIONS_DOI = "10.5281/zenodo.24289969";
/** Id of the same record in the Zenodo API (`conceptrecid`). */
const ZENODO_CONCEPT_ID = "24289969";
const SOFTWARE_TITLE = "Feldspur: Multimediale Feldaufzeichnungen auf einer gemeinsamen Zeitachse zusammenführen";
/** License of the software as it appears in the BibTeX entry. */
const SOFTWARE_LICENSE = "EUPL-1.2";
const AUTHOR = { family: "Klaschka", given: "Zuri Nimca", initials: "Z. N." } as const;

/** The formats in which Feldspur can be cited, each with the function that builds the citation in it. */
const CITATION_PARTS_GETTERS = {
  apa: getAPACitationParts,
  bibtex: getBibTeXCitationParts,
} as const satisfies Record<string, (citation: CitationInput) => CitationPart[]>;

/** A format in which Feldspur can be cited: a key of `CITATION_PARTS_GETTERS`. */
export type CitationFormat = keyof typeof CITATION_PARTS_GETTERS;

/** The same citation as plain text: for copying and for the software line (`methods-table.ts`). */
export function formatCitation(format: CitationFormat, citation: CitationInput): string {
  return getCitationParts(format, citation)
    .map((citationPart) => citationPart.text)
    .join("");
}

/** What the citation names: version, release date, and the DOI of this version or, until it is known, of all. */
export function getCitationInput(citationInfo: CitationInfo): CitationInput {
  return {
    version: citationInfo.version,
    releasePlainDateString: citationInfo.releasePlainDateString,
    doi: citationInfo.versionDoi?.doi ?? ALL_VERSIONS_DOI,
  };
}

export function getDoiUrl(doi: string) {
  return `https://doi.org/${doi}`;
}

/**
 * Search for exactly this Feldspur version in the public Zenodo API (without a token). The search targets the version
 * number (with and without “v”), so it does not matter how many versions already exist: without login, Zenodo returns
 * at most 25 records per page (it rejects larger pages with 400).
 */
export function getZenodoVersionUrl(version: string): string {
  const bare = toBareVersion(version).replace(/[^\w.+-]/g, "");
  const params = new URLSearchParams({
    q: `conceptrecid:${ZENODO_CONCEPT_ID} AND (metadata.version:"${bare}" OR metadata.version:"v${bare}")`,
    all_versions: "true",
    size: "25",
    sort: "newest",
  });
  return `https://zenodo.org/api/records?${params}`;
}

/** The citation in the requested format, in pieces (for display) and as text (for copying). */
export function getCitationParts(format: CitationFormat, citation: CitationInput): CitationPart[] {
  return CITATION_PARTS_GETTERS[format](citation);
}

/**
 * Finds the record of the running version in the Zenodo API's reply. Zenodo takes the version from the GitHub tag
 * (“v0.3.0”), so a leading “v” does not count. Returns null if the version is not (yet) included.
 */
export function pickVersionDoi(response: unknown, version: string): VersionDoi | null {
  const hits = (response as { hits?: { hits?: unknown } } | null)?.hits?.hits;
  if (!Array.isArray(hits)) throw E.zenodoShape();
  const want = toBareVersion(version);
  for (const hit of hits as {
    doi?: unknown;
    id?: unknown;
    metadata?: { version?: unknown };
    links?: { self_html?: unknown };
  }[]) {
    if (typeof hit?.metadata?.version !== "string" || toBareVersion(hit.metadata.version) !== want) continue;
    if (typeof hit.doi !== "string" || !/^10\.\d{4,}\/\S+$/.test(hit.doi)) continue;
    const page =
      typeof hit.links?.self_html === "string" && hit.links.self_html.startsWith("https://zenodo.org/")
        ? hit.links.self_html
        : `https://zenodo.org/records/${String(hit.id ?? "")}`;
    return { doi: hit.doi, url: page };
  }
  return null;
}

/**
 * Only these addresses may be opened in the browser by the dialogs: DOI, Zenodo and the handbook via its permanent
 * address.
 */
export function isCitationLink(url: string): boolean {
  return /^https:\/\/(doi\.org\/|zenodo\.org\/|purl\.archive\.org\/feldspur(?:[/#?]|$))/.test(url);
}

function toBareVersion(version: string) {
  return version.trim().replace(/^v/i, "");
}

/** A reference in APA style, as running text. */
function getAPACitationParts({ version, releasePlainDateString, doi }: CitationInput): CitationPart[] {
  const { year } = Temporal.PlainDate.from(releasePlainDateString);
  return [
    { text: `${AUTHOR.family}, ${AUTHOR.initials} (${year}). ` },
    { text: SOFTWARE_TITLE, italic: true },
    { text: ` (Version ${version}) [Software]. Zenodo. ` },
    { text: getDoiUrl(doi), doi: true },
  ];
}

/** An entry for a BibTeX file. */
function getBibTeXCitationParts({ version, releasePlainDateString, doi }: CitationInput): CitationPart[] {
  const { year } = Temporal.PlainDate.from(releasePlainDateString);
  const key = `${AUTHOR.family.toLowerCase()}_feldspur_${year}`;
  return [
    {
      text: [
        `@software{${key},`,
        `  author    = {${AUTHOR.family}, ${AUTHOR.given}},`,
        `  title     = {{${SOFTWARE_TITLE}}},`,
        `  year      = {${year}},`,
        `  version   = {${version}},`,
        `  publisher = {Zenodo},`,
        `  license   = {${SOFTWARE_LICENSE}},`,
        `  doi       = {`,
      ].join("\n"),
    },
    { text: doi, doi: true },
    { text: `},\n  url       = {${getDoiUrl(doi)}}\n}` },
  ];
}
