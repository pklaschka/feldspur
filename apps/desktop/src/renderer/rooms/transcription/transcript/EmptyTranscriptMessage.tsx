import { Trans } from "@lingui/react/macro";
import { useCommandInfo } from "../../../commands/index.ts";
import { LinkButton } from "../../../ui/index.ts";
import { TRANSCRIPTION_COMMANDS } from "../commands.ts";
import { transcription } from "../store.ts";
import styles from "./EmptyTranscriptMessage.module.css";

/**
 * What stands in the place of the lines while a recording has none (design `text-leer`): that nothing is written yet,
 * how transcribing works in three sentences (Enter, Esc, the speaker label in front), and the way to import a
 * finished transcript, with the sentence that Feldspur does not transcribe by itself.
 *
 * @param props.sourceId The open recording, for which “Transkript importieren…” opens.
 */
export function EmptyTranscriptMessage(props: { sourceId: string }) {
  const importTranscript = useCommandInfo(TRANSCRIPTION_COMMANDS.importTranscript);
  // The command is attached by the import; where it is not, the room's store opens the dialog all the same.
  const openImport = () =>
    importTranscript.active
      ? importTranscript.run()
      : transcription.send({ type: "openTranscriptImport", sourceId: props.sourceId });
  return (
    <div className={styles.emptyTranscriptMessage}>
      <h3 className={styles.heading}>
        <Trans comment="Heading in the place of the transcript lines while a recording has none, room “Transkription”">
          Zu dieser Aufnahme steht noch nichts.
        </Trans>
      </h3>
      <p>
        <Trans comment="Below the heading “Zu dieser Aufnahme steht noch nichts.”: how transcribing works. “B1:” is an example of a speaker label, keep it as it is">
          Spiel sie ab und schreib unten mit. Enter legt die Zeile an und setzt ihre Zeitmarke an die Stelle, die du
          gerade hörst. Esc hält die Wiedergabe an und startet sie wieder. Wer spricht, tippst du vorweg: B1: und dann
          den Satz.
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
