import { Trans } from "@lingui/react/macro";
import { useId, useState } from "react";
import { LinkButton } from "../../../ui/index.ts";
import styles from "./RecordingTranscriptFormatsHelp.module.css";

/**
 * “Welche Formate gehen?” at the start of the import dialog's foot: a link that unfolds the answer in a line of its
 * own below the buttons. Set it as the first of the dialog's `actions`: it takes the room left of the buttons, and the
 * answer the full width under them.
 */
export function RecordingTranscriptFormatsHelp() {
  const [isUnfolded, setIsUnfolded] = useState(false);
  const answerId = useId();
  return (
    <>
      <LinkButton
        className={styles.recordingTranscriptFormatsHelp}
        aria-expanded={isUnfolded}
        aria-controls={answerId}
        onClick={() => setIsUnfolded(!isUnfolded)}
      >
        <Trans comment="Link in the import dialog: unfolds which formats of transcript files can be imported">
          Welche Formate gehen?
        </Trans>
      </LinkButton>
      <p id={answerId} hidden={!isUnfolded} className={styles.answer}>
        <Trans>
          SRT und VTT (Untertitel), JSON aus Whisper, TSV mit Start, Ende, Text. Zeiten zählen ab dem Anfang der
          Aufnahme.
        </Trans>
      </p>
    </>
  );
}
