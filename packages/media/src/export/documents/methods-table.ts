/**
 * “Tabelle für den Methodenteil” (table for the methods section, issue #149): from the sessions' numbers two tables for
 * copying, one for the input (recordings per kind and device) and one for the output (session transcript and montage
 * video per session). Without Node and without Electron (only type imports), so export (LIESMICH), UI and tests use the
 * same texts. Only counted and measured values, no judgement.
 *
 * Context: the numbers come from `packages/media/src/export/documents/methods-summary.ts`. The overview shows and copies the tables
 * (`apps/desktop/src/renderer/project/overview/Metrics.tsx`, via `apps/desktop/src/shared/methods-table.ts`), and the export's
 * LIESMICH (`packages/media/src/export/documents/readme.ts`) inserts them for a single session.
 */
import { formatDate } from "@feldspur/core/time";
import type { SourceKind } from "@feldspur/core";
import { MONTAGE_MODES } from "@feldspur/core/montage";
import type { MethodsBasis, MethodsMaterialRow, MethodsSessionSummary } from "./methods-summary.ts";
// door: the UI loads this file, and the door would bring Node along.
import { formatPresentPersonNames, formatPresentPersonShorts } from "../../dataset/present-persons.ts";
import { escapeHtml } from "../../xml.ts";
import { OUTPUT_LOCALE } from "../../output-locale.ts";

/** What the tables need from a session (without the export state). */
export type MethodsNumbers = Pick<
  MethodsSessionSummary,
  "title" | "date" | "isDateUnknown" | "material" | "expectedExportOutput" | "presentPersons"
>;

/** A finished table as text: heading, header row, rows, lines below it. Markdown, HTML and text are made from it. */
export interface MethodsTable {
  caption: string;
  head: string[];
  rows: string[][];
  /** Sentences below the table that belong to it, such as who was in the field; empty: none. */
  footnotes: string[];
}

/** Section of the manual with the template text that explains what montage video and session transcript are. */
export const METHODS_HANDBOOK_URL = "https://purl.archive.org/feldspur#sec-methodenteil";

/** The kinds of material as the first column names them; sound is “Ton”, as in the UI and in the design. */
const SOURCE_KIND_TEXT: Record<SourceKind, string> = {
  video: "Video",
  audio: "Ton",
  photo: "Fotos",
  diary: "Tagebuch",
  note: "Notizen",
  gps: "GPS",
  other: "Sonstiges",
};
const SOURCE_KIND_ORDER = Object.keys(SOURCE_KIND_TEXT) as SourceKind[];

/** Time evidence in the order in which it appears in the cell; words as in the manual (“Zeitbeleg”). */
const PLACEMENT_BASIS_TEXT: [MethodsBasis, string][] = [
  ["metadata", "Metadaten"],
  ["filename", "Dateiname"],
  ["spoken", "angesagte Uhrzeit"],
  ["anchor", "Anker"],
  ["manual", "von Hand"],
  ["checked", "nach Prüfung entschieden"],
  ["diary", "notierte Uhrzeit"],
  ["follows", "Folgeaufnahme"],
  ["mainImage", "weiteres Bild"],
  ["context", "Kontext, ohne Uhrzeit"],
  ["none", "ohne Uhrzeit"],
];

const esc = escapeHtml;

/** Duration always as h:mm:ss, so “4:10” cannot be read as hours or minutes. */
export function formatHms(durationMs: number): string {
  const seconds = Math.round(durationMs / 1000);
  return `${Math.floor(seconds / 3600)}:${pad(Math.floor(seconds / 60) % 60)}:${pad(seconds % 60)}`;
}

/**
 * Combine rows from several sessions: per kind and device, with `bySourceKind` only per kind. Devices are created per
 * session; whether two days had the same device cannot be said, so the device is then dropped.
 */
export function combineMaterial(
  sessions: MethodsNumbers[],
  options: { bySourceKind?: boolean } = {},
): MethodsMaterialRow[] {
  const rows = new Map<string, MethodsMaterialRow>();
  for (const session of sessions) {
    for (const row of session.material) {
      const key = options.bySourceKind ? row.sourceKind : `${row.sourceKind}\n${row.device}`;
      const sum = rows.get(key);
      if (!sum) {
        rows.set(key, {
          ...row,
          device: options.bySourceKind ? "" : row.device,
          basis: { ...row.basis },
          correctionsMs: [...row.correctionsMs],
        });
        continue;
      }
      sum.files += row.files;
      sum.durationMs += row.durationMs;
      if (row.diaryEntries !== undefined) sum.diaryEntries = (sum.diaryEntries ?? 0) + row.diaryEntries;
      for (const [basis, basisCount] of Object.entries(row.basis) as [MethodsBasis, number][])
        sum.basis[basis] = (sum.basis[basis] ?? 0) + basisCount;
      for (const correctionMs of row.correctionsMs)
        if (!sum.correctionsMs.includes(correctionMs)) sum.correctionsMs.push(correctionMs);
    }
  }
  return [...rows.values()].sort(
    (a, b) =>
      SOURCE_KIND_ORDER.indexOf(a.sourceKind) - SOURCE_KIND_ORDER.indexOf(b.sourceKind) ||
      a.device.localeCompare(b.device, "de"),
  );
}

