import { Trans } from "@lingui/react/macro";
import { LinkButton } from "../../../ui/index.ts";
import styles from "./RecordingTranscriptFormatsHelp.module.css";

/** Properties of `RecordingTranscriptFormatsLink`. */
export interface RecordingTranscriptFormatsLinkProps {
  /** Id of the answer (`RecordingTranscriptFormatsAnswer`) the link unfolds. */
  answerId: string;
  isAnswerUnfolded: boolean;
  onToggleAnswer: () => void;
}

/**
 * “Welche Formate gehen?” at the start of the import dialog's foot (`footerStart` of the `Dialog`): a link that
 * unfolds the answer at the end of the dialog's content, `RecordingTranscriptFormatsAnswer`. The dialog holds whether
 * it is unfolded.
 */
export function RecordingTranscriptFormatsLink(props: RecordingTranscriptFormatsLinkProps) {
  return (
    <LinkButton aria-expanded={props.isAnswerUnfolded} aria-controls={props.answerId} onClick={props.onToggleAnswer}>
      <Trans comment="Link in the import dialog: unfolds which formats of transcript files can be imported">
        Welche Formate gehen?
      </Trans>
    </LinkButton>
  );
}

/**
 * The answer to “Welche Formate gehen?”, the last part of the import dialog's content, right above its foot. Always
 * in the page, hidden until the link unfolds it, so the link can name it (`aria-controls`).
 */
export function RecordingTranscriptFormatsAnswer(props: { id: string; isUnfolded: boolean }) {
  return (
    <p id={props.id} hidden={!props.isUnfolded} className={styles.recordingTranscriptFormatsHelp}>
      <Trans>
        SRT und VTT (Untertitel), JSON aus Whisper, TSV mit Start, Ende, Text. Zeiten zählen ab dem Anfang der Aufnahme.
      </Trans>
    </p>
  );
}
