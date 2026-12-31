import type { SourceKind } from "@feldspur/core";
import { toPlainTimeString } from "@feldspur/core/time";
import { useLingui } from "@lingui/react/macro";
import { Link } from "@tanstack/react-router";
import { memo, type ReactNode } from "react";
import type { SourceView } from "../../../../shared/api.ts";
import { RecordingPointTime } from "../subject/RecordingPointTime.tsx";
import { transcription } from "../store.ts";
import { formatTranscriptLineTime } from "./transcriptLines.ts";
import type { ExternalTranscriptItem } from "./externalTranscriptItems.ts";
import styles from "./ExternalTranscriptItemRow.module.css";

/** Properties of `ExternalTranscriptItemRow`. */
export interface ExternalTranscriptItemRowProps {
  sessionId: string;
  /** The open recording, at whose point the item stands. */
  source: SourceView;
  externalTranscriptItem: ExternalTranscriptItem;
}

/**
 * A row of the list of lines for something of another track (“Andere Spuren”), set between the recording's own lines
 * and drawn muted: another recording that begins, a line of it, a photo, or a diary entry, with its time, the short
 * label of where it comes from in the place of the speaker, and its text. It cannot be changed here; it leads to where
 * it comes from: the other recording at its start or at that line, the diary entry in the diary transcription sheet,
 * the photo on the photo subject sheet. The target offers the way back.
 */
export const ExternalTranscriptItemRow = memo(function ExternalTranscriptItemRow(
  props: ExternalTranscriptItemRowProps,
) {
  const { externalTranscriptItem, source, sessionId } = props;
  if (externalTranscriptItem.kind === "photo")
    return (
      <PhotoRow
        sessionId={sessionId}
        source={source}
        photo={externalTranscriptItem.source}
        atMediaMs={externalTranscriptItem.atMediaMs}
      />
    );
  if (externalTranscriptItem.kind === "diaryEntry")
    return <DiaryEntryRow sessionId={sessionId} source={source} externalTranscriptItem={externalTranscriptItem} />;
  if (externalTranscriptItem.kind === "recordingStart")
    return (
      <RecordingStartRow
        sessionId={sessionId}
        source={source}
        startingSource={externalTranscriptItem.source}
        atMediaMs={externalTranscriptItem.atMediaMs}
      />
    );
  const { transcriptLine } = externalTranscriptItem;
  return (
    <li className={styles.externalTranscriptItemRow}>
      <Link
        className={styles.link}
        to="/session/$sessionId/$room"
        params={{ sessionId, room: "transcription" }}
        search={{ source: externalTranscriptItem.source.id, at: transcriptLine.atMediaMs }}
        onClick={() => {
          rememberJumpOrigin(source);
          transcription.send({
            type: "showHighlight",
            highlight: { kind: "transcriptLine", transcriptLineId: transcriptLine.id },
          });
        }}
      >
        <ExternalTranscriptItemCells
          time={
            <RecordingPointTime source={source}>
              {formatTranscriptLineTime(source, externalTranscriptItem.atMediaMs)}
            </RecordingPointTime>
          }
          label={externalTranscriptItem.source.label}
          sourceKind={externalTranscriptItem.source.sourceKind}
          text={transcriptLine.speaker ? `${transcriptLine.speaker}: ${transcriptLine.text}` : transcriptLine.text}
        />
      </Link>
    </li>
  );
}, isSameExternalTranscriptItemRow);

/** Another recording that begins while the open one runs: its time and label; a click opens it at its start. */
function RecordingStartRow(props: {
  sessionId: string;
  source: SourceView;
  startingSource: SourceView;
  atMediaMs: number;
}) {
  const { t } = useLingui();
  const { startingSource } = props;
  return (
    <li className={styles.externalTranscriptItemRow}>
      <Link
        className={styles.link}
        to="/session/$sessionId/$room"
        params={{ sessionId: props.sessionId, room: "transcription" }}
        search={{ source: startingSource.id, at: 0 }}
        onClick={() => rememberJumpOrigin(props.source)}
      >
        <ExternalTranscriptItemCells
          time={
            <RecordingPointTime source={props.source}>
              {formatTranscriptLineTime(props.source, props.atMediaMs)}
            </RecordingPointTime>
          }
          label={startingSource.label}
          sourceKind={startingSource.sourceKind}
          text={t({
            comment:
              "Row between the transcript lines at the time another recording (sound or video) begins, behind its short label like V-01, room “Transkription”",
            message: "Aufnahme beginnt",
          })}
        />
      </Link>
    </li>
  );
}

