/**
 * Project folder (issue #209, stage 7 of the overall concept #202): “Alle Einsätze ausgeben…” (export all sessions) in
 * the overview writes the
 * chosen sessions into a shared folder, one subfolder per session, as the export of a session writes it.
 * At the top of that folder is a LIESMICH (readme) with the tables across all sessions, the field calendar and the list
 * of folders with their montage IDs. That way the table in the paper and the folder in the archive count the same
 * thing.
 *
 * Only the text of the LIESMICH is produced here, without file access. The main process writes and checks the sessions
 * (`apps/desktop/src/main/export/scopes/project-export.ts`); the metadata of the project folder is built by
 * `createProjectRoCrateJson` (`ro-crate-project.ts`) from the same data object (`ProjectFolder`).
 *
 * The LIESMICH describes exactly the folders it names, as of their export. Citing still happens from the folder
 * of a session with its montage ID; the project folder carries none of its own.
 */
import { formatDate } from "@feldspur/core/time";
import type { DatasetInfo } from "@feldspur/core/model";
import { MONTAGE_MODES, type MontageMode } from "@feldspur/core/montage";
import { MONTAGE_MODE_EXPLANATIONS } from "../../montage/index.ts";
import { F4_IMPORT_TEXT, formatTableHtml, README_CSS } from "../documents/index.ts";
import {
  type CalendarMark,
  cleanDataset,
  createFieldCalendarSvg,
  getEnteredDatasetFields,
  README_NAME,
  RO_CRATE_NAME,
} from "../../dataset/index.shared.ts";
import { formatPresentPersonNames } from "../../present-persons.shared.ts";
import type { MontageFormat } from "../../montage/index.shared.ts";
import {
  getMaterialTable,
  getOutputTable,
  METHODS_HANDBOOK_URL,
  type MethodsNumbers,
} from "../documents/index.shared.ts";
import { escapeHtml } from "../../xml.shared.ts";
import { OUTPUT_LOCALE } from "../../output-locale.shared.ts";

/** A session in the project folder, as of its export. */
export interface ProjectFolderSession {
  /** Name of the subfolder. */
  folder: string;
  /** Key figures of the session (the same as in the overview and the session's LIESMICH). */
  methodsNumbers: MethodsNumbers;
  place: string;
  /** Marks for the field calendar. */
  marks: CalendarMark[];
  /** Time of this session's export (ISO 8601). */
  exportedAt: string;
  /** Files in the subfolder, relative to it. */
  files: string[];
  /**
   * Size and time of these files as the export left them (`getFileStampText`), by name; the metadata names the size.
   */
  fileStamps: Readonly<Record<string, string>>;
  /** Format the montage video was exported in. */
  montageFormat: MontageFormat;
}

/** The shared description of a project folder: the one data object for LIESMICH and metadata. */
export interface ProjectFolder {
  /** Name of the project; the title as long as no dataset title is entered. */
  name: string;
  /** Dataset details for the whole project (without the deviations of individual sessions). */
  dataset: DatasetInfo;
  /** Researchers at the devices: authors as long as none are entered. */
  researchers: string[];
  /** The sessions in the folder, by date. */
  sessions: ProjectFolderSession[];
  /** Is the metadata (`ro-crate-metadata.json`) next to it? */
  roCrate: boolean;
  /** Line about the software with version and DOI; the app provides it. */
  software?: string;
  /** Further subfolders from earlier exports that this description does not cover. */
  others: string[];
  /**
   * Name of the copy of the project file in the project folder, if it was exported with the originals. It is stored
   * once for all sessions at the top of the folder, not in every session folder.
   */
  projectFile?: string;
}

/** Marker in the head of a project folder's LIESMICH: by it Feldspur recognizes its folder again. */
export const PROJECT_README_MARK = '<meta name="feldspur-projektordner"';

const esc = escapeHtml;

