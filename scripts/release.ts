/**
 * Helpers for the release workflow (.github/workflows/release.yml). Only the app gets versions,
 * tags and a changelog; packages/* run along without releases of their own.
 *
 *   vpx scripts/release.ts check <version>                 version valid, new and greater than all previous ones?
 *   vpx scripts/release.ts previous-tag <version>          tag from which the changes are collected
 *   vpx scripts/release.ts prepare <version> <notes.md>    set versions, CITATION.cff, .zenodo.json and CHANGELOG.md
 *   vpx scripts/release.ts body <version> <out.md>         text of the GitHub release from CHANGELOG.md
 *
 * Versions: 1.2.3 (release) or 1.2.3-alpha.1 / -beta.1 / -rc.1 (pre-release). Tags are called v<version>.
 */
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

/** An app version in its parts, for comparing. */
export interface Version {
  major: number;
  minor: number;
  patch: number;
  /** e.g. ["rc", 1]; empty for a release. */
  pre: [string, number] | null;
}

const VERSION_RE = /^(\d+)\.(\d+)\.(\d+)(?:-(alpha|beta|rc)\.(\d+))?$/;
const PRE_ORDER = ["alpha", "beta", "rc"];

const CHANGELOG_HEAD = `# Changelog

Änderungen an der Feldspur-App. Die Einträge entstehen beim Release automatisch aus den Titeln der
zusammengeführten Pull Requests (siehe \`.github/release.yml\` für die Rubriken). Vorabversionen (\`-rc.N\` usw.)
werden beim zugehörigen Release zu einem Abschnitt zusammengefasst.
`;

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  try {
    main(process.argv.slice(2));
  } catch (error) {
    console.error(`::error::${(error as Error).message}`);
    process.exit(1);
  }
}

/** Parses “0.2.0”, “v0.2.0” or “0.2.0-rc.1”; everything else is an error with an understandable text. */
export function parseVersion(text: string): Version {
  const versionMatch = VERSION_RE.exec(text.trim().replace(/^v/, ""));
  if (!versionMatch) throw new Error(`“${text}” is not a valid version (e.g. 0.2.0 or 0.2.0-rc.1)`);
  return {
    major: Number(versionMatch[1]),
    minor: Number(versionMatch[2]),
    patch: Number(versionMatch[3]),
    pre: versionMatch[4] ? [versionMatch[4], Number(versionMatch[5])] : null,
  };
}

/** Vorabversion (alpha, beta, rc) statt Release? */
export function isPrerelease(version: string): boolean {
  return parseVersion(version).pre !== null;
}

/** Semver-Reihenfolge: 0.2.0-alpha.1 < 0.2.0-rc.1 < 0.2.0 < 0.2.1. */
export function compareVersions(a: string, b: string): number {
  const versionA = parseVersion(a);
  const versionB = parseVersion(b);
  const core = versionA.major - versionB.major || versionA.minor - versionB.minor || versionA.patch - versionB.patch;
  if (core !== 0) return core;
  if (!versionA.pre || !versionB.pre) return (versionA.pre ? -1 : 0) - (versionB.pre ? -1 : 0);
  return PRE_ORDER.indexOf(versionA.pre[0]) - PRE_ORDER.indexOf(versionB.pre[0]) || versionA.pre[1] - versionB.pre[1];
}

/** Only tags that look like app versions (v1.2.3, v1.2.3-rc.1), sorted ascending. */
export function findVersionTags(tags: string[]): string[] {
  return tags
    .map((tag) => tag.trim())
    .filter((tag) => tag.startsWith("v") && VERSION_RE.test(tag.slice(1)))
    .sort((a, b) => compareVersions(a, b));
}

/** Collect against which tag? Release: last release (combines all pre-releases). Pre-release: last tag. */
export function findPreviousTag(tags: string[], version: string): string | null {
  const final = !isPrerelease(version);
  const older = findVersionTags(tags).filter(
    (tag) => compareVersions(tag, version) < 0 && (!final || !isPrerelease(tag)),
  );
  return older.at(-1) ?? null;
}

/** Throws if the version is invalid, its tag already exists or it is smaller than the newest. */
export function checkNewVersion(tags: string[], version: string): void {
  parseVersion(version);
  const known = findVersionTags(tags);
  if (known.includes(`v${version}`)) throw new Error(`Tag v${version} already exists`);
  const newest = known.at(-1);
  if (newest && compareVersions(version, newest) < 0) {
    throw new Error(`${version} is smaller than the newest version ${newest.slice(1)}`);
  }
}

/**
 * Bring GitHub's automatic release notes (generate-notes) into changelog format:
 * English heading removed, categories one level deeper, PR links short.
 */
