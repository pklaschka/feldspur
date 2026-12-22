/**
 * Texts of the import dialog that follow from numbers: what a file holds, what the main button does, and the message
 * after the import. Pure functions, the catalog is passed in; tested in
 * `apps/desktop/test/room-transcription-import.test.tsx`.
 */
import type { I18n, MessageDescriptor } from "@lingui/core";
import { msg, plural } from "@lingui/core/macro";
import type { TranscriptImportFormat, TranscriptImportMode, TranscriptImportPreview } from "../../../../shared/api.ts";
import { ROOM_ANNOUNCED_STEP } from "../../../../shared/steps.ts";
import { formatDurationDigits } from "../../../i18n/index.ts";
import type { UndoMessageText } from "../../../platform/index.ts";

/** How each format of a transcript file is called in front of its numbers (“SubRip, 212 Zeilen …”). */
const FORMAT_NAME = {
  srt: msg({ comment: "Name of the format of a transcript file (.srt); a proper name", message: "SubRip" }),
  vtt: msg({ comment: "Name of the format of a transcript file (.vtt); a proper name", message: "WebVTT" }),
  json: msg({ comment: "Name of the format of a transcript file: the JSON Whisper writes", message: "Whisper-JSON" }),
  tsv: msg({ comment: "Name of the format of a transcript file: a table with tabs (.tsv)", message: "Tabelle" }),
} as const satisfies Record<TranscriptImportFormat, MessageDescriptor>;

/** What a transcript file holds for the recording, in one line: “SubRip, 212 Zeilen, 0:04 bis 18:51”. */
export function formatFileSummary(preview: TranscriptImportPreview, i18n: I18n): string {
  const formatName = i18n._(FORMAT_NAME[preview.format]);
  const { lineCount, firstAtMediaMs, lastAtMediaMs } = preview;
  if (firstAtMediaMs === null || lastAtMediaMs === null) return formatName;
  const firstPoint = formatDurationDigits(firstAtMediaMs);
  const lastPoint = formatDurationDigits(lastAtMediaMs);
  return i18n._(
    msg({
      comment:
        "Below the name of a transcript file to import; {formatName}: its format like SubRip, {lineCount}: lines it holds, {firstPoint} and {lastPoint}: points in the recording of the first and the last one, like 0:04",
      message: `${formatName}, ${plural(lineCount, { one: "# Zeile", other: "# Zeilen" })}, ${firstPoint} bis ${lastPoint}`,
    }),
  );
}

/**
 * What the main button of the dialog says: the number of lines that are put in, or, before a replacement asks back,
 * of those that go.
 *
 * @param existingLineCount How many lines the recording has now; with none there is nothing to put them between.
 */
export function formatSubmitLabel(
  mode: TranscriptImportMode,
  importedLineCount: number,
  existingLineCount: number,
  i18n: I18n,
): string {
  if (existingLineCount === 0)
    return i18n._(
      msg({
        comment:
          "Main button of the import dialog for a recording without lines; {importedLineCount}: lines in the file",
        message: `${plural(importedLineCount, { one: "# Zeile", other: "# Zeilen" })} übernehmen`,
      }),
    );
  if (mode === "replace")
    return i18n._(
      msg({
        comment:
          "Main button of the import dialog when the recording's lines are to be replaced, asks back first; {existingLineCount}: lines the recording has now",
        message: `${plural(existingLineCount, { one: "# Zeile", other: "# Zeilen" })} ersetzen…`,
      }),
    );
  return i18n._(
    msg({
      comment:
        "Main button of the import dialog when the lines join those the recording has, in the order of time; {importedLineCount}: lines in the file",
      message: `${plural(importedLineCount, { one: "# Zeile", other: "# Zeilen" })} einordnen`,
    }),
  );
}

/** The first sentence of the message after an import: “212 Zeilen eingeordnet.” */
function formatImportedSentence(
  mode: TranscriptImportMode,
  importedLineCount: number,
  existingLineCount: number,
  i18n: I18n,
): string {
  /* lingui-set comment="Message after importing a transcript file; {importedLineCount}: lines that were imported, {existingLineCount}: lines the recording had before" */
  if (existingLineCount === 0)
    return i18n._(msg`${plural(importedLineCount, { one: "# Zeile", other: "# Zeilen" })} übernommen.`);
  if (mode === "replace")
    return i18n._(msg`${plural(existingLineCount, { one: "# Zeile", other: "# Zeilen" })} ersetzt.`);
  return i18n._(msg`${plural(importedLineCount, { one: "# Zeile", other: "# Zeilen" })} eingeordnet.`);
  /* lingui-reset */
}

/**
 * What the message with “Rückgängig” says after an import: what became of the lines, and how many were left out.
 *
 * @param result The numbers the main process answered (`count`, `dropped`) and how many lines there were before.
 */
export function getImportUndoMessageText(
  mode: TranscriptImportMode,
  result: { count: number; dropped: number; existingLineCount: number },
  i18n: I18n,
): UndoMessageText {
  const droppedLineCount = result.dropped;
  return {
    stepName: mode === "replace" ? ROOM_ANNOUNCED_STEP.transcriptLinesReplaced : ROOM_ANNOUNCED_STEP.transcriptImported,
    lead: formatImportedSentence(mode, result.count, result.existingLineCount, i18n),
    text:
      droppedLineCount === 0
        ? ""
        : i18n._(
            msg({
              comment:
                "Second sentence of the message after importing a transcript file; {droppedLineCount}: lines of the file that were not imported",
              message: `${plural(droppedLineCount, { one: "# lag hinter dem Ende der Aufnahme und fehlt.", other: "# lagen hinter dem Ende der Aufnahme und fehlen." })}`,
            }),
          ),
  };
}
