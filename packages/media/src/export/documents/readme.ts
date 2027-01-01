/**
 * LIESMICH.html (readme) in the session's export folder (issue #130, with the table for the methods section from issue
 * #149): explains to people
 * what is in the folder, how the parts belong together and how to cite from it. Below are the figures for the
 * session as tables, because they carry the montage ID of this version and are kept with it that way.
 *
 * A file without script, without fonts and without links to the outside, readable in any browser and in print.
 * Session transcript and montage video are citable on their own; the LIESMICH only describes them.
 *
 * Context: export of a session. `export-writers.ts` writes the file with the
 * other files of the export; the tables come from `packages/media/src/export/documents/methods-table.shared.ts`.
 */
import { formatDate } from "@feldspur/core/time";
import { MONTAGE_MODE_EXPLANATIONS } from "../../montage/index.ts";
import {
  type ExportDescription,
  getExportDescription,
  getFileRole,
  MANIFEST_NAME,
  README_NAME,
  RO_CRATE_NAME,
} from "../../dataset/index.shared.ts";
import { formatPresentPersonNames } from "../../present-persons.shared.ts";
import type { MontageFormat } from "../../montage/index.shared.ts";
import { ORIGINALS_FOLDER } from "../export-files.shared.ts";
import { getMaterialTable, getOutputTable, METHODS_HANDBOOK_URL, type MethodsTable } from "./methods-table.shared.ts";
import { getMethodsNumbers } from "./methods-numbers.ts";
import type { SessionTranscript } from "../../session-transcript/index.shared.ts";
import { escapeHtml } from "../../xml.shared.ts";
import { OUTPUT_LOCALE } from "../../output-locale.shared.ts";

/** What the LIESMICH needs to know besides the session transcript. */
export interface ReadmeOptions {
  /**
   * Files of the export in the folder (without path), in the order they are written; if the LIESMICH is missing, it is
   * appended.
   */
  files: string[];
  /** Is the montage video exported too? */
  video: boolean;
  /** Resolution and frame rate of the montage video; they follow its file name. Without it nothing is said of them. */
  format?: MontageFormat;
  /** Line about the software with version and DOI; the app provides it, without it the paragraph is left out. */
  software?: string;
  /**
   * The shared description of the export (`getExportDescription`), from which the metadata is also created. Without it
   * the LIESMICH only describes session and files, without dataset details.
   */
  description?: ExportDescription;
  /** Short labels of the sources whose original was missing when copying (issue #208). */
  missingOriginals?: string[];
}

const esc = escapeHtml;

/** Styling of the LIESMICH; the project folder's LIESMICH (`project-folder.ts`) uses the same. */
export const README_CSS = `
:root { --background: #fcfbf7; --ink: #26241f; --muted: #5b5d53; --line: #d7dccf; --accent: #a4441f; --soft: #f4f5ef; }
@media (prefers-color-scheme: dark) {
  :root { --background: #23201c; --ink: #efe8dc; --muted: #a59a89; --line: #4a433a; --accent: #e48f63; --soft: #292520; }
}
* { box-sizing: border-box; }
body { margin: 0; background: var(--background); color: var(--ink); font: 16px/1.55 system-ui, sans-serif; }
main { max-width: 52rem; margin: 0 auto; padding: 2.5rem 1.25rem 4rem; }
h1 { font: 600 1.7rem/1.2 Georgia, serif; margin: 0 0 .25rem; }
h2 { font: 600 1.2rem/1.3 Georgia, serif; margin: 2.2rem 0 .5rem; }
p { margin: .5rem 0; max-width: 70ch; }
.sub, .note { color: var(--muted); }
code, .id { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: .92em; }
.id { background: var(--soft); border: 1px solid var(--line); border-radius: 4px; padding: .05em .35em; white-space: nowrap; }
dl { margin: .5rem 0; }
dt { font-weight: 600; overflow-wrap: anywhere; margin-top: .6rem; }
dd { margin: 0; color: var(--muted); }
.scroll { overflow-x: auto; margin-bottom: .75rem; }
table { border-collapse: collapse; width: 100%; min-width: 34rem; font-size: .93rem; font-variant-numeric: tabular-nums; }
.cap { font-weight: 600; font-size: .93rem; margin: 1.25rem 0 .3rem; }
.nw { white-space: nowrap; }
th, td { text-align: left; vertical-align: top; padding: .3rem .9rem .3rem 0; border-bottom: 1px solid var(--line); }
th { font-weight: 500; color: var(--muted); font-size: .85rem; border-bottom-color: var(--muted); white-space: nowrap; }
a { color: var(--accent); }
th:last-child, td:last-child { padding-right: 0; }
@media print {
  body { background: #fff; color: #000; font-size: 11pt; }
  main { padding: 0; max-width: none; }
  h2 { break-after: avoid; }
  dt, tr { break-inside: avoid; }
  table { min-width: 0; }
  a { color: inherit; }
}
`;

