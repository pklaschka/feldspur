/**
 * The document variables of an export for MAXQDA (.xlsx) as cells; `export-writers.ts` writes them, `export-keep.ts`
 * builds the key of the file from them, `export-state.ts` hashes them.
 */
import { getSessionSegments, toPlainTimeString } from "@feldspur/core";
import type { Cell } from "./xlsx.ts";
import type { SessionTranscript } from "../../session-transcript/index.shared.ts";

/**
 * Document variables for MAXQDA (Variables › Import document variables): first columns document group and document
 * name, then one column per variable. The document name is the name MAXQDA assigns when importing the session
 * transcript (file name without extension); the group stays empty and can be filled in in Excel.
 */
export function getDocumentVariables(sessionTranscript: SessionTranscript, documentName: string): Cell[][] {
  const header = sessionTranscript.header;
  const placed = new Set(
    sessionTranscript.timelineInput.sources
      .filter((source) => sessionTranscript.resolvedTimeline.placements.has(source.id))
      .map((source) => source.deviceId),
  );
  const devices = sessionTranscript.timelineInput.devices
    .filter((device) => placed.has(device.id))
    .map((device) => device.label);
  // Start and end of the session, not of the video: the tail after the last event does not count.
  const first = getSessionSegments(sessionTranscript.plan)[0];
  const last = getSessionSegments(sessionTranscript.plan).at(-1);
  const vars: [string, Cell][] = [
    ["Einsatz", header.title],
    ["Datum", header.date],
    ["Ort", header.place],
    ["Zeitzone", sessionTranscript.timelineInput.session.timeZone],
    ["Forschende", header.researchers.join(", ")],
    ["Geräte", devices.join(", ")],
    ["Referenzuhr", header.reference ?? ""],
    ["Quellen", header.sources.length],
    // Only with context: that way exports without context stay character for character as before issue #108.
    ...(header.contextCount ? [["Kontextstücke", header.contextCount] as [string, Cell]] : []),
    ["Beginn", first ? toPlainTimeString(first.startPlainDateTimeMs) : ""],
    ["Ende", last ? toPlainTimeString(last.endPlainDateTimeMs) : ""],
    ["Videolänge (Min.)", Math.round(sessionTranscript.plan.durationMs / 6000) / 10],
    ["Montage", header.montageModeLabel],
    ["Montage-ID", header.montageId],
  ];
  for (const [key, value] of Object.entries(header.extra)) {
    // Custom fields must not overwrite built-in ones; MAXQDA allows at most 63 characters in the name.
    const name = (vars.some(([existing]) => existing === key) ? `${key} (Einsatz)` : key).slice(0, 63);
    if (key.trim()) vars.push([name, value]);
  }
  return [
    ["Dokumentgruppe", "Dokumentname", ...vars.map(([name]) => name)],
    ["", documentName, ...vars.map(([, value]) => value)],
  ];
}
