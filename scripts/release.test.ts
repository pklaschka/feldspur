/**
 * Tests the helpers of the release workflow from `scripts/release.ts`: order and validation of the versions, the
 * changelog, the release text and setting the versions in the files (in a throwaway folder).
 */
import { mkdtempSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vite-plus/test";
import {
  bumpFiles,
  getChangelogSection,
  checkNewVersion,
  compareVersions,
  findPreviousTag,
  releaseBody,
  tidyGeneratedNotes,
  updateChangelog,
} from "./release.ts";

const GENERATED = `## What's Changed
### Neu
* Zeitachse: Lagen prüfen by @pklaschka in https://github.com/pklaschka/feldspur/pull/24
### Behoben
* Echtzeit-Schleife by @pklaschka in https://github.com/pklaschka/feldspur/pull/22

## New Contributors
* @jemand made their first contribution in https://github.com/pklaschka/feldspur/pull/30

**Full Changelog**: https://github.com/pklaschka/feldspur/compare/v0.1.0...v0.2.0`;

describe("Versions", () => {
  it("orders pre-releases before the release", () => {
    const sorted = ["0.2.0", "0.2.0-rc.2", "0.1.0", "0.2.0-alpha.1", "0.2.0-rc.10", "0.2.0-beta.1"].sort(
      compareVersions,
    );
    expect(sorted).toEqual(["0.1.0", "0.2.0-alpha.1", "0.2.0-beta.1", "0.2.0-rc.2", "0.2.0-rc.10", "0.2.0"]);
  });

  const tags = ["v0.1.0", "v0.2.0-rc.1", "irgendwas"];

  it.each`
    version         | error                       | scenario
    ${"0.2"}        | ${/is not a valid version/} | ${"invalid"}
    ${"0.2.0-rc.1"} | ${/already exists/}         | ${"duplicate"}
    ${"0.1.5"}      | ${/is smaller than/}        | ${"older than the latest"}
  `("rejects $version: $scenario", ({ version, error }) => {
    expect(() => checkNewVersion(tags, version)).toThrow(error);
  });

  it.each(["0.2.0-rc.2", "0.2.0"])("accepts %s as next version", (version) => {
    expect(() => checkNewVersion(tags, version)).not.toThrow();
  });

  it.each`
    tags                                        | version         | since            | scenario
    ${["v0.1.0", "v0.2.0-rc.1", "v0.2.0-rc.2"]} | ${"0.2.0"}      | ${"v0.1.0"}      | ${"release: since the last release"}
    ${["v0.1.0", "v0.2.0-rc.1", "v0.2.0-rc.2"]} | ${"0.2.0-rc.3"} | ${"v0.2.0-rc.2"} | ${"pre-release: since the last tag"}
    ${[]}                                       | ${"0.1.0"}      | ${null}          | ${"first release: from the beginning"}
  `("collects for $version since $since ($scenario)", ({ tags, version, since }) => {
    expect(findPreviousTag(tags, version)).toBe(since);
  });
});

describe("Changelog", () => {
  it("brings GitHub's notes into the German format", () => {
    // When: GitHub's English notes are prepared
    const notes = tidyGeneratedNotes(GENERATED);
    // Then: headings and entries are German, with link and person
    expect(notes).not.toContain("What's Changed");
    expect(notes).toContain(
      "- Zeitachse: Lagen prüfen ([#24](https://github.com/pklaschka/feldspur/pull/24), @pklaschka)",
    );
    expect(notes).toContain("### Neu dabei");
    expect(notes).toContain("**Alle Änderungen**: https://github.com/pklaschka/feldspur/compare/v0.1.0...v0.2.0");
  });

  it("says so when no pull requests were included", () => {
    expect(tidyGeneratedNotes("**Full Changelog**: x")).toMatch(/^Keine über Pull Requests/);
  });

  it("creates the changelog and combines pre-releases at the release", () => {
    // When: the changelog is created for the first pre-release, then it is at the top
    let md = updateChangelog(null, "0.2.0-rc.1", "2026-11-15", "- A");
    expect(md).toMatch(/^# Changelog/);
    expect(md).toContain("## 0.2.0-rc.1 – 2026-11-15 (Vorabversion)\n\n- A");
    // When: a second one comes, then it is above it
    md = updateChangelog(md, "0.2.0-rc.2", "2026-11-16", "- B");
    expect(md.indexOf("0.2.0-rc.2")).toBeLessThan(md.indexOf("0.2.0-rc.1"));
    // When: the release comes, then it combines the pre-releases, older releases stay
    md = updateChangelog(md + "\n## 0.1.0 – 2026-11-01\n\n- Alt\n", "0.2.0", "2026-11-20", "- A\n- B");
    expect(md).not.toContain("rc.1");
    expect(md).not.toContain("rc.2");
    expect(md).toContain("## 0.2.0 – 2026-11-20\n\n- A\n- B");
    expect(md).toContain("## 0.1.0 – 2026-11-01");
    expect(getChangelogSection(md, "0.2.0")).toBe("- A\n- B");
    expect(getChangelogSection(md, "0.1.0")).toBe("- Alt");
  });

  it.each`
    version         | contains
    ${"0.2.0-rc.1"} | ${"Vorabversion zum Testen"}
    ${"0.2.0"}      | ${"Feldspur-0.2.0-win-x64.exe"}
  `("the release text for $version names “$contains”", ({ version, contains }) => {
    expect(releaseBody(version, "- A", "o/r")).toContain(contains);
  });
});

describe("Version files", () => {
  it("sets version and date in app, metadata, citation examples and README", () => {
    // Given: a folder with all files that carry a version or date
    const root = mkdtempSync(join(tmpdir(), "feldspur-release-"));
    mkdirSync(join(root, "apps", "desktop"), { recursive: true });
    writeFileSync(join(root, "package.json"), '{\n  "name": "feldspur",\n  "version": "0.1.0"\n}\n');
    writeFileSync(join(root, "apps", "desktop", "package.json"), '{ "version": "0.1.0" }\n');
    writeFileSync(join(root, ".zenodo.json"), '{ "title": "x", "version": "0.1.0" }\n');
    writeFileSync(join(root, "CITATION.cff"), "cff-version: 1.2.0\nversion: 0.1.0\nlicense: EUPL-1.2\n");
    mkdirSync(join(root, "handbuch", "bausteine"), { recursive: true });
    const cite =
      "> Klaschka (2026). _Feldspur_\n> (Version 0.1.0) [Software].\n> _Begleittext_ (Stand: 16. November 2026). <https://x>\n";
    writeFileSync(join(root, "handbuch", "bausteine", "_zitieren.qmd"), cite);
    writeFileSync(join(root, "README.qmd"), "---\n# Fester „Stand“\ndate: 2026-11-16\nlang: de\n---\n");
    writeFileSync(
      join(root, "README.md"),
      "**Zuri**<br>\nStand: 16. November 2026\n\n" + cite.replace("[Software]", "\\[Software\\]"),
    );
    // When: the version is set to 0.2.0-rc.1 of 5 November
    const touched = bumpFiles(root, "0.2.0-rc.1", "2026-11-05");
    // Then: all files are touched and carry version and date
    expect(touched.sort()).toEqual([
      ".zenodo.json",
      "CITATION.cff",
      "README.md",
      "README.qmd",
      "apps/desktop/package.json",
      "handbuch/bausteine/_zitieren.qmd",
      "package.json",
    ]);
    expect(readFileSync(join(root, "handbuch", "bausteine", "_zitieren.qmd"), "utf8")).toBe(
      "> Klaschka (2026). _Feldspur_\n> (Version 0.2.0-rc.1) [Software].\n> _Begleittext_ (Stand: 5. November 2026). <https://x>\n",
    );
    expect(readFileSync(join(root, "README.qmd"), "utf8")).toContain("\ndate: 2026-11-05\n");
    const readme = readFileSync(join(root, "README.md"), "utf8");
    expect(readme).toContain("\nStand: 5. November 2026\n");
    expect(readme).toContain("(Version 0.2.0-rc.1) \\[Software\\]");
    expect(readme).toContain("(Stand: 5. November 2026)");
    expect(readFileSync(join(root, "CITATION.cff"), "utf8")).toBe(
      'cff-version: 1.2.0\nversion: 0.2.0-rc.1\ndate-released: "2026-11-05"\nlicense: EUPL-1.2\n',
    );
    expect(JSON.parse(readFileSync(join(root, "package.json"), "utf8")).version).toBe("0.2.0-rc.1");
  });
});