/** The project folder's LIESMICH as a complete HTML file, without script and without links to the outside. */
export function formatProjectReadmeHtml(folder: ProjectFolder): string {
  const sessions = [...folder.sessions].sort(
    (a, b) =>
      a.methodsNumbers.date.localeCompare(b.methodsNumbers.date) ||
      a.methodsNumbers.title.localeCompare(b.methodsNumbers.title),
  );
  const numbers = sessions.map((session) => session.methodsNumbers);
  const tables = [getMaterialTable(numbers), getOutputTable(numbers)];
  const title = cleanDataset(folder.dataset).title ?? folder.name;
  const count = sessions.length === 1 ? "einem Einsatz" : `${sessions.length} Einsätzen`;
  const calendar = createFieldCalendarSvg(
    sessions.map((session) => ({
      date: session.methodsNumbers.date,
      isDateUnknown: session.methodsNumbers.isDateUnknown,
      title: session.methodsNumbers.title,
      place: session.place,
      marks: session.marks,
    })),
  );
  const others = folder.others.length
    ? `<p class="note">Außerdem ${folder.others.length === 1 ? "liegt hier ein Ordner" : "liegen hier Ordner"} aus einer früheren Ausgabe, ${folder.others.length === 1 ? "den" : "die"} diese Beschreibung nicht umfasst: ${folder.others.map((other) => `<code>${esc(other)}/</code>`).join(", ")}.</p>`
    : "";
  return `<!doctype html>
<html lang="de">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<meta name="generator" content="Feldspur">
${PROJECT_README_MARK} content="${sessions.length}">
<title>LIESMICH · ${esc(title)}</title>
<style>${README_CSS}
/* Der Feldkalender füllt die Breite; auf schmalen Bildschirmen bleibt er lesbar groß und rollt zur Seite. */
.calendar svg { display: block; width: 100%; min-width: 40rem; height: auto; border: 1px solid var(--line); border-radius: 6px; }
@media print { .calendar svg { min-width: 0; } }
</style>
</head>
<body>
<main>
<h1>${esc(title)}</h1>
<p class="sub">Ausgabe eines Projekts mit ${count}${sessions.length ? `, ${esc(formatProjectDates(sessions))}` : ""}</p>

${formatDatasetHtml(folder)}
<h2>Was in diesem Ordner liegt</h2>
<p>Je Einsatz ein Ordner. Jeder ist für sich vollständig: Er enthält das Einsatztranskript, das Begleitprotokoll und, je nach Auswahl, Montagevideo, Viewer und eine eigene LIESMICH.</p>
<p>${F4_IMPORT_TEXT}</p>
${formatFolderTableHtml(sessions)}
${formatProjectFileHtml(folder)}${others}
<h2>Feldkalender</h2>
<p>Alle Einsätze untereinander auf einer gemeinsamen Uhrzeit-Achse. Die Marken zeigen, wann Ton, Video, Fotos und Tagebuch entstanden sind.</p>
<div class="scroll calendar">
${calendar}</div>

<h2>Wie die Teile zusammengehören</h2>
<p>Jeder Einsatz hat eine eigene Zeitachse und eine eigene Montage-ID. Sie hält die Fassung dieses einen Einsatzes fest, also Zeitmarken und Wortlaut. Dieser Ordner fasst die Einsätze nur zusammen und trägt keine eigene ID.${formatMontageModesText(numbers)}</p>
<p>Zitiert wird deshalb aus dem Ordner eines Einsatzes: Einsatz, Datum, Uhrzeit, Zeitmarke und seine Montage-ID. Ob ein Einsatzordner noch unverändert ist, zeigt dort die Prüfsummenliste, falls sie mit ausgegeben wurde.</p>

<h2>Für den Methodenteil</h2>
<p>Was in die Einsätze dieses Ordners hineingeflossen ist und was daraus ausgegeben wurde. Die Angaben sind gezählt und gemessen; den Nachweis je Datei führt das Begleitprotokoll im Ordner des Einsatzes.</p>
${formatTableHtml(tables[0]!, "eingang")}
${formatTableHtml(tables[1]!, "ausgabe")}
${folder.software ? `<p>${esc(folder.software)}</p>` : ""}
<p class="note">Einen Mustertext, der Montagevideo und Einsatztranskript in Worten erklärt, enthält das Handbuch im Abschnitt „Im Methodenteil beschreiben“: <a href="${METHODS_HANDBOOK_URL}">${METHODS_HANDBOOK_URL}</a></p>
</main>
</body>
</html>
`;
}

/** “14.09.2026” or “14.09.2026 bis 17.09.2026”; empty without a session. */
export function formatProjectDates(sessions: readonly ProjectFolderSession[]): string {
  const dates = sessions.map((session) => session.methodsNumbers.date).sort();
  const first = dates[0];
  const last = dates.at(-1);
  if (!first || !last) return "";
  return first === last
    ? formatDate(first, OUTPUT_LOCALE)
    : `${formatDate(first, OUTPUT_LOCALE)} bis ${formatDate(last, OUTPUT_LOCALE)}`;
}

/**
 * The list of session folders as a table: session, folder, who was present (only if someone is entered in any
 * session), montage ID, time of export.
 */
