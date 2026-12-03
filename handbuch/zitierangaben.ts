// Runs after every `quarto render` (post-render in _quarto.yml, with Quarto's built-in Deno).
// Website and PDF change constantly, so the website's citation details should carry the “Stand” (date). Quarto
// has no field for that; this script adds it in the finished index.html. It changes only the output in _site,
// no source files (otherwise `quarto preview` would keep re-rendering).
// - citation_issue: Zotero takes the date as “issue”.
// - BibTeX in the section “Zitat”: number = {Stand: …}.
// - “Bitte zitieren Sie …”: in APA style as in Zotero. The bibliography keeps its style.
// The date is the same as at the top of the page: the day of the build.
const ausgabe = Deno.env.get("QUARTO_PROJECT_OUTPUT_DIR") ?? "_site";
const datei = `${ausgabe}/index.html`;
let html: string;
try {
  html = Deno.readTextFileSync(datei);
} catch {
  Deno.exit(0); // only the PDF built
}

const stand = new Intl.DateTimeFormat("de-DE", { dateStyle: "long", timeZone: "Europe/Berlin" }).format(new Date());
const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
const meta = (name: string) => {
  const m = new RegExp(`<meta name="${name}" content="([^"]*)"`).exec(html);
  if (!m) throw new Error(`zitierangaben.ts: ${name} fehlt in ${datei}`);
  return m[1]!; // already escaped
};

function ersetzen(muster: RegExp, ersatz: string, was: string) {
  if (!muster.test(html)) throw new Error(`zitierangaben.ts: ${was} not found`);
  html = html.replace(muster, ersatz);
}

// If the script runs over the same file again (e.g. with `quarto preview`), first remove its own additions.
html = html
  .replace(/<meta name="citation_issue" content="[^"]*">\n/g, "")
  .replace(/^  number = \{Stand: [^}]*\},\n/gm, "");

// Zotero
ersetzen(
  /(<meta name="citation_language")/,
  `<meta name="citation_issue" content="Stand: ${esc(stand)}">\n$1`,
  "citation_language",
);

// BibTeX: after the title (which can span several lines)
ersetzen(
  /(<code class="sourceCode bibtex">[\s\S]*?\btitle = \{[^}]*\},\n)/,
  `$1  number = {Stand: ${esc(stand)}},\n`,
  "BibTeX-Titel",
);

// Citation suggestion in APA style: surname, initials (year). Title (Stand: …). URL
// citation_author is “first name(s) surname”.
const namen = meta("citation_author").split(" ");
const familie = namen.pop()!;
const initialen = namen.map((n) => `${n[0]}.`).join(" ");
const url = meta("citation_fulltext_html_url");
ersetzen(
  /(<div id="ref-[^"]*" class="csl-entry quarto-appendix-citeas"[^>]*>)[\s\S]*?(<\/div>)/,
  `$1\n${familie}, ${initialen} (${meta("citation_year")}). <em>${meta("citation_title")}</em> (Stand: ${esc(stand)}). ` +
    `<a href="${url}">${url}</a>\n$2`,
  "Zitiervorschlag",
);

// Bibliography: the citation style sets “same authors as above” as three em dashes (———), which fray
// with gaps in between in the browser. As in the PDF (kopf.typ) they become one continuous line (stil.scss).
// Citeproc runs after the Lua filters, hence only here.
html = html.replace(
  /(class="csl-entry"[^>]*>\n?)———/g,
  '$1<span class="wie-oben" role="img" aria-label="dieselben Autor*innen wie im Eintrag davor"></span>',
);

Deno.writeTextFileSync(datei, html);