/**
 * Cell “Zeitbeleg”: one piece of evidence without a number, several with the number of files; after that the device
 * clock correction.
 */
export function formatBasisText(row: MethodsMaterialRow): string {
  const used = PLACEMENT_BASIS_TEXT.filter(([basis]) => row.basis[basis]);
  let text =
    used.length === 1
      ? used[0]![1]
      : used.map(([basis, label]) => `${label} (${row.basis[basis]})`).join(", ") ||
        (row.sourceKind === "diary" ? "notierte Uhrzeit" : "–");
  const corrections = [...row.correctionsMs].sort((a, b) => a - b);
  if (corrections.length === 1) text += `; Uhr um ${formatCorrection(corrections[0]!)} korrigiert`;
  else if (corrections.length > 1)
    text += `; Uhr korrigiert (${formatCorrection(corrections[0]!)} bis ${formatCorrection(corrections.at(-1)!)})`;
  return text;
}

/** Input: what went in, per kind and device across all selected sessions. */
export function getMaterialTable(sessions: MethodsNumbers[]): MethodsTable {
  // Across several sessions one row per kind without a device column: devices are created per session, and whether it
  // was the same one on two days, Feldspur does not know. A number would count them twice.
  const several = sessions.length > 1;
  return {
    caption: `Eingang: Aufzeichnungen aus ${formatSessionsDateRange(sessions)}`,
    head: ["Eingang", ...(several ? [] : ["Gerät"]), "Anzahl", "Dauer (h:mm:ss)", "Zeitbeleg"],
    rows: combineMaterial(sessions, { bySourceKind: several }).map((row) => [
      SOURCE_KIND_TEXT[row.sourceKind],
      ...(several ? [] : [row.device || "–"]),
      countText(row),
      row.sourceKind === "audio" || row.sourceKind === "video" ? formatHms(row.durationMs) : "–",
      formatBasisText(row),
    ]),
    footnotes: getPresentPersonsFootnotes(sessions),
  };
}

/** Sessions from which something can be exported: at least one source with a time of day, and a date that is known. */
export function filterSessionsWithExport<T extends MethodsNumbers>(sessions: T[]): T[] {
  return sessions.filter(hasSomethingToExport);
}

/** Whether something can be exported from a session, by the same rule as `filterSessionsWithExport`. */
export function hasSomethingToExport(session: Pick<MethodsNumbers, "expectedExportOutput" | "isDateUnknown">): boolean {
  return session.expectedExportOutput.durationMs > 0 && !session.isDateUnknown;
}

/** Output: per session the session transcript and, if it is exported too, the montage video. */
export function getOutputTable(sessions: MethodsNumbers[]): MethodsTable {
  const rows: string[][] = [];
  for (const session of filterSessionsWithExport(sessions).sort(
    (a, b) => a.date.localeCompare(b.date) || a.title.localeCompare(b.title),
  )) {
    const output = session.expectedExportOutput;
    const lines = count(output.sessionTranscriptLineCount, "Zeile", "Zeilen");
    rows.push([
      `${formatDate(session.date, OUTPUT_LOCALE)} ${session.title}`,
      "Einsatztranskript",
      ".docx",
      output.context ? `${lines}, ${count(output.context, "Kontextstück", "Kontextstücke")}` : lines,
      output.montageId,
    ]);
    // If something lies far from the date, the real-time montage bridges the gap; a length with five-digit hours would
    // not be an honest statement (#226). Cut by episodes the gap is only a card.
    const far =
      output.farFromDate && output.montageModeLabel === MONTAGE_MODES.realtime
        ? `Länge unklar, ${count(output.farFromDate, "Quelle", "Quellen")} weit weg vom Datum`
        : "";
    if (output.video)
      rows.push(["", "Montagevideo", ".mp4", `${far || formatHms(output.durationMs)}, ${output.montageModeLabel}`, ""]);
  }
  return {
    caption: `Ausgabe: Einsatztranskript und Montagevideo${sessions.length === 1 ? "" : " je Einsatz"}`,
    head: ["Einsatz", "Ausgabe", "Datei", "Umfang", "Montage-ID"],
    rows,
    footnotes: [],
  };
}

/** Tables as Markdown, the line about the software below. */
export function formatMethodsMarkdown(tables: MethodsTable[], software: string): string {
  const blocks = tables.map((table) =>
    [
      `**${table.caption}**`,
      "",
      `| ${table.head.map(toMarkdownCell).join(" | ")} |`,
      `| ${table.head.map(() => "---").join(" | ")} |`,
      ...table.rows.map((row) => `| ${row.map(toMarkdownCell).join(" | ")} |`),
      ...table.footnotes.flatMap((footnote) => ["", footnote]),
    ].join("\n"),
  );
  return [...blocks, software].join("\n\n") + "\n";
}