function formatFolderTableHtml(sessions: readonly ProjectFolderSession[]): string {
  const hasPresentPersons = sessions.some((session) => session.methodsNumbers.presentPersons.length > 0);
  const rows = sessions.map((session) => {
    const methodsNumbers = session.methodsNumbers;
    const name = session.files.includes(README_NAME)
      ? `<a href="${esc(toFolderFileHref(session.folder, README_NAME))}">${esc(session.folder)}/</a>`
      : `${esc(session.folder)}/`;
    return (
      `<tr><td>${esc(formatDate(methodsNumbers.date, OUTPUT_LOCALE))} ${esc(methodsNumbers.title)}${session.place ? `<br><span class="sub">${esc(session.place)}</span>` : ""}</td>` +
      `<td>${name}</td>` +
      (hasPresentPersons ? `<td>${esc(formatPresentPersonNames(methodsNumbers.presentPersons)) || "–"}</td>` : "") +
      `<td class="nw"><span class="id">${esc(methodsNumbers.expectedExportOutput.montageId)}</span></td>` +
      `<td class="nw">${esc(formatExportTime(session.exportedAt))}</td></tr>`
    );
  });
  return (
    `<p class="cap" id="ordner">Einsätze in diesem Ordner</p>` +
    `<div class="scroll"><table aria-labelledby="ordner">` +
    `<thead><tr><th scope="col">Einsatz</th><th scope="col">Ordner</th>${hasPresentPersons ? '<th scope="col">Forschende im Feld</th>' : ""}<th scope="col">Montage-ID</th><th scope="col">Ausgegeben am</th></tr></thead>` +
    `<tbody>${rows.join("")}</tbody></table></div>`
  );
}

/** Day and time of an export for the list, in the computer's time zone: “20.09.2026, 10:15”. */
function formatExportTime(iso: string): string {
  let dateTime: Temporal.ZonedDateTime;
  try {
    dateTime = Temporal.Instant.from(iso).toZonedDateTimeISO(Temporal.Now.timeZoneId());
  } catch {
    return "";
  }
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${pad(dateTime.day)}.${pad(dateTime.month)}.${dateTime.year}, ${pad(dateTime.hour)}:${pad(dateTime.minute)}`;
}

/** Address of a file in the subfolder, for a link within the project folder. */
function toFolderFileHref(folder: string, file: string) {
  return `${encodeURIComponent(folder)}/${encodeURIComponent(file)}`;
}

/** What the kinds of montage in the tables mean (“Echtzeit”, “Episoden”), one sentence for each that occurs. */
function formatMontageModesText(numbers: readonly MethodsNumbers[]): string {
  const usedLabels = new Set(numbers.map(({ expectedExportOutput }) => expectedExportOutput.montageModeLabel));
  return (Object.keys(MONTAGE_MODES) as MontageMode[])
    .filter((montageMode) => usedLabels.has(MONTAGE_MODES[montageMode]))
    .map((montageMode) => ` „${MONTAGE_MODES[montageMode]}“ heißt: ${MONTAGE_MODE_EXPLANATIONS[montageMode]}.`)
    .join("");
}

/** Note on the one copy of the project file next to the session folders; empty without a copy. */
function formatProjectFileHtml(folder: ProjectFolder): string {
  if (!folder.projectFile) return "";
  return `<p>Neben den Ordnern liegt <code>${esc(folder.projectFile)}</code>, eine Kopie der Projektdatei mit dem Arbeitsstand in Feldspur zum Zeitpunkt der Ausgabe, für alle Einsätze zusammen. Die Originale liegen im Ordner des jeweiligen Einsatzes unter <code>Originale/</code>. Die Projektdatei enthält Pfade des Rechners, auf dem sie entstand.</p>\n`;
}

/**
 * Section “Angaben zum Datensatz” (dataset details) for the project: only what is entered; without details and without
 * metadata it is left out.
 */
function formatDatasetHtml(folder: ProjectFolder): string {
  const entered = getEnteredDatasetFields(folder.dataset);
  if (!entered.length && !folder.roCrate) return "";
  const formatMultilineHtml = (text: string) => esc(text).replace(/\r?\n/g, "<br>");
  const list = entered.length
    ? `<dl>\n${entered.map(([label, text]) => `<dt>${esc(label)}</dt><dd>${formatMultilineHtml(text)}</dd>`).join("\n")}\n</dl>`
    : `<p class="note">Zu diesem Datensatz sind keine Angaben eingetragen.</p>`;
  const json = folder.roCrate
    ? `\n<p class="note">Dieselben Angaben stehen maschinenlesbar in <code>${RO_CRATE_NAME}</code> (RO-Crate 1.2), dazu die Ordner der Einsätze mit ihren Dateien.</p>`
    : "";
  return `<h2>Angaben zum Datensatz</h2>\n${list}${json}\n`;
}
