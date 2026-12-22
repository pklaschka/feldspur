import { plural } from "@lingui/core/macro";
import { Plural, useLingui } from "@lingui/react/macro";
import { useId } from "react";
import type { SessionView } from "../../../../shared/api.ts";
import { Badge, cx, Icon, LinkButton } from "../../../ui/index.ts";
import { transcription } from "../store.ts";
import {
  countRecordingsWithoutTranscriptLines,
  filterRecordingListItems,
  getRecordingListItems,
  type RecordingListItem,
} from "./items.ts";
import { KindMark } from "./KindMark.tsx";
import { ListRowLink } from "./ListRowLink.tsx";
import { ListSectionHeader } from "./ListSectionHeader.tsx";
import styles from "./RecordingSection.module.css";

/** A file's name without its extension, as the rows show it (“C0002” for “C0002.MP4”). */
const getFileNameWithoutExtension = (fileName: string) => fileName.replace(/\.[^.]+$/, "");

/**
 * The section “Aufnahmen” of the list on the left of the room “Transkription”: one row per sound or video recording
 * with the state of its lines (“360 Zeilen”, “14”, “noch nichts”, “Original fehlt”), and in the heading the switch
 * “2 noch ohne Zeilen”, which narrows the rows to recordings without lines (then “Alle zeigen”). Nothing for a
 * session without recordings.
 *
 * @param props.openSourceId Id of the recording the room shows; `null` while it shows something else.
 */
export function RecordingSection(props: { sessionView: SessionView; openSourceId: string | null }) {
  const { t } = useLingui();
  const headingId = useId();
  const isShowingRecordingsWithoutTranscriptLinesOnly = transcription.useValue(
    (state) => state.isShowingRecordingsWithoutTranscriptLinesOnly,
  );
  const recordingListItems = getRecordingListItems(props.sessionView);
  if (recordingListItems.length === 0) return null;
  const withoutTranscriptLinesCount = countRecordingsWithoutTranscriptLines(recordingListItems);
  const shownRecordingListItems = filterRecordingListItems(
    recordingListItems,
    isShowingRecordingsWithoutTranscriptLinesOnly,
    props.openSourceId,
  );
  return (
    <section className={styles.recordingSection} aria-labelledby={headingId}>
      <ListSectionHeader
        id={headingId}
        title={t({ comment: "Heading in the list of the room “Transkription”", message: "Aufnahmen" })}
      >
        {(withoutTranscriptLinesCount > 0 || isShowingRecordingsWithoutTranscriptLinesOnly) && (
          <WithoutTranscriptLinesSwitch
            withoutTranscriptLinesCount={withoutTranscriptLinesCount}
            isOn={isShowingRecordingsWithoutTranscriptLinesOnly}
          />
        )}
      </ListSectionHeader>
      {shownRecordingListItems.map((recordingListItem) => (
        <ListRowLink
          key={recordingListItem.source.id}
          to="/session/$sessionId/$room"
          params={{ sessionId: props.sessionView.session.id, room: "transcription" }}
          search={{ source: recordingListItem.source.id }}
          isOpen={recordingListItem.source.id === props.openSourceId}
        >
          <KindMark kind={recordingListItem.source.kind} />
          <b className={styles.label} data-kind={recordingListItem.source.kind}>
            {recordingListItem.source.label}
          </b>
          <span className={styles.name} title={recordingListItem.source.fileName}>
            {getFileNameWithoutExtension(recordingListItem.source.fileName)}
          </span>
          <RecordingState recordingListItem={recordingListItem} />
        </ListRowLink>
      ))}
    </section>
  );
}

/**
 * The switch in the heading of “Aufnahmen”: “2 noch ohne Zeilen” narrows the rows to recordings without lines; while
 * it is on (`aria-pressed`) it reads “Alle zeigen”.
 */