/** Tables as HTML for the clipboard: Word, LibreOffice and Pages paste real tables from it. */
export function formatMethodsHtml(tables: MethodsTable[], software: string): string {
  const cell = "border:1px solid #888;padding:3px 6px;text-align:left;vertical-align:top";
  const blocks = tables.map(
    (table) =>
      `<p><b>${esc(table.caption)}</b></p>\n` +
      `<table style="border-collapse:collapse">` +
      `<thead><tr>${table.head.map((heading) => `<th style="${cell}">${esc(heading)}</th>`).join("")}</tr></thead>` +
      `<tbody>${table.rows
        .map((row) => `<tr>${row.map((tableCell) => `<td style="${cell}">${esc(tableCell)}</td>`).join("")}</tr>`)
        .join("")}</tbody></table>\n` +
      table.footnotes.map((footnote) => `<p>${esc(footnote)}</p>\n`).join(""),
  );
  return `${blocks.join("")}<p>${esc(software)}</p>\n`;
}

/** Tables as text with tabs: the fallback if the target does not accept HTML (also for spreadsheets). */
export function formatMethodsPlainText(tables: MethodsTable[], software: string): string {
  const clean = (text: string) => text.replace(/[\t\n]+/g, " ");
  const blocks = tables.map((table) =>
    [
      table.caption,
      ...[table.head, ...table.rows].map((row) => row.map(clean).join("\t")),
      ...table.footnotes.map(clean),
    ].join("\n"),
  );
  return [...blocks, software].join("\n\n") + "\n";
}

/** “+0:42”, “−2:47”, from one hour “+1:00:00”. */
function formatCorrection(correctionMs: number): string {
  const seconds = Math.round(Math.abs(correctionMs) / 1000);
  const sign = correctionMs < 0 ? "−" : "+";
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor(seconds / 60) % 60;
  return hours ? `${sign}${hours}:${pad(minutes)}:${pad(seconds % 60)}` : `${sign}${minutes}:${pad(seconds % 60)}`;
}

function pad(value: number) {
  return String(value).padStart(2, "0");
}

function countText(row: MethodsMaterialRow): string {
  if (row.sourceKind !== "diary" || row.diaryEntries === undefined) return String(row.files);
  const diaryEntries = count(row.diaryEntries, "Eintrag", "Einträge");
  return row.files ? `${diaryEntries}, ${count(row.files, "Datei", "Dateien")}` : diaryEntries;
}

function count(amount: number, one: string, many: string) {
  return `${amount} ${amount === 1 ? one : many}`;
}

/** “einem Einsatz (14.09.2026)” or “4 Einsätzen (14.09.2026 bis 17.09.2026)”; days not known yet are left out. */
function formatSessionsDateRange(sessions: MethodsNumbers[]): string {
  if (sessions.length === 0) return "keinem Einsatz";
  const sessionCountText = sessions.length === 1 ? "einem Einsatz" : `${sessions.length} Einsätzen`;
  const dates = sessions
    .filter((session) => !session.isDateUnknown)
    .map((session) => session.date)
    .sort();
  const first = dates[0];
  const last = dates.at(-1);
  if (!first || !last) return sessionCountText;
  const days =
    first === last
      ? formatDate(first, OUTPUT_LOCALE)
      : `${formatDate(first, OUTPUT_LOCALE)} bis ${formatDate(last, OUTPUT_LOCALE)}`;
  return `${sessionCountText} (${days})`;
}

/**
 * Line below the input: who was in the field (= „Forschende im Feld“). One session names people in full, several list
 * the short labels per session; sessions without an entry are left out.
 *
 * @returns No line if nobody is entered in any session.
 */
function getPresentPersonsFootnotes(sessions: MethodsNumbers[]): string[] {
  if (sessions.length === 1) {
    const names = formatPresentPersonNames(sessions[0]!.presentPersons);
    return names ? [`Forschende im Feld: ${names}`] : [];
  }
  const allPresentPersons = sessions.flatMap((session) => session.presentPersons);
  const isInOneYear = new Set(sessions.map((session) => session.date.slice(0, 4))).size === 1;
  const formatSessionLabel = (session: MethodsNumbers) => {
    if (session.isDateUnknown) return session.title;
    const dateText = formatDate(session.date, OUTPUT_LOCALE);
    const isOnlySessionOnDate = sessions.filter((other) => other.date === session.date).length === 1;
    // The caption of the table names the year already.
    if (isOnlySessionOnDate) return isInOneYear ? dateText.replace(/\d{4}$/, "") : dateText;
    return `${dateText} ${session.title}`;
  };
  const presentShortsBySession = sessions
    .filter((session) => session.presentPersons.length)
    .sort((a, b) => a.date.localeCompare(b.date) || a.title.localeCompare(b.title))
    .map(
      (session) =>
        `${formatSessionLabel(session)}: ${formatPresentPersonShorts(session.presentPersons, allPresentPersons)}`,
    );
  return presentShortsBySession.length ? [`Forschende im Feld: ${presentShortsBySession.join("; ")}`] : [];
}

function toMarkdownCell(text: string) {
  return text.replace(/\|/g, "\\|") || " ";
}
