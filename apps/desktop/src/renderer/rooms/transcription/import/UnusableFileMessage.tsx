import { plural } from "@lingui/core/macro";
import { useLingui } from "@lingui/react/macro";
import type { SourceView, RecordingTranscriptImportPreview } from "../../../../shared/api/index.ts";
import { ErrorNote } from "../../../errors/index.ts";
import { formatDurationDigits } from "../../../i18n/index.ts";
import { Note } from "../../../ui/index.ts";
import type { RecordingTranscriptFileOutcome } from "./useRecordingTranscriptFile.ts";

/**
 * What stands in the import dialog in place of the form when the chosen file has nothing to import: why it could not
 * be read, or that none of its lines lies inside the recording.
 */
export function UnusableFileMessage(props: { fileOutcome: RecordingTranscriptFileOutcome; source: SourceView }) {
  const { fileOutcome, source } = props;
  if (fileOutcome.kind === "unreadable") return <ErrorNote error={fileOutcome.error} />;
  return <NoTranscriptLineInsideNote preview={fileOutcome.preview} source={source} />;
}

/** Says that a readable file has no line for this recording, and why: all behind its end, or none at all. */
function NoTranscriptLineInsideNote({
  preview,
  source,
}: {
  preview: RecordingTranscriptImportPreview;
  source: SourceView;
}) {
  const { t } = useLingui();
  const { fileName, droppedTranscriptLineCount } = preview;
  const recordingLabel = source.label;
  const recordingLength = formatDurationDigits(source.durationMs ?? 0);
  return (
    <Note
      tone="warn"
      role="alert"
      title={t({
        comment:
          "Import dialog, nothing to import; {fileName}: the chosen file, {recordingLabel}: short label of the recording like V-02",
        message: `In ${fileName} steht keine Zeile für ${recordingLabel}.`,
      })}
    >
      {droppedTranscriptLineCount > 0 && (
        <p>
          {t({
            comment:
              "Import dialog, why nothing can be imported; {droppedTranscriptLineCount}: lines of the file, {recordingLength}: length of the recording like 19:04",
            message: `${plural(droppedTranscriptLineCount, { one: "Ihre einzige Zeile liegt", other: "Alle # Zeilen liegen" })} hinter dem Ende der Aufnahme (${recordingLength}). Gehört die Datei zu einer anderen Aufnahme?`,
          })}
        </p>
      )}
    </Note>
  );
}
