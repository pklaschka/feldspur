/**
 * “Tabelle für den Methodenteil” (table for the methods section, issue #149): from the sessions' numbers two tables for
 * copying, one for the input (recordings per kind and device) and one for the output (session transcript and montage
 * video per session). Without Node and without Electron (only type imports), so export (LIESMICH), UI and tests use the
 * same texts. Only counted and measured values, no judgement.
 *
 * Context: the numbers come from `packages/media/src/methods-summary.ts`. The overview shows and copies the tables
 * (`apps/desktop/src/renderer/overview/Metrics.tsx`, via `apps/desktop/src/shared/methods-table.ts`), and the export's
 * LIESMICH (`packages/media/src/readme.ts`) inserts them for a single session.
 */
import type { SourceKind } from "@feldspur/core";
import { MONTAGE_MODES } from "@feldspur/core/montage";
import type { MethodsBasis, MethodsMaterialRow, MethodsSessionSummary } from "./methods-summary.ts";
import { escapeHtml } from "./xml.ts";

/** What the tables need from a session (without the export state). */
export type MethodsNumbers = Pick<MethodsSessionSummary, "title" | "date" | "material" | "output">;

/** Section of the manual with the template text that explains what montage video and session transcript are. */
export const METHODS_HANDBOOK_URL = "https://purl.archive.org/feldspur#sec-methodenteil";

/** A finished table as text: heading, header row, rows. Markdown, HTML and text are made from it. */
export interface MethodsTable {
  caption: string;
  head: string[];
  rows: string[][];
}

const KIND_TEXT: Record<SourceKind, string> = {
  video: "Video",
  audio: "Audio",
  photo: "Fotos",
  diary: "Tagebuch",
  note: "Notizen",
  gps: "GPS",
  other: "Sonstiges",
};
const KIND_ORDER = Object.keys(KIND_TEXT) as SourceKind[];

