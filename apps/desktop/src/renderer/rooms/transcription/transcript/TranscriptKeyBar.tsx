import { Trans, useLingui } from "@lingui/react/macro";
import type { SourceView, TranscriptView } from "../../../../shared/api.ts";
import { HELP_COMMANDS, useCommandInfo, type Command } from "../../../commands/index.ts";
import { Kbd, LinkButton } from "../../../ui/index.ts";
import { TRANSCRIPTION_COMMANDS } from "../commands.ts";
import { transcription } from "../store.ts";
import { formatLineTime } from "./lines.ts";
import styles from "./TranscriptKeyBar.module.css";

/** The key of a command as printed on the person's keyboard, from the register (so ⌘ and a changed key are right). */
function CommandKey(props: { command: Command }) {
  const { keyParts } = useCommandInfo(props.command);
  return keyParts ? <Kbd keys={keyParts} /> : null;
}

/**
 * The bar of keys below the row for new lines: the keys one needs while transcribing (Esc plays and pauses, F8 and F9
 * skip, a speaker label typed in front sets who speaks), or, while a line is edited, which line that is and its keys
 * (“Zeit hierher”, “hier teilen”, “fertig”). At the right end “Alle Tasten” opens the sheet with every key. The keys
 * come from the command register, not from fixed texts.
 *
 * @param props.lines The lines of the open recording; the bar names the time of the edited one.
 */
export function TranscriptKeyBar(props: { source: SourceView; lines: readonly TranscriptView[] }) {
  const { t } = useLingui();
  const editedLineId = transcription.useValue((state) => state.editedLineId);
  const editedLine = props.lines.find((line) => line.id === editedLineId);
  const allKeys = useCommandInfo(HELP_COMMANDS.keys);
  return (
    <div className={styles.transcriptKeyBar}>
      {editedLine ? (
        <EditedLineKeys lineTime={formatLineTime(props.source, editedLine.atMediaMs)} />
      ) : (
        <>
          <span>
            <CommandKey command={TRANSCRIPTION_COMMANDS.togglePlayback} />{" "}
            {t({
              comment: "Key bar below the transcript, behind the key Esc: what it does while transcribing",
              message: "Abspielen, Anhalten",
            })}
          </span>
          <span>
            <CommandKey command={TRANSCRIPTION_COMMANDS.skipBack} />{" "}
            <CommandKey command={TRANSCRIPTION_COMMANDS.skipForward} />{" "}
            {t({
              comment:
                "Key bar below the transcript, behind the keys F8 and F9: they move the playback 5 seconds back and on",
              message: "5 s zurück, vor",
            })}
          </span>
          <span>
            <Trans comment="Key bar below the transcript; “B1:” stands for any speaker label typed in front of a sentence, shown like a key">
              <Kbd>B1:</Kbd> vorweg tippen setzt, wer spricht
            </Trans>
          </span>
        </>
      )}
      <LinkButton className={styles.allKeys} onClick={allKeys.run} aria-keyshortcuts={allKeys.ariaKeys}>
        {allKeys.label} {allKeys.keyParts && <Kbd keys={allKeys.keyParts} />}
      </LinkButton>
    </div>
  );
}

/** What the key bar shows while a line is edited: which line, and the keys that act on it. */
function EditedLineKeys(props: { lineTime: string }) {
  const { t } = useLingui();
  const { lineTime } = props;
  return (
    <>
      <b>
        {t({
          comment:
            "Key bar below the transcript while a transcript line is being edited; {lineTime}: the line's time, such as 10:40:25",
          message: `Zeile ${lineTime} in Arbeit`,
        })}
      </b>
      <span>
        <CommandKey command={TRANSCRIPTION_COMMANDS.setLineTimeToPosition} />{" "}
        {t({
          comment:
            "Key bar below the transcript, behind the key that sets the edited line's time mark to the point heard",
          message: "Zeit hierher",
        })}
      </span>
      <span>
        <CommandKey command={TRANSCRIPTION_COMMANDS.splitLine} />{" "}
        {t({
          comment: "Key bar below the transcript, behind the key that splits the edited line at the text cursor",
          message: "hier teilen",
        })}
      </span>
      <span>
        <CommandKey command={TRANSCRIPTION_COMMANDS.finishLineEdit} />{" "}
        {t({
          comment:
            "Key bar below the transcript, behind the key Esc while a line is edited: stores the line and ends editing",
          message: "fertig",
        })}
      </span>
    </>
  );
}