export function tidyGeneratedNotes(raw: string): string {
  const lines = raw.replace(/\r\n/g, "\n").split("\n");
  const out: string[] = [];
  for (let line of lines) {
    if (/^##\s+What's Changed\s*$/.test(line)) continue;
    if (line.startsWith("**Full Changelog**")) {
      line = line.replace("**Full Changelog**", "**Alle Änderungen**");
    }
    line = line.replace(/^##\s+New Contributors\s*$/, "### Neu dabei");
    line = line.replace(/^\*\s+/, "- ");
    line = line.replace(
      / by (@[\w-]+(?:\[bot\])?) in (https:\/\/github\.com\/[^\s]+\/pull\/(\d+))$/,
      " ([#$3]($2), $1)",
    );
    line = line.replace(/ made their first contribution in /, " hat zum ersten Mal beigetragen: ");
    out.push(line);
  }
  const text = out
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  const hasEntries = /^- /m.test(text);
  return hasEntries ? text : `Keine über Pull Requests erfassten Änderungen.\n\n${text}`.trim();
}

/** Insert a new section at the top; for a release replace the sections of its pre-releases. */
export function updateChangelog(current: string | null, version: string, date: string, notes: string): string {
  const text = (current ?? CHANGELOG_HEAD).replace(/\r\n/g, "\n");
  const firstSection = text.search(/^## /m);
  const head = (firstSection === -1 ? text : text.slice(0, firstSection)).trimEnd();
  const rest = firstSection === -1 ? "" : text.slice(firstSection);
  const sections = rest.split(/^(?=## )/m).filter((section) => section.trim() !== "");

  const base = version.replace(/-.*/, "");
  const keep = sections.filter((section) => {
    const sectionVersion = /^## \[?v?([^\]\s]+)/.exec(section)?.[1];
    if (!sectionVersion) return true;
    if (sectionVersion === version) return false;
    return isPrerelease(version) || !(sectionVersion.startsWith(`${base}-`) && VERSION_RE.test(sectionVersion));
  });
  const label = isPrerelease(version) ? " (Vorabversion)" : "";
  const section = `## ${version} – ${date}${label}\n\n${notes.trim()}\n`;
  return [head, section, ...keep.map((keptSection) => keptSection.trimEnd() + "\n")]
    .join("\n\n")
    .replace(/\n{3,}/g, "\n\n");
}

/** Get a version's section from CHANGELOG.md. */
export function getChangelogSection(changelog: string, version: string): string {
  const sections = changelog.replace(/\r\n/g, "\n").split(/^(?=## )/m);
  const hit = sections.find((section) => new RegExp(`^## \\[?v?${escapeRegExp(version)}[\\]\\s]`).test(section));
  if (!hit) throw new Error(`No section for ${version} in CHANGELOG.md`);
  return hit.replace(/^## .*\n/, "").trim();
}

/**
 * Text of the GitHub release: note (pre-release or research tool), the notes from the changelog and the
 * table of packages. The file names must match `artifactName` in `scripts/package-desktop.mjs`.
 */
export function releaseBody(version: string, notes: string, repo: string): string {
  const pre = isPrerelease(version);
  const intro = pre
    ? `> [!WARNING]\n> **Vorabversion zum Testen.** Bitte nicht für laufende Auswertungen verwenden und Projektdateien vorher sichern.`
    : `> [!NOTE]\n> Feldspur ist ein Forschungswerkzeug, (noch) kein Produkt: keine stabilen Formate, kein Support. Siehe README.`;
  return `${intro}

${notes}

### Herunterladen

| System | Datei |
| --- | --- |
| Windows | \`Feldspur-${version}-win-x64.exe\` (Installer) |
| macOS (Apple-Chip) | \`Feldspur-${version}-mac-arm64.dmg\` |
| Linux | \`Feldspur-${version}-linux-x86_64.AppImage\` oder \`.tar.gz\` |

Für Macs mit Intel-Prozessor gibt es kein Paket. Die Pakete sind noch nicht signiert: macOS fragt beim ersten Start nach („Rechtsklick → Öffnen“), Windows zeigt
eine SmartScreen-Warnung. Prüfsummen stehen in \`SHA256SUMS.txt\`. Liegt ein \`Feldspur-Handbuch-*.pdf\` bei, ist
es das Handbuch zu genau dieser Version; die Fassung \`…-Druck.pdf\` hat 3 mm Beschnitt für die Druckerei.

Lizenz: [EUPL-1.2](https://github.com/${repo}/blob/v${version}/LICENSE). Zitieren: siehe
[CITATION.cff](https://github.com/${repo}/blob/v${version}/CITATION.cff) bzw. den Zenodo-Datensatz dieser Version.
`;
}

/** Date as in the README head and in the handbook (“D. MMMM YYYY”, German), e.g. 16. November 2026. */
export function formatGermanDate(plainDateString: string): string {
  return Temporal.PlainDate.from(plainDateString).toLocaleString("de-DE", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

/**
 * Set versions in the files that carry one. packages/* stay unchanged.
 * Besides the metadata (package.json, CITATION.cff, .zenodo.json) also the citation examples in the handbook
 * (handbuch/bausteine/_zitieren.qmd) and the “Stand” (date) of the README (README.qmd). README.md is updated right away, just as
 * `vp run readme` would generate it; the CI check (README matches the building blocks) thus stays green.
 */
export function bumpFiles(root: string, version: string, date: string): string[] {
  const touched: string[] = [];
  const edit = (rel: string, getEdited: (text: string) => string) => {
    const path = join(root, rel);
    const before = readFileSync(path, "utf8");
    const after = getEdited(before);
    if (after !== before) {
      writeFileSync(path, after);
      touched.push(rel);
    }
  };
  const setJsonVersion = (text: string) => text.replace(/("version"\s*:\s*)"[^"]*"/, `$1"${version}"`);
  edit("package.json", setJsonVersion);
  edit("apps/desktop/package.json", setJsonVersion);
  edit(".zenodo.json", setJsonVersion);
  // Citation examples: “(Version x)” for the program, “(Stand: …)” for the text, in building block and generated
  // README.
  const setCiteExamples = (text: string) =>
    text
      .replace(/\(Version [^)\s]+\)/g, `(Version ${version})`)
      .replace(/\(Stand: [^)]+\)/g, `(Stand: ${formatGermanDate(date)})`);
  edit("handbuch/bausteine/_zitieren.qmd", setCiteExamples);
  edit("README.qmd", (text) => text.replace(/^date: .*$/m, `date: ${date}`));
  edit("README.md", (text) => setCiteExamples(text).replace(/^Stand: .*$/m, `Stand: ${formatGermanDate(date)}`));
  edit("CITATION.cff", (text) => {
    const withVersion = text.replace(/^version:.*$/m, `version: ${version}`);
    return /^date-released:/m.test(withVersion)
      ? withVersion.replace(/^date-released:.*$/m, `date-released: "${date}"`)
      : withVersion.replace(/^(version:.*)$/m, `$1\ndate-released: "${date}"`);
  });
  return touched;
}

/** Use text literally in a regular expression. */
function escapeRegExp(text: string) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function main(argv: string[]): void {
  const root = join(dirname(fileURLToPath(import.meta.url)), "..");
  const [cmd, version, file] = argv;
  if (!cmd || !version) throw new Error("Usage: release.ts check|previous-tag|prepare|body <version> [file]");
  const bareVersion = version.replace(/^v/, "");
  switch (cmd) {
    case "check":
      checkNewVersion(getGitTags(root), bareVersion);
      console.log(`${bareVersion} is new (${isPrerelease(bareVersion) ? "pre-release" : "release"})`);
      break;
    case "previous-tag":
      console.log(findPreviousTag(getGitTags(root), bareVersion) ?? "");
      break;
    case "prepare": {
      if (!file) throw new Error("prepare needs the file with the notes");
      const releasePlainDateString = Temporal.Now.plainDateISO("UTC").toString();
      const notes = tidyGeneratedNotes(readFileSync(file, "utf8"));
      const changelogPath = join(root, "CHANGELOG.md");
      let current: string | null = null;
      try {
        current = readFileSync(changelogPath, "utf8");
      } catch {
        current = null;
      }
      writeFileSync(changelogPath, updateChangelog(current, bareVersion, releasePlainDateString, notes));
      console.log(["CHANGELOG.md", ...bumpFiles(root, bareVersion, releasePlainDateString)].join("\n"));
      break;
    }
    case "body": {
      if (!file) throw new Error("body needs the output file");
      const repo = process.env.GITHUB_REPOSITORY ?? "pklaschka/feldspur";
      const notes = getChangelogSection(readFileSync(join(root, "CHANGELOG.md"), "utf8"), bareVersion);
      writeFileSync(file, releaseBody(bareVersion, notes, repo));
      break;
    }
    default:
      throw new Error(`Unbekannter Befehl ${cmd}`);
  }
}

/** All tags of the repo that start with “v” (needs the full history, not just a shallow checkout). */
function getGitTags(root: string): string[] {
  return execFileSync("git", ["tag", "--list", "v*"], { cwd: root, encoding: "utf8" }).split("\n").filter(Boolean);
}