/**
 * How the session transcript gets into f4 and MAXQDA, for both LIESMICH files. “Transkripte mit Zeitmarken” is named
 * because it is listed next to the right entry and takes the times of day for time marks (tried out on 24.12.2026).
 */
export const F4_IMPORT_TEXT =
  "Das Einsatztranskript (.docx) ist ein f4-Transkript. f4 öffnet es direkt, zeigt aber keine Bilder. In MAXQDA wird es im Tab „Import“ unter „Transkripte“ als „f4/f5-Transkript“ importiert, nicht über „Transkripte mit Zeitmarken“: Dort hält MAXQDA auch die Uhrzeiten im Text für Zeitmarken.";

/** The LIESMICH as a complete HTML file. */
export function formatReadmeHtml(sessionTranscript: SessionTranscript, options: ReadmeOptions): string {
  const header = sessionTranscript.header;
  const title = `${header.title} · ${formatDate(header.date, OUTPUT_LOCALE)}`;
  const files = options.files.includes(README_NAME) ? options.files : [...options.files, README_NAME];
  // Purpose of each file and the dataset details from the shared description (issue #206).
  const description = options.description ?? getExportDescription(sessionTranscript, { files, format: options.format });
  const numbers = {
    ...getMethodsNumbers(sessionTranscript, options.video),
    presentPersons: description.presentPersons,
  };
  const tables = [getMaterialTable([numbers]), getOutputTable([numbers])];
  const roles = new Map(description.files.map((file) => [file.name, file.role]));
  const getFileRoleText = (fileName: string) => roles.get(fileName) || getFileRole(fileName, options.format);
  return `<!doctype html>
<html lang="de">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<meta name="generator" content="Feldspur">
<meta name="feldspur-montage-id" content="${esc(header.montageId)}">
<title>LIESMICH · ${esc(title)}</title>
<style>${README_CSS}</style>
</head>
<body>
<main>
<h1>${esc(title)}</h1>
<p class="sub">Ausgabe eines Feldeinsatzes${header.place ? ` (${esc(header.place)})` : ""}, Montage-ID <span class="id">${esc(header.montageId)}</span>, ${esc(header.montageModeLabel)}</p>

${formatDatasetHtml(description, files.includes(RO_CRATE_NAME))}
<h2>Was in diesem Ordner liegt</h2>
<dl>
${formatFileList(files, getFileRoleText, options.missingOriginals ?? [])}
</dl>

<h2>Wie die Teile zusammengehören</h2>
<p>Die Aufzeichnungen dieses Einsatzes wurden anhand ihrer Uhrzeiten auf eine gemeinsame Zeitachse gelegt. Das Einsatztranskript führt Mitschrift, Tagebucheinträge und Fotos in zeitlicher Folge; am Ende jeder Zeile steht ihre Uhrzeit in Klammern, etwa „(10:41:09 Uhr)“, bei Zeilen mit Bildern unter dem letzten Bild. Dahinter folgt eine Zeitmarke der Form <code>#hh:mm:ss-z#</code>. Sie nennt den Anfang der nächsten Zeile; die erste steht hinter „Beginn der Montage“.${
    options.video
      ? " Die Zeitmarke zeigt auf die Stelle im Montagevideo, das die Aufnahmen aller Geräte zeigt, gleichzeitige nebeneinander."
      : " Diese Ausgabe enthält kein Montagevideo; die Zeitmarken gelten für das Video, das zu dieser Montage gehört."
  } „${esc(header.montageModeLabel)}“ heißt: ${MONTAGE_MODE_EXPLANATIONS[sessionTranscript.plan.montageMode]}.</p>
<p>Die Montage-ID hält die Fassung fest. Die ersten beiden Blöcke stehen für die Montage, also dafür, welche Quelle wo auf der Zeitachse liegt${options.video ? "; so sind sie auch im Video eingeblendet" : ""}. Der dritte Block steht für den Wortlaut des Einsatztranskripts. Tragen zwei Ausgaben dieselbe ID, stimmen Zeitmarken und Wortlaut überein.</p>

<h2>Das Einsatztranskript in f4 und MAXQDA</h2>
<p>${F4_IMPORT_TEXT}${options.video ? " Dann fragt MAXQDA nach der Mediendatei: Das ist das Montagevideo." : ""}</p>

<h2>Aus dieser Ausgabe zitieren</h2>
<p>Zitiert wird die Stelle in dieser Ausgabe: Einsatz, Datum, Uhrzeit, Zeitmarke und die ganze Montage-ID <span class="id">${esc(header.montageId)}</span>. Dazu gehört der Ort, an dem genau diese Fassung aufbewahrt wird, etwa ein Archiv mit dauerhafter Adresse. Der Ordner bleibt dafür als Ganzes und unverändert zusammen.${
    files.includes(MANIFEST_NAME)
      ? ` Ob er noch unverändert ist, zeigt die Prüfsummenliste: <code>sha256sum -c ${MANIFEST_NAME}</code> im Ordner meldet jede geänderte Datei.`
      : ""
  }</p>

<h2>Für den Methodenteil</h2>
<p>Was in diesen Einsatz hineingeflossen ist und was daraus ausgegeben wurde. Die Angaben sind gezählt und gemessen; den Nachweis je Datei führt das Begleitprotokoll.</p>
${formatTableHtml(tables[0]!, "eingang")}
${formatTableHtml(tables[1]!, "ausgabe")}
${options.software ? `<p>${esc(options.software)}</p>` : ""}
<p class="note">Einen Mustertext, der Montagevideo und Einsatztranskript in Worten erklärt, enthält das Handbuch im Abschnitt „Im Methodenteil beschreiben“: <a href="${METHODS_HANDBOOK_URL}">${METHODS_HANDBOOK_URL}</a></p>
</main>
</body>
</html>
`;
}

