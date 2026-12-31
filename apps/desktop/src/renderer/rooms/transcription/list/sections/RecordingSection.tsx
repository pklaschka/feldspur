import { msg, plural } from "@lingui/core/macro";
import { Plural, useLingui } from "@lingui/react/macro";
import type { MessageDescriptor } from "@lingui/core";
import { useId } from "react";
import type { SessionView } from "../../../../../shared/api/index.ts";
import {
  Badge,
  cx,
  getDescriptionProps,
  getSharedTooltipProps,
  Icon,
  LinkButton,
  MiddleTruncatedText,
  Select,
} from "../../../../ui/index.ts";
import { transcription, transcriptionSettings } from "../../store.ts";
import { isRecordingListOrder, RECORDING_LIST_ORDERS, type RecordingListOrder } from "../../transcriptionSettings.ts";
import { getTableKeys } from "../../tableKeys.ts";
import {
  countRecordingsWithoutTranscriptLines,
  filterRecordingListItems,
  getRecordingListItems,
  type RecordingListItem,
} from "./transcriptionListItems.ts";
import { SourceKindMark } from "./SourceKindMark.tsx";
import { ListRowLink } from "../ListRowLink.tsx";
import { ListSectionHeader } from "./ListSectionHeader.tsx";
import { getFileNameWithoutExtension } from "../../../../model/index.ts";
import styles from "./RecordingSection.module.css";

/** The small marks behind a recording's state, each with its class in `RecordingSection.module.css`. */
const STATE_MARK_LOOKS = {
  /** A dot in the accent color: imported lines are not read yet. */
  unreadImport: styles.unreadImport,
  /** A small pen: notes on the file are open. */
  openNote: styles.openNote,
} as const satisfies Record<string, string>;

/** How each order of the recordings is called in the choice “Reihenfolge” under the heading “Aufnahmen”. */
const RECORDING_LIST_ORDER_TEXT = {
  byTime: msg({
    comment:
      "Choice of the order of the recordings in the list of the room “Transkription”, after the label “Reihenfolge”: by the time each recording begins",
    message: "nach Zeit",
  }),
  byLabel: msg({
    comment:
      "Choice of the order of the recordings in the list of the room “Transkription”, after the label “Reihenfolge”: by the short label of each recording, like A-01, V-02",
    message: "nach Kürzel",
  }),
} as const satisfies Record<RecordingListOrder, MessageDescriptor>;

/** From how many recordings on the list offers to choose their order: one alone has none. */
const MIN_RECORDING_COUNT_FOR_ORDER_CHOICE = 2;

/**
 * The section “Aufnahmen” of the list on the left of the room “Transkription”: one row per sound or video recording
 * with the state of its lines (“360 Zeilen”, “14”, “noch nichts”, “Original fehlt”), and in the heading the switch
 * “2 noch ohne Zeilen”, which narrows the rows to recordings without lines (then “Alle zeigen”). Below the heading
 * “Reihenfolge” chooses whether the rows stand by time or by short label; the choice is kept on this machine. A
 * file name that does not fit is cut in its middle, and the whole name stands in the row's tooltip. Nothing for a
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
  const recordingListOrder = transcriptionSettings.useValue((settings) => settings.recordingListOrder);
  const recordingListItems = getRecordingListItems(props.sessionView, recordingListOrder);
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
      {recordingListItems.length >= MIN_RECORDING_COUNT_FOR_ORDER_CHOICE && (
        <RecordingListOrderChoice recordingListOrder={recordingListOrder} />
      )}
      {shownRecordingListItems.map((recordingListItem) => (
        <RecordingRow
          key={recordingListItem.source.id}
          sessionId={props.sessionView.session.id}
          recordingListItem={recordingListItem}
          isOpen={recordingListItem.source.id === props.openSourceId}
        />
      ))}
    </section>
  );
}

/**
 * “Reihenfolge” under the heading “Aufnahmen”: whether the recordings stand by time (the default) or by their short
 * label. The choice is one of the room's settings and holds across sessions and restarts.
 */
