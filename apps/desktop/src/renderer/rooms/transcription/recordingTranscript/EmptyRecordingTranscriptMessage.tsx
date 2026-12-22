import { Trans } from "@lingui/react/macro";
import { LinkButton } from "../../../ui/index.ts";
import { transcription } from "../store.ts";
import styles from "./EmptyRecordingTranscriptMessage.module.css";

/**
 * What stands in the place of the lines while a recording has none (design `text-leer`): that nothing is written yet,
 * how transcribing works in three sentences (Enter, Esc, the speaker label in front), and the way to import a
 * finished transcript, with the sentence that Feldspur does not transcribe by itself.
 *
 * @param props.sourceId The open recording, for which “Transkript importieren…” opens.
 */
export function EmptyRecordingTranscriptMessage(props: { sourceId: string }) {
  const openImport = () => transcription.send({ type: "openRecordingTranscriptImport", sourceId: props.sourceId });
  return (
    <div className={styles.emptyRecordingTranscriptMessage}>
      <h3 className={styles.heading}>
        <Trans comment="Heading in the place of the transcript lines while a recording has none, room “Transkription”">
          Zu dieser Aufnahme steht noch nichts.
        </Trans>
      </h3>
      <p>
        <Trans comment="Below the heading “Zu dieser Aufnahme steht noch nichts.”: how transcribing works. “B1:” is an example of a speaker label, keep it as it is">
          Spiel sie ab und schreib unten mit. Enter legt die Zeile an. Ihre Zeitmarke liegt kurz vor der Stelle, an der
          du zu tippen beginnst; die gestrichelte Linie in der Wellenform zeigt sie. Esc hält die Wiedergabe an und
          startet sie wieder. Wer spricht, tippst du vorweg: B1: und dann den Satz. Ein Doppelpunkt allein steht für
          niemanden, etwa bei einem Geräusch.
        </Trans>
      </p>
      <p>
        <Trans comment="Second paragraph where a recording has no transcript lines yet; the link opens the import of a finished transcript file. Whisper is a transcription program, SRT and VTT are file formats">
          Hast du schon ein Transkript, etwa aus Whisper (SRT, VTT)?{" "}
          <LinkButton onClick={openImport}>Transkript importieren…</LinkButton> Feldspur selbst transkribiert nicht.
        </Trans>
      </p>
    </div>
  );
}
