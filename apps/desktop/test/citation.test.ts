/**
 * “Feldspur zitieren” (cite Feldspur): citation in the offered formats and looking up a version's DOI on Zenodo
 * (`apps/desktop/src/shared/citation.ts`). Without network; Zenodo's replies are simulated.
 */
import { describe, expect, it } from "vite-plus/test";
import {
  ALL_VERSIONS_DOI,
  formatCitation,
  isCitationLink,
  pickVersionDoi,
  getZenodoVersionUrl,
} from "../src/shared/citation.ts";

const v050 = { version: "0.5.0", releasePlainDateString: "2026-12-03", doi: ALL_VERSIONS_DOI };

/** Made-up reply in the structure of the Zenodo API (`/api/records?q=conceptrecid:…&all_versions=true`). */
const zenodo = {
  hits: {
    hits: [
      {
        id: 24310418,
        doi: "10.5281/zenodo.24310418",
        metadata: { version: "v0.5.0" },
        links: { self_html: "https://zenodo.org/records/24310418" },
      },
      { id: 24300001, doi: "10.5281/zenodo.24300001", metadata: { version: "v0.4.0" }, links: {} },
    ],
  },
};

describe("citation for Feldspur", () => {
  it("names author, year, title, version and DOI in APA", () => {
    expect(formatCitation("apa", v050)).toBe(
      "Klaschka, Z. N. (2026). Feldspur: Multimediale Feldaufzeichnungen auf einer gemeinsamen Zeitachse " +
        "zusammenführen (Version 0.5.0) [Software]. Zenodo. https://doi.org/10.5281/zenodo.24289969",
    );
  });

  it("returns BibTeX with version, license and DOI", () => {
    const bib = formatCitation("bibtex", v050);
    expect(bib).toMatch(/^@software\{klaschka_feldspur_2026,/);
    for (const line of ["version   = {0.5.0}", "license   = {EUPL-1.2}", `doi       = {${ALL_VERSIONS_DOI}}`])
      expect(bib).toContain(line);
    expect(bib.endsWith("}")).toBe(true);
  });

  it("gives the doi.org address as the plain DOI", () => {
    expect(formatCitation("doi", v050)).toBe(`https://doi.org/${ALL_VERSIONS_DOI}`);
  });
});

describe("DOI of the version on Zenodo", () => {
  it("searches specifically for the version, with and without “v”, in at most 25 records", () => {
    const url = new URL(getZenodoVersionUrl("v0.3.0-rc.3"));
    expect(url.origin + url.pathname).toBe("https://zenodo.org/api/records");
    expect(url.searchParams.get("q")).toBe(
      `conceptrecid:24289969 AND (metadata.version:"0.3.0-rc.3" OR metadata.version:"v0.3.0-rc.3")`,
    );
    expect(Number(url.searchParams.get("size"))).toBeLessThanOrEqual(25);
    expect(url.searchParams.get("all_versions")).toBe("true");
  });
  it.each`
    version    | doi                          | page
    ${"0.5.0"} | ${"10.5281/zenodo.24310418"} | ${"https://zenodo.org/records/24310418"}
    ${"0.4.0"} | ${"10.5281/zenodo.24300001"} | ${"https://zenodo.org/records/24300001"}
  `("finds the DOI $doi for $version, even if Zenodo prefixes “v”", ({ version, doi, page }) => {
    expect(pickVersionDoi(zenodo, version)).toEqual({ doi, url: page });
  });

  it("reports nothing while the version is not on Zenodo yet", () => {
    expect(pickVersionDoi(zenodo, "0.6.0")).toBeNull();
  });

  it("treats an unexpected reply as an error, not as a missing version", () => {
    expect(() => pickVersionDoi({ message: "rate limited" }, "0.5.0")).toThrow("shared/citation.zenodoShape");
  });

  it.each`
    address                                                 | allowed
    ${"https://doi.org/10.5281/zenodo.24289969"}            | ${true}
    ${"https://zenodo.org/records/24310418"}                | ${true}
    ${"https://purl.archive.org/feldspur#sec-methodenteil"} | ${true}
    ${"https://purl.archive.org/feldspur/pdf"}              | ${true}
    ${"https://purl.archive.org/feldspurig"}                | ${false}
    ${"https://purl.archive.org/anderes"}                   | ${false}
    ${"https://example.org/zenodo.org/"}                    | ${false}
    ${"http://zenodo.org/records/1"}                        | ${false}
    ${"file:///etc/passwd"}                                 | ${false}
  `("the dialog opens $address in the browser: $allowed", ({ address, allowed }) => {
    expect(isCitationLink(address)).toBe(allowed);
  });
});