function WithoutTranscriptLinesSwitch(props: { withoutTranscriptLinesCount: number; isOn: boolean }) {
  const { t } = useLingui();
  const { withoutTranscriptLinesCount } = props;
  return (
    <LinkButton
      aria-pressed={props.isOn}
      title={t({
        comment: "Tooltip of the switch “2 noch ohne Zeilen” above the recordings in the room “Transkription”",
        message: "Nur Aufnahmen ohne Zeilen zeigen",
      })}
      onClick={() => transcription.send({ type: "toggleRecordingsWithoutLinesOnly" })}
    >
      {props.isOn ? (
        t({
          comment:
            "Switch above the recordings in the room “Transkription” while only recordings without lines are shown: shows all again",
          message: "Alle zeigen",
        })
      ) : (
        <Plural
          comment="Switch above the recordings in the room “Transkription”; #: how many recordings have no transcript line yet. Pressing it shows only those"
          value={withoutTranscriptLinesCount}
          one="# noch ohne Zeilen"
          other="# noch ohne Zeilen"
        />
      )}
    </LinkButton>
  );
}

/**
 * What a recording's row says at its right end: “Original fehlt” for a missing file, otherwise the number of lines
 * (“360 Zeilen” on the first row with lines, the bare number after it, read out and in the tooltip always with the
 * word) or “noch nichts”; behind it a dot while imported lines are unread and a mark while notes are open.
 */
function RecordingState({ recordingListItem }: { recordingListItem: RecordingListItem }) {
  const { t, i18n } = useLingui();
  const { transcriptLineCount, unreadImportTranscriptLineCount, openNoteCount } = recordingListItem;
  if (recordingListItem.isOriginalMissing)
    return (
      <Badge tone="bad" className={styles.state}>
        {t({
          comment:
            "Badge on a recording in the list of the room “Transkription”: its original file is not at its place",
          message: "Original fehlt",
        })}
      </Badge>
    );
  const transcriptLineCountText = t({
    comment:
      "State of a recording in the list of the room “Transkription”; {transcriptLineCount}: how many transcript lines it has",
    message: plural(transcriptLineCount, { one: "# Zeile", other: "# Zeilen" }),
  });
  return (
    <span className={styles.state}>
      {transcriptLineCount === 0 ? (
        t({
          comment: "State of a recording in the list of the room “Transkription” that has no transcript line yet",
          message: "noch nichts",
        })
      ) : recordingListItem.hasTranscriptLineWord ? (
        transcriptLineCountText
      ) : (
        <span title={transcriptLineCountText}>
          <span aria-hidden="true">{i18n.number(transcriptLineCount)}</span>
          <span data-visually-hidden>{transcriptLineCountText}</span>
        </span>
      )}
      {unreadImportTranscriptLineCount > 0 && (
        <StateMark
          look="unreadImport"
          text={t({
            comment:
              "Tooltip of the dot behind a recording's state in the list of the room “Transkription”; {unreadImportTranscriptLineCount}: how many of its imported transcript lines were not read yet",
            message: plural(unreadImportTranscriptLineCount, {
              one: "# importierte Zeile noch nicht gelesen",
              other: "# importierte Zeilen noch nicht gelesen",
            }),
          })}
        />
      )}
      {openNoteCount > 0 && (
        <StateMark
          look="openNote"
          text={t({
            comment:
              "Tooltip of the mark behind a recording's state in the list of the room “Transkription”; {openNoteCount}: how many work notes on the file are not ticked off",
            message: plural(openNoteCount, { one: "# offene Notiz", other: "# offene Notizen" }),
          })}
        />
      )}
    </span>
  );
}

/** The small marks behind a recording's state, each with its class in `RecordingSection.module.css`. */
const STATE_MARK_LOOKS = {
  /** A dot in the accent colour: imported lines are not read yet. */
  unreadImport: styles.unreadImport,
  /** A small pen: notes on the file are open. */
  openNote: styles.openNote,
} as const satisfies Record<string, string>;

/** A small mark behind a recording's state; its meaning is its tooltip and is read out. */
function StateMark(props: { look: keyof typeof STATE_MARK_LOOKS; text: string }) {
  return (
    <span className={cx(styles.stateMark, STATE_MARK_LOOKS[props.look])} title={props.text}>
      {props.look === "openNote" && <Icon name="pen" />}
      <span data-visually-hidden>{props.text}</span>
    </span>
  );
}
