import { plural } from "@lingui/core/macro";
import { Trans, useLingui } from "@lingui/react/macro";
import type { FormEvent } from "react";
import type { SourceView, TranscriptImportMode, TranscriptImportPreview } from "../../../../shared/api.ts";
import { formatDurationDigits, formatDurationWithUnit } from "../../../i18n/index.ts";
import { Button, Field, FieldGroup, Icon, Note, Segmented, TextInput } from "../../../ui/index.ts";
import { formatFileSummary } from "./importTexts.ts";
import styles from "./TranscriptImportForm.module.css";

/** Properties of `TranscriptImportForm`. */
export interface TranscriptImportFormProps {
  /** Id of the form, for the button that sends it from the dialog's foot. */
  id: string;
  /** The recording the lines are for. */
  source: SourceView;
  /** What the chosen file holds. */
  preview: TranscriptImportPreview;
  /** How many lines the recording has now; without any there is nothing to choose between. */
  existingTranscriptLineCount: number;
  mode: TranscriptImportMode;
  onModeChange: (mode: TranscriptImportMode) => void;
  speaker: string;
  onSpeakerChange: (speaker: string) => void;
  /** A file is being chosen or the import runs: nothing can be changed. */
  isBusy: boolean;
  /** “Andere Datei…” */
  onChooseFile: () => void;
  /** The form was sent (main button or Enter in the field). */
  onSubmit: () => void;
}

/**
 * The content of the import dialog once a file was read: the file with what it holds and “Andere Datei…”, the
 * recording it is for, whether its lines join or replace those there are, the speaker for lines without one, and what
 * to know about imported lines.
 */
export function TranscriptImportForm(props: TranscriptImportFormProps) {
  const { source, preview, isBusy } = props;
  const submitForm = (event: FormEvent) => {
    event.preventDefault();
    props.onSubmit();
  };
  return (
    <form id={props.id} className={styles.transcriptImportForm} onSubmit={submitForm}>
      <ChosenFile preview={preview} isBusy={isBusy} onChooseFile={props.onChooseFile} />
      <TargetRecording source={source} />
      {props.existingTranscriptLineCount > 0 && <ModeChoice {...props} />}
      <SpeakerField {...props} />
      {preview.droppedTranscriptLineCount > 0 && <DroppedTranscriptLinesNote preview={preview} source={source} />}
      {preview.untimedTranscriptLineCount > 0 && <UntimedTranscriptLinesNote preview={preview} />}
      <Note>
        <p>
          <Trans>
            Feldspur selbst transkribiert nicht. Importierte Zeilen sind am Rand markiert, bis du sie gelesen hast.
          </Trans>
        </p>
      </Note>
    </form>
  );
}

/** The chosen file with its format, number of lines and span, and the button for another one. */
function ChosenFile(props: { preview: TranscriptImportPreview; isBusy: boolean; onChooseFile: () => void }) {
  const { i18n } = useLingui();
  return (
    <div className={styles.chosenFile}>
      <Icon name="file" />
      <p className={styles.fileText}>
        <strong>{props.preview.fileName}</strong>
        <span className={styles.fileSummary}>{formatFileSummary(props.preview, i18n)}</span>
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
        <b className={styles.recordingLabel} data-kind={source.kind}>
          {source.label}
        </b>{" "}
        {source.fileName}{" "}
        {source.durationMs !== null && (
          <span className={styles.recordingLength}>{formatDurationWithUnit(source.durationMs, i18n)}</span>
        )}
      </dd>
    </dl>
  );
}

/** Whether the lines of the file join those the recording has or take their place. */
function ModeChoice(props: TranscriptImportFormProps) {
  const { t } = useLingui();
  const { existingTranscriptLineCount, isBusy } = props;
  const recordingLabel = props.source.label;
  const question = t({
    comment:
      "Import dialog, label in front of the choice between putting lines in between and replacing them; {recordingLabel}: short label of the recording like V-02",
    message: `${recordingLabel} hat schon ${plural(existingTranscriptLineCount, { one: "# Zeile", other: "# Zeilen" })}`,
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
      <Segmented<TranscriptImportMode>
        size="sm"
        label={question}
        value={props.mode}
        onChange={props.onModeChange}
        className={styles.modeChoice}
        options={[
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
function SpeakerField(props: TranscriptImportFormProps) {
  const { t } = useLingui();
  return (
    <Field
      layout="row"
      className={styles.fieldRow}
      label={t({
        comment: "Import dialog, label of the field for the short label of the speaker (B1, I)",
        message: "Sprecherkürzel",
      })}
      hint={
        props.preview.hasSpeakers ? (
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
        disabled={props.isBusy}
        value={props.speaker}
        onChange={(event) => props.onSpeakerChange(event.target.value)}
      />
    </Field>
  );
}

/** Warns that some lines have no time that can be read: a sign that the file was damaged or edited by hand. */
function UntimedTranscriptLinesNote(props: { preview: TranscriptImportPreview }) {
  const { t } = useLingui();
  const { untimedTranscriptLineCount } = props.preview;
  return (
    <Note tone="warn">
      <p>
        {t({
          comment:
            "Import dialog, warning; {untimedTranscriptLineCount}: lines of the transcript file whose time is missing or damaged",
          message: plural(untimedTranscriptLineCount, {
            one: "# Zeile der Datei hat keine lesbare Zeit und wird ausgelassen.",
            other: "# Zeilen der Datei haben keine lesbare Zeit und werden ausgelassen.",
          }),
        })}
      </p>
    </Note>
  );
}

/** Warns that some lines lie behind the end of the recording: a sign that the file belongs to another one. */
function DroppedTranscriptLinesNote(props: { preview: TranscriptImportPreview; source: SourceView }) {
  const { t } = useLingui();
  const { droppedTranscriptLineCount } = props.preview;
  const recordingLength = formatDurationDigits(props.source.durationMs ?? 0);
  return (
    <Note tone="warn">
      <p>
        {t({
          comment:
            "Import dialog, warning; {droppedTranscriptLineCount}: lines of the file that begin after the recording's end, {recordingLength}: its length like 19:04",
          message: `${plural(droppedTranscriptLineCount, { one: `# Zeile liegt hinter dem Ende der Aufnahme (${recordingLength}) und wird ausgelassen.`, other: `# Zeilen liegen hinter dem Ende der Aufnahme (${recordingLength}) und werden ausgelassen.` })} Passt die Datei zu dieser Aufnahme?`,
        })}
      </p>
    </Note>
  );
}
