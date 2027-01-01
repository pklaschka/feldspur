import { plural } from "@lingui/core/macro";
import { Trans, useLingui } from "@lingui/react/macro";
import type { FormEvent } from "react";
import type {
  SourceView,
  RecordingTranscriptImportMode,
  RecordingTranscriptImportPreview,
} from "../../../../shared/api/index.ts";
import { formatDurationDigits, formatDurationWithUnit } from "../../../i18n/index.ts";
import { Button, Field, FieldGroup, Icon, Note, Segmented, TextInput } from "../../../ui/index.ts";
import { formatFileSummary } from "./importTexts.ts";
import type { ImportDialogState } from "./useImportDialog.ts";
import styles from "./RecordingTranscriptImportForm.module.css";

/** Properties of `RecordingTranscriptImportForm`. */
export interface RecordingTranscriptImportFormProps {
  /** Id of the form, for the button that sends it from the dialog's footer. */
  id: string;
  /** The recording the lines are for. */
  source: SourceView;
  /** What the chosen file holds. */
  preview: RecordingTranscriptImportPreview;
  /** State and handlers of the dialog. */
  importDialog: ImportDialogState;
}

/**
 * The content of the import dialog once a file was read: the file with what it holds and “Andere Datei…”, the
 * recording it is for, whether its lines join or replace those there are, the speaker for lines without one, and what
 * to know about imported lines.
 */
export function RecordingTranscriptImportForm(props: RecordingTranscriptImportFormProps) {
  const { source, preview, importDialog } = props;
  const submitForm = (event: FormEvent) => {
    event.preventDefault();
    importDialog.submitForm();
  };
  return (
    <form id={props.id} className={styles.recordingTranscriptImportForm} onSubmit={submitForm}>
      <ChosenFile preview={preview} isBusy={importDialog.isBusy} onChooseFile={importDialog.chooseFile} />
      <TargetRecording source={source} />
      {importDialog.existingTranscriptLineCount > 0 && <ModeChoice source={source} importDialog={importDialog} />}
      <SpeakerField hasSpeakers={preview.hasSpeakers} importDialog={importDialog} />
      {preview.droppedTranscriptLineCount > 0 && <DroppedTranscriptLinesNote preview={preview} source={source} />}
      {preview.untimedTranscriptLineCount > 0 && <UntimedTranscriptLinesNote preview={preview} />}
      <Note tone="warn">
        <p>
          <Trans>
            Feldspur selbst transkribiert nicht. Importierte Zeilen sind am Rand markiert, bis du sie gelesen hast.
          </Trans>
        </p>
      </Note>
    </form>
  );
}

/** The chosen file with its format, number of lines and time range, and the button for another one. */
function ChosenFile(props: { preview: RecordingTranscriptImportPreview; isBusy: boolean; onChooseFile: () => void }) {
  const { i18n } = useLingui();
  return (
    <div className={styles.chosenFile}>
      <Icon name="file" />
      <p className={styles.fileText}>
        <strong>{props.preview.fileName}</strong>
        <small className={styles.fileSummary}>{formatFileSummary(props.preview, i18n)}</small>
      </p>
      <Button size="sm" disabled={props.isBusy} onClick={props.onChooseFile}>
        <Trans comment="Button in the import dialog: asks for another transcript file">Andere Datei…</Trans>
      </Button>
    </div>
  );
}

/** “Für V-02 C0002.MP4 19:04 Min.”: the recording the lines are for. */
function TargetRecording({ source }: { source: SourceView }) {
  const { i18n } = useLingui();
  return (
    <dl className={styles.targetRecording}>
      <dt>
        <Trans comment="Import dialog, label in front of the recording the transcript file is for">Für</Trans>
      </dt>
      <dd>
        <b className={styles.recordingLabel} data-kind={source.sourceKind}>
          {source.label}
        </b>{" "}
        {source.fileName}{" "}
        {source.durationMs !== null && (
          <small className={styles.recordingLength}>{formatDurationWithUnit(source.durationMs, i18n)}</small>
        )}
      </dd>
    </dl>
  );
}