/**
 * Table with heading and the lines that belong below it. The heading is above the scroll area so it stays in place on
 * narrow screens; short cells (numbers, extensions, montage ID) never wrap.
 */
export function formatTableHtml(table: MethodsTable, id: string): string {
  const formatCell = (text: string) => `<td${text.length <= 24 ? ' class="nw"' : ""}>${esc(text)}</td>`;
  return (
    `<p class="cap" id="${id}">${esc(table.caption)}</p>` +
    `<div class="scroll"><table aria-labelledby="${id}">` +
    `<thead><tr>${table.head.map((heading) => `<th scope="col">${esc(heading)}</th>`).join("")}</tr></thead>` +
    `<tbody>${table.rows.map((row) => `<tr>${row.map(formatCell).join("")}</tr>`).join("")}</tbody></table></div>` +
    table.footnotes.map((footnote) => `<p class="note">${esc(footnote)}</p>`).join("")
  );
}

/**
 * Section “Angaben zum Datensatz” (dataset details): only what is entered (not prefilled values), multi-line fields
 * with their line breaks, and who was present in the field (= „Forschende im Feld“). Without details the section is left out,
 * unless the metadata is included: then it says where it is.
 */
function formatDatasetHtml(description: ExportDescription, crate: boolean): string {
  const presentPersonNames = formatPresentPersonNames(description.presentPersons);
  const details = [
    ...description.entered,
    ...(presentPersonNames ? [["Forschende im Feld", presentPersonNames] as const] : []),
  ];
  if (!details.length && !crate) return "";
  const formatMultilineHtml = (text: string) => esc(text).replace(/\r?\n/g, "<br>");
  const list = details.length
    ? `<dl>\n${details.map(([label, text]) => `<dt>${esc(label)}</dt><dd>${formatMultilineHtml(text)}</dd>`).join("\n")}\n</dl>`
    : `<p class="note">Zu diesem Datensatz sind keine Angaben eingetragen.</p>`;
  const json = crate
    ? `\n<p class="note">Dieselben Angaben stehen maschinenlesbar in <code>${RO_CRATE_NAME}</code> (RO-Crate 1.2), dazu Geräte, Personen, Zeiten und die Prüfsummen der Originale.</p>`
    : "";
  return `<h2>Angaben zum Datensatz</h2>\n${list}${json}\n`;
}

/**
 * The files of the folder as a list. Copies of the originals (issue #208) appear as one entry `Originale/` with their
 * number, not each one individually: the checksum list and metadata list the individual files.
 */
function formatFileList(files: string[], role: (fileName: string) => string, missing: string[]): string {
  const copies = files.filter((file) => file.startsWith(`${ORIGINALS_FOLDER}/`));
  const rows = files
    .filter((file) => !file.startsWith(`${ORIGINALS_FOLDER}/`))
    .map((file) => `<dt>${esc(file)}</dt><dd>${esc(role(file))}</dd>`);
  if (copies.length) {
    const originalsText = copies.length === 1 ? "eine Originaldatei" : `${copies.length} Originaldateien`;
    const gone = missing.length ? ` Nicht dabei, weil das Original beim Ausgeben fehlte: ${missing.join(", ")}.` : "";
    // Directly after the contents, before LIESMICH and checksum list.
    const at = rows.findIndex(
      (row) => row.startsWith(`<dt>${README_NAME}<`) || row.startsWith(`<dt>${MANIFEST_NAME}<`),
    );
    rows.splice(
      at < 0 ? rows.length : at,
      0,
      `<dt>${ORIGINALS_FOLDER}/</dt><dd>${esc(`Kopien der Originale: ${originalsText}, je Gerät ein Ordner. Jeder Name beginnt mit dem Kurzzeichen aus dem Begleitprotokoll; jede Kopie wurde beim Ausgeben gegen die Prüfsumme vom Einsammeln geprüft.${gone}`)}</dd>`,
    );
  }
  return rows.join("\n");
}
