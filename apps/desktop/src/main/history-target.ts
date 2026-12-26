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
  for (const { table, columnValues } of rows) {
    const sourceId = toStringOrNull(columnValues.source_id);
    if (table === "transcript_lines" && sourceId && known.has(sourceId))
      return { kind: "transcriptLine", sourceId, atMediaMs: Number(columnValues.at_media_ms) };
    if (table === "source_notes" && sourceId && known.has(sourceId))
      return {
        kind: "note",
        sourceId,
        atMediaMs: columnValues.from_media_ms == null ? undefined : Number(columnValues.from_media_ms),
      };
    if (table === "diary_entries") {
      let frames: { sourceId?: string }[] = [];
      try {
        frames = JSON.parse(String(columnValues.frames)) as { sourceId?: string }[];
      } catch {
        // Without readable areas there is nothing to show.
      }
      const frameSourceId = frames[0]?.sourceId;
      const diaryEntryId = toStringOrNull(columnValues.id);
      if (frameSourceId && diaryEntryId && known.has(frameSourceId))
        return { kind: "diaryEntry", diaryEntryId, sourceId: frameSourceId };
      // An entry without a scan (= „Eintrag ohne Scan“) belongs to the open session by its own session id.
      if (!frameSourceId && diaryEntryId && columnValues.session_id === sessionView.session.id)
        return { kind: "diaryEntry", diaryEntryId, sourceId: null };
    }
  }
  // A scan page (page numbering, “kein Eintrag”, turning): shown in the task “Tagebuch”, not in the material.
  for (const { table, columnValues } of rows) {
    const sourceId = toStringOrNull(columnValues.source_id);
    if (table === "scan_pages" && sourceId && known.has(sourceId))
      return { kind: "scanPage", sourceId, scanPageIndex: Number(columnValues.scan_page_index) };
  }
  // A decision (confirmation evidence, kind “checked”): shown at its point in the task “Zu entscheiden”.
  for (const { table, columnValues } of rows) {
    const sourceId = toStringOrNull(columnValues.source_id);
    if (table === "time_evidence" && columnValues.kind === "checked" && sourceId && known.has(sourceId))
      return { kind: "decision", sourceId };
  }
  // Otherwise the source concerned (time evidence, anchors, episode adjustments, the source itself).
  for (const { table, columnValues } of rows) {
    const rowSourceId =
      table === "sources"
        ? toStringOrNull(columnValues.id)
        : (toStringOrNull(columnValues.source_id) ?? toStringOrNull(columnValues.a_source_id));
    if (rowSourceId && known.has(rowSourceId)) return { kind: "source", sourceId: rowSourceId };
  }
  return null;
}