/** Whether the lines of the file join those the recording has or take their place. */
function ModeChoice(props: Pick<RecordingTranscriptImportFormProps, "source" | "importDialog">) {
  const { t } = useLingui();
  const { existingTranscriptLineCount, isBusy, mode, setMode } = props.importDialog;
  const recordingLabel = props.source.label;
  const question = t({
    comment:
      "Import dialog, label in front of the choice between putting lines in between and replacing them; {recordingLabel}: short label of the recording like V-02",
    message: `${recordingLabel} hat schon ${plural(existingTranscriptLineCount, { one: "eine Zeile", other: "# Zeilen" })}`,
  });
  return (
    <FieldGroup
      layout="row"
      className={styles.fieldRow}
      label={question}
      hint={
        <Trans>
          Eingeordnet wird nach der Zeit in der Aufnahme. Deine Zeilen bleiben, wie sie sind. Ersetzen fragt vorher nach
          und lässt sich rückgängig machen.
        </Trans>
      }
    >
      <Segmented<RecordingTranscriptImportMode>
        size="sm"
        label={question}
        value={mode}
        onChange={setMode}
        className={styles.modeChoice}
        choices={[
          {
            value: "append",
            label: t({
              comment: "Import dialog, choice: the lines of the file join those the recording has, by time",
              message: "Dazwischen einordnen",
            }),
            disabled: isBusy,
          },
          {
            value: "replace",
            label: t({
              comment:
                "Import dialog, choice: the lines of the file take the place of those the recording has; {existingTranscriptLineCount}: how many it has",
              message: `${plural(existingTranscriptLineCount, { one: "Meine Zeile", other: "Meine # Zeilen" })} ersetzen…`,
            }),
            disabled: isBusy,
          },
        ]}
      />
    </FieldGroup>
  );
}

/** The speaker for all lines the file names none for; may stay empty. */
function SpeakerField(props: { hasSpeakers: boolean; importDialog: ImportDialogState }) {
  const { t } = useLingui();
  const { speaker, setSpeaker, isBusy } = props.importDialog;
  return (
    <Field
      layout="row"
      className={styles.fieldRow}
      label={t({
        comment: "Import dialog, label of the field for the short label of the speaker (B1, I)",
        message: "Sprecherkürzel",
      })}
      hint={
        props.hasSpeakers ? (
          <Trans>Die Datei nennt Sprecher. Das Kürzel hier gilt nur für Zeilen ohne.</Trans>
        ) : (
          <Trans comment="Import dialog, below the field for the speaker's short label; “sie”: the speakers">
            Die Datei nennt keine Sprecher. Du trägst sie beim Durchlesen nach.
          </Trans>
        )
      }
    >
      <TextInput
        className={styles.speaker}
        placeholder="?"
        autoComplete="off"
        spellCheck={false}
        disabled={isBusy}
        value={speaker}
        onChange={(event) => setSpeaker(event.target.value)}
      />
    </Field>
  );
}

/** Warns that some lines have no time that can be read: a sign that the file was damaged or edited by hand. */
function UntimedTranscriptLinesNote(props: { preview: RecordingTranscriptImportPreview }) {
  const { t } = useLingui();
  const { untimedTranscriptLineCount } = props.preview;
  return (
    <Note tone="warn">
      <p>
        {t({
          comment:
            "Import dialog, warning; {untimedTranscriptLineCount}: lines of the transcript file whose time is missing or damaged",
          message: plural(untimedTranscriptLineCount, {
            one: "Eine Zeile der Datei hat keine lesbare Zeit und wird ausgelassen.",
            other: "# Zeilen der Datei haben keine lesbare Zeit und werden ausgelassen.",
          }),
        })}
      </p>
    </Note>
  );
}

/** Warns that some lines lie behind the end of the recording: a sign that the file belongs to another one. */
function DroppedTranscriptLinesNote(props: { preview: RecordingTranscriptImportPreview; source: SourceView }) {
  const { t } = useLingui();
  const { droppedTranscriptLineCount } = props.preview;
  const recordingLength = formatDurationDigits(props.source.durationMs ?? 0);
  return (
    <Note tone="warn">
      <p>
        {t({
          comment:
            "Import dialog, warning; {droppedTranscriptLineCount}: lines of the file that begin after the recording's end, {recordingLength}: its length like 19:04",
          message: `${plural(droppedTranscriptLineCount, { one: `Eine Zeile liegt hinter dem Ende der Aufnahme (${recordingLength}) und wird ausgelassen.`, other: `# Zeilen liegen hinter dem Ende der Aufnahme (${recordingLength}) und werden ausgelassen.` })} Passt die Datei zu dieser Aufnahme?`,
        })}
      </p>
    </Note>
  );
}