/** What stands in every such row: its time, the short label of where it comes from in that kind's color, its text. */
function ExternalTranscriptItemCells(props: { time: ReactNode; label: string; sourceKind: SourceKind; text: string }) {
  return (
    <>
      {/* plain: only the column; `props.time` brings its own `<time>` if it is a time of day */}
      <span className={styles.time}>{props.time}</span>
      <b className={styles.label} data-kind={props.sourceKind}>
        {props.label}
      </b>
      {/* plain: the last column of the row, whose link says what it leads to */}
      <span className={styles.text}>{props.text}</span>
    </>
  );
}

/** A diary entry noted while the recording runs: the time it was noted, its label, and how its text begins. */
function DiaryEntryRow(props: {
  sessionId: string;
  source: SourceView;
  externalTranscriptItem: Extract<ExternalTranscriptItem, { kind: "diaryEntry" }>;
}) {
  const { t } = useLingui();
  const { diaryEntry } = props.externalTranscriptItem;
  const notedAtPlainDateTimeMs = diaryEntry.lookbackRange?.endPlainDateTimeMs;
  const notedAtPlainTimeString =
    notedAtPlainDateTimeMs === undefined ? null : toPlainTimeString(notedAtPlainDateTimeMs, { smallestUnit: "minute" });
  return (
    <li className={styles.externalTranscriptItemRow}>
      <Link
        className={styles.link}
        to="/session/$sessionId/$room"
        params={{ sessionId: props.sessionId, room: "transcription" }}
        search={{ diaryEntry: diaryEntry.id }}
        onClick={() => rememberJumpOrigin(props.source)}
      >
        <ExternalTranscriptItemCells
          time={
            notedAtPlainTimeString !== null && <time dateTime={notedAtPlainTimeString}>{notedAtPlainTimeString}</time>
          }
          label={diaryEntry.label}
          sourceKind="diary"
          text={
            diaryEntry.shortText ||
            diaryEntry.fullText ||
            t({
              comment:
                "Row between the transcript lines for a diary entry noted at that time that has no text yet, room “Transkription”",
              message: "Tagebucheintrag",
            })
          }
        />
      </Link>
    </li>
  );
}

/**
 * A photo taken while the recording runs: its time, label, and what it shows; a click opens it on the photo subject
 * sheet.
 */
function PhotoRow(props: { sessionId: string; source: SourceView; photo: SourceView; atMediaMs: number }) {
  const { t } = useLingui();
  const { photo } = props;
  const { fileName } = photo;
  return (
    <li className={styles.externalTranscriptItemRow}>
      <Link
        className={styles.link}
        to="/session/$sessionId/$room"
        params={{ sessionId: props.sessionId, room: "transcription" }}
        search={{ source: photo.id }}
        onClick={() => rememberJumpOrigin(props.source)}
      >
        <ExternalTranscriptItemCells
          time={
            <RecordingPointTime source={props.source}>
              {formatTranscriptLineTime(props.source, props.atMediaMs)}
            </RecordingPointTime>
          }
          label={photo.label}
          sourceKind="photo"
          text={
            photo.imageDescription ||
            t({
              comment:
                "Row between the transcript lines for a photo taken at that time that has no description in words, room “Transkription”; {fileName}: the photo's file",
              message: `Foto ${fileName}`,
            })
          }
        />
      </Link>
    </li>
  );
}

/** Offers the way back to the open recording at the place a row leads to (`JumpOriginBar`). */
function rememberJumpOrigin(source: SourceView) {
  return transcription.send({ type: "rememberJumpOrigin", sourceId: source.id });
}

/**
 * Whether two rows show the same thing: the parts of the item are compared, the item itself is built anew each time.
 */
function isSameExternalTranscriptItemRow(
  before: ExternalTranscriptItemRowProps,
  after: ExternalTranscriptItemRowProps,
): boolean {
  const beforeItem = before.externalTranscriptItem;
  const afterItem = after.externalTranscriptItem;
  if (before.sessionId !== after.sessionId || before.source !== after.source) return false;
  if (beforeItem.kind !== afterItem.kind || beforeItem.atMediaMs !== afterItem.atMediaMs) return false;
  if (beforeItem.kind === "diaryEntry")
    return afterItem.kind === "diaryEntry" && beforeItem.diaryEntry === afterItem.diaryEntry;
  if (beforeItem.source !== (afterItem as typeof beforeItem).source) return false;
  return (
    beforeItem.kind !== "externalTranscriptLine" ||
    beforeItem.transcriptLine === (afterItem as typeof beforeItem).transcriptLine
  );
}
