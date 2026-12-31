/**
 * Texts of the import dialog that follow from numbers: what a file holds, what the main button does, and the message
 * after the import. Pure functions, the catalog is passed in; tested in
 * `apps/desktop/test/renderer/rooms/transcription/room-transcription-import.test.tsx`.
 */
import type { I18n, MessageDescriptor } from "@lingui/core";
import { msg, plural } from "@lingui/core/macro";
import type {
  RecordingTranscriptImportFormat,
  RecordingTranscriptImportMode,
  RecordingTranscriptImportPreview,
} from "../../../../shared/api/index.ts";
import { ROOM_ANNOUNCED_STEP } from "../../../../shared/steps.ts";
import { formatDurationDigitsWithHours } from "../../../i18n/index.ts";
import type { UndoMessageText } from "../../../platform/index.ts";

/** How each format of a transcript file is called in front of its numbers (“SubRip, 212 Zeilen …”). */
const FORMAT_NAME = {
  srt: msg({ comment: "Name of the format of a transcript file (.srt); a proper name", message: "SubRip" }),
  vtt: msg({ comment: "Name of the format of a transcript file (.vtt); a proper name", message: "WebVTT" }),
  json: msg({ comment: "Name of the format of a transcript file: the JSON Whisper writes", message: "Whisper-JSON" }),
  tsv: msg({ comment: "Name of the format of a transcript file: a table with tabs (.tsv)", message: "Tabelle" }),
} as const satisfies Record<RecordingTranscriptImportFormat, MessageDescriptor>;

/**
 * What a transcript file holds for the recording, in one line: “SubRip, 212 Zeilen, 0:00:04 bis 0:18:51”. The points
 * carry their hours, so they do not read like times of day.
 */
export function formatFileSummary(preview: RecordingTranscriptImportPreview, i18n: I18n): string {
  const formatName = i18n._(FORMAT_NAME[preview.format]);
  const { transcriptLineCount, firstAtMediaMs, lastAtMediaMs } = preview;
  if (firstAtMediaMs === null || lastAtMediaMs === null) return formatName;
  const firstPoint = formatDurationDigitsWithHours(firstAtMediaMs);
  const lastPoint = formatDurationDigitsWithHours(lastAtMediaMs);
  return i18n._(
    msg({
      comment:
        "Below the name of a transcript file to import; {formatName}: its format like SubRip, {transcriptLineCount}: lines it holds, {firstPoint} and {lastPoint}: points in the recording of the first and the last one, always with hours, like 0:00:04",
      message: `${formatName}, ${plural(transcriptLineCount, { one: "# Zeile", other: "# Zeilen" })}, ${firstPoint} bis ${lastPoint}`,
    }),
  );
}

/**
 * What the main button of the dialog says: the number of lines that are put in, or, before a replacement asks back, of
 * those that go.
 *
 * @param existingTranscriptLineCount How many lines the recording has now; with none there is nothing to put them
 *   between.
 */
export function formatSubmitLabel(
  mode: RecordingTranscriptImportMode,
  importedTranscriptLineCount: number,
  existingTranscriptLineCount: number,
  i18n: I18n,
): string {
  if (existingTranscriptLineCount === 0)
    return i18n._(
      msg({
        comment:
          "Main button of the import dialog for a recording without lines; {importedTranscriptLineCount}: lines in the file",
        message: `${plural(importedTranscriptLineCount, { one: "# Zeile", other: "# Zeilen" })} übernehmen`,
      }),
    );
  if (mode === "replace")
    return i18n._(
      msg({
        comment:
          "Main button of the import dialog when the recording's lines are to be replaced, asks back first; {existingTranscriptLineCount}: lines the recording has now",
        message: `${plural(existingTranscriptLineCount, { one: "# Zeile", other: "# Zeilen" })} ersetzen…`,
      }),
    );
  return i18n._(
    msg({
      comment:
        "Main button of the import dialog when the lines join those the recording has, in the order of time; {importedTranscriptLineCount}: lines in the file",
      message: `${plural(importedTranscriptLineCount, { one: "# Zeile", other: "# Zeilen" })} einordnen`,
    }),
  );
}

/**
 * What the message with “Rückgängig” says after an import: what became of the lines, and how many were left out.
 *
 * @param result The numbers the main process answered (`transcriptLineCount`, `droppedTranscriptLineCount`) and how
 *   many lines there were before.
 */
export function getImportUndoMessageText(
  mode: RecordingTranscriptImportMode,
  result: { transcriptLineCount: number; droppedTranscriptLineCount: number; existingTranscriptLineCount: number },
  i18n: I18n,
): UndoMessageText {
  const { droppedTranscriptLineCount } = result;
  return {
    stepName:
      mode === "replace"
        ? ROOM_ANNOUNCED_STEP.recordingTranscriptReplaced
        : ROOM_ANNOUNCED_STEP.recordingTranscriptImported,
    lead: formatImportedSentence(mode, result.transcriptLineCount, result.existingTranscriptLineCount, i18n),
    text:
      droppedTranscriptLineCount === 0
        ? ""
        : i18n._(
            msg({
              comment:
                "Second sentence of the message after importing a transcript file; {droppedTranscriptLineCount}: lines of the file that were not imported",
              message: `${plural(droppedTranscriptLineCount, { one: "Eine lag hinter dem Ende der Aufnahme und fehlt.", other: "# lagen hinter dem Ende der Aufnahme und fehlen." })}`,
            }),
          ),
  };
}

/** The first sentence of the message after an import: “212 Zeilen eingeordnet.” */
function formatImportedSentence(
  mode: RecordingTranscriptImportMode,
  importedTranscriptLineCount: number,
  existingTranscriptLineCount: number,
  i18n: I18n,
): string {
  /* lingui-set comment="Message after importing a transcript file; {importedTranscriptLineCount}: lines that were imported, {existingTranscriptLineCount}: lines the recording had before" */
  if (existingTranscriptLineCount === 0)
    return i18n._(msg`${plural(importedTranscriptLineCount, { one: "Eine Zeile", other: "# Zeilen" })} übernommen.`);
  if (mode === "replace")
    return i18n._(msg`${plural(existingTranscriptLineCount, { one: "Eine Zeile", other: "# Zeilen" })} ersetzt.`);
  return i18n._(msg`${plural(importedTranscriptLineCount, { one: "Eine Zeile", other: "# Zeilen" })} eingeordnet.`);
  /* lingui-reset */
}
