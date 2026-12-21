/**
 * Where “Zeigen” (show) leads after undo or redo: the first row a step touched that the UI can show. Called from
 * `ipc/project.ts`; the UI turns the target into a place (`renderer/shell/history.ts`).
 */
import type { TouchedRow } from "@feldspur/core";
import type { HistoryTarget, SessionView } from "../shared/api.ts";

/**
 * The first changed row that can be shown in the UI (transcript, note, diary entry, scan page, decision, source).
 */
export function findHistoryTarget(rows: TouchedRow[], sessionView: SessionView): HistoryTarget | null {
  const known = new Set(sessionView.sources.map((source) => source.id));
  const toStringOrNull = (value: unknown) => (typeof value === "string" ? value : null);
  for (const { table, row } of rows) {
    const sourceId = toStringOrNull(row.source_id);
    if (table === "transcript_lines" && sourceId && known.has(sourceId))
      return { kind: "line", sourceId, atMediaMs: Number(row.at_media_ms) };
    if (table === "source_notes" && sourceId && known.has(sourceId))
      return { kind: "note", sourceId, atMediaMs: row.from_media_ms == null ? undefined : Number(row.from_media_ms) };
    if (table === "diary_entries") {
      let regions: { sourceId?: string }[] = [];
      try {
        regions = JSON.parse(String(row.regions)) as { sourceId?: string }[];
      } catch {
        // Without readable areas there is nothing to show.
      }
      const regionSourceId = regions[0]?.sourceId;
      const entryId = toStringOrNull(row.id);
      if (regionSourceId && entryId && known.has(regionSourceId))
        return { kind: "diaryEntry", entryId, sourceId: regionSourceId };
      // An entry without a scan (= „Eintrag ohne Scan“) belongs to the open session by its own session id.
      if (!regionSourceId && entryId && row.session_id === sessionView.session.id)
        return { kind: "diaryEntry", entryId, sourceId: null };
    }
  }
  // A scan page (page numbering, “kein Eintrag”, turning): shown in the task “Tagebuch”, not in the material.
  for (const { table, row } of rows) {
    const sourceId = toStringOrNull(row.source_id);
    if (table === "scan_pages" && sourceId && known.has(sourceId))
      return { kind: "scanPage", sourceId, scanPageIndex: Number(row.scan_page_index) };
  }
  // A decision (confirmation evidence, kind “checked”): shown at its point in the task “Zu entscheiden”.
  for (const { table, row } of rows) {
    const sourceId = toStringOrNull(row.source_id);
    if (table === "time_evidence" && row.kind === "checked" && sourceId && known.has(sourceId))
      return { kind: "decision", sourceId };
  }
  // Otherwise the source concerned (time evidence, anchors, episode adjustments, the source itself).
  for (const { table, row } of rows) {
    const rowSourceId =
      table === "sources" ? toStringOrNull(row.id) : (toStringOrNull(row.source_id) ?? toStringOrNull(row.a_source_id));
    if (rowSourceId && known.has(rowSourceId)) return { kind: "source", sourceId: rowSourceId };
  }
  return null;
}