function RecordingListOrderChoice(props: { recordingListOrder: RecordingListOrder }) {
  const { t } = useLingui();
  const selectId = useId();
  return (
    <p className={styles.recordingListOrderChoice}>
      <label htmlFor={selectId}>
        {t({
          comment:
            "Label of the choice under the heading “Aufnahmen” in the list of the room “Transkription”: in which order the recordings stand; the choice follows, “nach Zeit” or “nach Kürzel”",
          message: "Reihenfolge",
        })}
      </label>
      <Select
        id={selectId}
        className={styles.recordingListOrderSelect}
        value={props.recordingListOrder}
        onChange={(event) => {
          const chosenRecordingListOrder = event.target.value;
          if (isRecordingListOrder(chosenRecordingListOrder))
            transcriptionSettings.send({ type: "setRecordingListOrder", recordingListOrder: chosenRecordingListOrder });
        }}
      >
        {getTableKeys(RECORDING_LIST_ORDERS).map((offeredRecordingListOrder) => (
          <option key={offeredRecordingListOrder} value={offeredRecordingListOrder}>
            {t(RECORDING_LIST_ORDER_TEXT[offeredRecordingListOrder])}
          </option>
        ))}
      </Select>
    </p>
  );
}

/**
 * The row of one recording, a link that opens it: mark of its kind, short label, file name without its extension (cut
 * in the middle where it does not fit) and state. The whole file name stands in the row's tooltip, which the keyboard
 * reaches too.
 */
function RecordingRow(props: { sessionId: string; recordingListItem: RecordingListItem; isOpen: boolean }) {
  const { source } = props.recordingListItem;
  return (
    <ListRowLink
      to="/session/$sessionId/$room"
      params={{ sessionId: props.sessionId, room: "transcription" }}
      search={{ source: source.id }}
      isOpen={props.isOpen}
      {...getSharedTooltipProps(source.fileName)}
    >
      <SourceKindMark sourceKind={source.sourceKind} />
      <b className={styles.label} data-kind={source.sourceKind}>
        {source.label}
      </b>
      <MiddleTruncatedText className={styles.name} text={getFileNameWithoutExtension(source.fileName)} isFileName />
      <RecordingState recordingListItem={props.recordingListItem} />
    </ListRowLink>
  );
}

/**
 * The switch in the heading of “Aufnahmen”: “2 noch ohne Zeilen” narrows the rows to recordings without lines; while
 * it is on (`aria-pressed`) it reads “Alle zeigen”.
 */
function WithoutTranscriptLinesSwitch(props: { withoutTranscriptLinesCount: number; isOn: boolean }) {
  const { t } = useLingui();
  const { withoutTranscriptLinesCount } = props;
  const tooltip = t({
    comment: "Tooltip of the switch “2 noch ohne Zeilen” above the recordings in the room “Transkription”",
    message: "Nur Aufnahmen ohne Zeilen zeigen",
  });
  return (
    <LinkButton
      aria-pressed={props.isOn}
      {...getDescriptionProps(tooltip)}
      {...getSharedTooltipProps(tooltip)}
      onClick={() => transcription.send({ type: "toggleRecordingsWithoutTranscriptLinesOnly" })}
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
  const { t } = useLingui();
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
  return (
    <small className={styles.state}>
      {transcriptLineCount === 0 ? (
        t({
          comment: "State of a recording in the list of the room “Transkription” that has no transcript line yet",
          message: "noch nichts",
        })
      ) : (
        <TranscriptLineCount
          transcriptLineCount={transcriptLineCount}
          hasTranscriptLineWord={recordingListItem.hasTranscriptLineWord}
        />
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
    </small>
  );
}

/** The number of a recording's lines, with the word or bare; the bare number has it in words as its tooltip. */
function TranscriptLineCount(props: { transcriptLineCount: number; hasTranscriptLineWord: boolean }) {
  const { t, i18n } = useLingui();
  const { transcriptLineCount } = props;
  const transcriptLineCountText = t({
    comment:
      "State of a recording in the list of the room “Transkription”; {transcriptLineCount}: how many transcript lines it has",
    message: plural(transcriptLineCount, { one: "# Zeile", other: "# Zeilen" }),
  });
  if (props.hasTranscriptLineWord)
    return (
      <data value={transcriptLineCount} className={styles.transcriptLineCount}>
        {transcriptLineCountText}
      </data>
    );
  return (
    <data
      value={transcriptLineCount}
      className={styles.transcriptLineCount}
      {...getSharedTooltipProps(transcriptLineCountText)}
    >
      <span aria-hidden="true">{i18n.number(transcriptLineCount)}</span>
      <span data-visually-hidden>{transcriptLineCountText}</span>
    </data>
  );
}

/** A small mark behind a recording's state; its meaning is its tooltip and is read out. */
function StateMark(props: { look: keyof typeof STATE_MARK_LOOKS; text: string }) {
  return (
    <span className={cx(styles.stateMark, STATE_MARK_LOOKS[props.look])} {...getSharedTooltipProps(props.text)}>
      {props.look === "openNote" && <Icon name="pen" />}
      <span data-visually-hidden>{props.text}</span>
    </span>
  );
}
