import { Trans, useLingui } from "@lingui/react/macro";
import type { SourceView, TranscriptLineView } from "../../../../shared/api.ts";
import { HELP_COMMANDS, useCommandInfo, type Command } from "../../../commands/index.ts";
import { Kbd, LinkButton } from "../../../ui/index.ts";
import { TRANSCRIPTION_COMMANDS } from "../commands.ts";
import { transcription } from "../store.ts";
import { formatTranscriptLineTime } from "./transcriptLines.ts";
import { useFocusedTranscriptLineId } from "./useFocusedTranscriptLineId.ts";
import styles from "./TranscriptKeyBar.module.css";

/** The key of a command as printed on the person's keyboard, from the register (so ⌘ and a changed key are right). */
function CommandKey(props: { command: Command }) {
  const { keyParts } = useCommandInfo(props.command);
  return keyParts ? <Kbd keys={keyParts} /> : null;
}

/**
 * The bar of keys below the row for new lines: the keys one needs while transcribing (Esc plays and pauses, F8 and F9
 * skip, a speaker label typed in front sets who speaks), or, while a line is edited, which line that is and its keys
 * (“Zeit hierher”, “hier teilen”, “fertig”), or, while a closed line has the focus, how its time mark is
 * corrected. At the right end “Alle Tasten” opens the sheet with every key. The keys
 * come from the command register, not from fixed texts. Where the bar is too narrow for all hints, the last ones are
 * left out whole; “Alle Tasten” always stays.
 *
 * @param props.transcriptLines The lines of the open recording; the bar names the time of the edited one.
 */
export function TranscriptKeyBar(props: { source: SourceView; transcriptLines: readonly TranscriptLineView[] }) {
  const { t } = useLingui();
  const editedTranscriptLineId = transcription.useValue((state) => state.editedTranscriptLineId);
  const editedTranscriptLine = props.transcriptLines.find(
    (transcriptLine) => transcriptLine.id === editedTranscriptLineId,
  );
  const focusedTranscriptLineId = useFocusedTranscriptLineId();
  const focusedTranscriptLine = props.transcriptLines.find(
    (transcriptLine) => transcriptLine.id === focusedTranscriptLineId,
  );
  const allKeys = useCommandInfo(HELP_COMMANDS.keys);
  return (
    <div className={styles.transcriptKeyBar}>
      <div className={styles.keys}>
        {editedTranscriptLine ? (
          <EditedTranscriptLineKeys
            transcriptLineTime={formatTranscriptLineTime(props.source, editedTranscriptLine.atMediaMs)}
          />
        ) : focusedTranscriptLine && props.source.file !== "missing" ? (
          <ClosedTranscriptLineKeys
            transcriptLineTime={formatTranscriptLineTime(props.source, focusedTranscriptLine.atMediaMs)}
          />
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
            <span>
              <Trans comment="Key bar below the transcript, behind “B1: vorweg tippen setzt, wer spricht”: a colon and a space alone, typed in front of a sentence, empty the speaker field, for a noise say">
                <Kbd>:</Kbd> allein: niemand spricht
              </Trans>
            </span>
          </>
        )}
      </div>
      <LinkButton className={styles.allKeys} onClick={allKeys.run} aria-keyshortcuts={allKeys.ariaKeys}>
        {allKeys.label} {allKeys.keyParts && <Kbd keys={allKeys.keyParts} />}
      </LinkButton>
    </div>
  );
}

/** What the key bar shows while a closed line has the focus: which line, and how to correct one time mark after another. */
function ClosedTranscriptLineKeys(props: { transcriptLineTime: string }) {
  const { t } = useLingui();
  const { transcriptLineTime } = props;
  return (
    <>
      <b>
        {t({
          comment:
            "Key bar below the transcript while a transcript line has the keyboard focus but is not being edited; {transcriptLineTime}: the line's time, such as 10:40:25",
          message: `Zeile ${transcriptLineTime}`,
        })}
      </b>
      <span>
        <CommandKey command={TRANSCRIPTION_COMMANDS.setTranscriptLineTimeToPosition} />{" "}
        {t({
          comment:
            "Key bar below the transcript, behind the key that sets the time mark of the line in focus to the point heard and moves the focus on to the next line",
          message: "Zeit hierher, dann nächste Zeile",
        })}
      </span>
      <span>
        <CommandKey command={TRANSCRIPTION_COMMANDS.togglePlayback} />{" "}
        {t({
          comment: "Key bar below the transcript, behind the key Esc: what it does while transcribing",
          message: "Abspielen, Anhalten",
        })}
      </span>
    </>
  );
}

/** What the key bar shows while a line is edited: which line, and the keys that act on it. */
function EditedTranscriptLineKeys(props: { transcriptLineTime: string }) {
  const { t } = useLingui();
  const { transcriptLineTime } = props;
  return (
    <>
      <b>
        {t({
          comment:
            "Key bar below the transcript while a transcript line is being edited; {transcriptLineTime}: the line's time, such as 10:40:25",
          message: `Zeile ${transcriptLineTime} in Arbeit`,
        })}
      </b>
      <span>
        <CommandKey command={TRANSCRIPTION_COMMANDS.setTranscriptLineTimeToPosition} />{" "}
        {t({
          comment:
            "Key bar below the transcript, behind the key that sets the edited line's time mark to the point heard",
          message: "Zeit hierher",
        })}
      </span>
      <span>
        <CommandKey command={TRANSCRIPTION_COMMANDS.splitTranscriptLine} />{" "}
        {t({
          comment: "Key bar below the transcript, behind the key that splits the edited line at the text cursor",
          message: "hier teilen",
        })}
      </span>
      <span>
        <CommandKey command={TRANSCRIPTION_COMMANDS.finishTranscriptLineEdit} />{" "}
        {t({
          comment:
            "Key bar below the transcript, behind the key Esc while a line is edited: stores the line and ends editing",
          message: "fertig",
        })}
      </span>
    </>
  );
}