/** Time evidence in the order in which it appears in the cell; words as in the manual (“Zeitbeleg”). */
const BASIS_TEXT: [MethodsBasis, string][] = [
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

const pad = (value: number) => String(value).padStart(2, "0");

/** Duration always as h:mm:ss, so “4:10” cannot be read as hours or minutes. */
export function formatHms(durationMs: number): string {
  const seconds = Math.round(durationMs / 1000);
  return `${Math.floor(seconds / 3600)}:${pad(Math.floor(seconds / 60) % 60)}:${pad(seconds % 60)}`;
}

/** “+0:42”, “−2:47”, from one hour “+1:00:00”. */
function formatCorrection(correctionMs: number): string {
  const seconds = Math.round(Math.abs(correctionMs) / 1000);
  const sign = correctionMs < 0 ? "−" : "+";
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor(seconds / 60) % 60;
  return hours ? `${sign}${hours}:${pad(minutes)}:${pad(seconds % 60)}` : `${sign}${minutes}:${pad(seconds % 60)}`;
}

/** „2026-09-14“ → „14.09.2026“. */
export function formatGermanDate(plainDateString: string): string {
  const [year, month, day] = plainDateString.split("-");
  return year && month && day ? `${day}.${month}.${year}` : plainDateString;
}

const count = (amount: number, one: string, many: string) => `${amount} ${amount === 1 ? one : many}`;

/**
 * Combine rows from several sessions: per kind and device, with `byKind` only per kind. Devices are created per
 * session; whether two days had the same device cannot be said, so the device is then dropped.
 */
export function combineMaterial(sessions: MethodsNumbers[], options: { byKind?: boolean } = {}): MethodsMaterialRow[] {
  const rows = new Map<string, MethodsMaterialRow>();
  for (const session of sessions) {
    for (const row of session.material) {
      const key = options.byKind ? row.kind : `${row.kind}\n${row.device}`;
      const sum = rows.get(key);
      if (!sum) {
        rows.set(key, {
          ...row,
          device: options.byKind ? "" : row.device,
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
    (a, b) => KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind) || a.device.localeCompare(b.device, "de"),
  );
}

/**
 * Cell “Zeitbeleg”: one piece of evidence without a number, several with the number of files; after that the device
 * clock correction.
 */
export function formatBasisText(row: MethodsMaterialRow): string {
  const used = BASIS_TEXT.filter(([basis]) => row.basis[basis]);
  let text =
    used.length === 1
      ? used[0]![1]
      : used.map(([basis, label]) => `${label} (${row.basis[basis]})`).join(", ") ||
        (row.kind === "diary" ? "notierte Uhrzeit" : "–");
  const corrections = [...row.correctionsMs].sort((a, b) => a - b);
  if (corrections.length === 1) text += `; Uhr um ${formatCorrection(corrections[0]!)} korrigiert`;
  else if (corrections.length > 1)
    text += `; Uhr korrigiert (${formatCorrection(corrections[0]!)} bis ${formatCorrection(corrections.at(-1)!)})`;
  return text;
}

function countText(row: MethodsMaterialRow): string {
  if (row.kind !== "diary" || row.diaryEntries === undefined) return String(row.files);
  const diaryEntries = count(row.diaryEntries, "Eintrag", "Einträge");
  return row.files ? `${diaryEntries}, ${count(row.files, "Datei", "Dateien")}` : diaryEntries;
}

/** “einem Einsatz (14.09.2026)” or “4 Einsätzen (14.09.2026 bis 17.09.2026)”. */
function formatSessionsDateRange(sessions: MethodsNumbers[]): string {
  const dates = sessions.map((session) => session.date).sort();
  const first = dates[0];
  const last = dates.at(-1);
  if (!first || !last) return "keinem Einsatz";
  const days = first === last ? formatGermanDate(first) : `${formatGermanDate(first)} bis ${formatGermanDate(last)}`;
  return sessions.length === 1 ? `einem Einsatz (${days})` : `${sessions.length} Einsätzen (${days})`;
}

/** Input: what went in, per kind and device across all selected sessions. */
export function getMaterialTable(sessions: MethodsNumbers[]): MethodsTable {
  // Across several sessions one row per kind without a device column: devices are created per session, and whether it
  // was the same one on two days, Feldspur does not know. A number would count them twice.
  const several = sessions.length > 1;
  return {
    caption: `Eingang: Aufzeichnungen aus ${formatSessionsDateRange(sessions)}`,
    head: ["Eingang", ...(several ? [] : ["Gerät"]), "Anzahl", "Dauer (h:mm:ss)", "Zeitbeleg"],
    rows: combineMaterial(sessions, { byKind: several }).map((row) => [
      KIND_TEXT[row.kind],
      ...(several ? [] : [row.device || "–"]),
      countText(row),
      row.kind === "audio" || row.kind === "video" ? formatHms(row.durationMs) : "–",
      formatBasisText(row),
    ]),
  };
}

/** Sessions from which something can be exported (at least one source with a time of day). */
export const filterSessionsWithOutput = <T extends MethodsNumbers>(sessions: T[]): T[] =>
  sessions.filter((session) => session.output.durationMs > 0);

/** Output: per session the session transcript and, if it is exported too, the montage video. */
export function getOutputTable(sessions: MethodsNumbers[]): MethodsTable {
  const rows: string[][] = [];
  for (const session of filterSessionsWithOutput(sessions).sort(
    (a, b) => a.date.localeCompare(b.date) || a.title.localeCompare(b.title),
  )) {
    const output = session.output;
    const lines = count(output.lines, "Zeile", "Zeilen");
    rows.push([
      `${formatGermanDate(session.date)} ${session.title}`,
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
    caption: "Ausgabe: Einsatztranskript und Montagevideo je Einsatz",
    head: ["Einsatz", "Ausgabe", "Datei", "Umfang", "Montage-ID"],
    rows,
  };
}

const toMarkdownCell = (text: string) => text.replace(/\|/g, "\\|") || " ";

/** Tables as Markdown, the line about the software below. */
export function formatMethodsMarkdown(tables: MethodsTable[], software: string): string {
  const blocks = tables.map((table) =>
    [
      `**${table.caption}**`,
      "",
      `| ${table.head.map(toMarkdownCell).join(" | ")} |`,
      `| ${table.head.map(() => "---").join(" | ")} |`,
      ...table.rows.map((row) => `| ${row.map(toMarkdownCell).join(" | ")} |`),
    ].join("\n"),
  );
  return [...blocks, software].join("\n\n") + "\n";
}

const esc = escapeHtml;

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
        .join("")}</tbody></table>\n`,
  );
  return `${blocks.join("")}<p>${esc(software)}</p>\n`;
}

/** Tables as text with tabs: the fallback if the target does not accept HTML (also for spreadsheets). */
export function formatMethodsPlainText(tables: MethodsTable[], software: string): string {
  const clean = (text: string) => text.replace(/[\t\n]+/g, " ");
  const blocks = tables.map((table) =>
    [table.caption, [table.head, ...table.rows].map((row) => row.map(clean).join("\t")).join("\n")].join("\n"),
  );
  return [...blocks, software].join("\n\n") + "\n";
}
