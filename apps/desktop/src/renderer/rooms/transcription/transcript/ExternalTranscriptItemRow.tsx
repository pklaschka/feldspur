import { toPlainTimeString } from "@feldspur/core/time";
import { useLingui } from "@lingui/react/macro";
import { Link } from "@tanstack/react-router";
import { memo, useState } from "react";
import type { SourceView } from "../../../../shared/api.ts";
import { useMediaAddress } from "../../../platform/index.ts";
import { Lightbox } from "../../../ui/index.ts";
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

/**
 * A row of the list of lines for something of another track (“Andere Spuren”), set between the recording's own lines
 * and drawn muted: a line of a recording running at the same time, a photo, or a diary entry, with its time, the short
 * label of where it comes from in the place of the speaker, and its text. It cannot be changed here; it leads to where
 * it comes from: the other recording at that line, the diary entry in the diary transcription sheet, the photo shown
 * large.
 */
export const ExternalTranscriptItemRow = memo(function ExternalTranscriptItemRow(
  props: ExternalTranscriptItemRowProps,
) {
  const { externalTranscriptItem, source, sessionId } = props;
  if (externalTranscriptItem.kind === "photo")
    return (
      <PhotoRow source={source} photo={externalTranscriptItem.source} atMediaMs={externalTranscriptItem.atMediaMs} />
    );
  if (externalTranscriptItem.kind === "diaryEntry")
    return <DiaryEntryRow sessionId={sessionId} externalTranscriptItem={externalTranscriptItem} />;
  const { transcriptLine } = externalTranscriptItem;
  return (
    <li className={styles.externalTranscriptItemRow}>
      <Link
        className={styles.link}
        to="/session/$sessionId/$room"
        params={{ sessionId, room: "transcription" }}
        search={{ source: externalTranscriptItem.source.id, at: transcriptLine.atMediaMs }}
      >
        <span className={styles.time}>{formatTranscriptLineTime(source, externalTranscriptItem.atMediaMs)}</span>
        <b className={styles.label} data-kind={externalTranscriptItem.source.kind}>
          {externalTranscriptItem.source.label}
        </b>
        <span className={styles.text}>
          {transcriptLine.speaker ? `${transcriptLine.speaker}: ${transcriptLine.text}` : transcriptLine.text}
        </span>
      </Link>
    </li>
  );
}, isSameExternalTranscriptItemRow);

/** A diary entry noted while the recording runs: the time it was noted, its label, and how its text begins. */
function DiaryEntryRow(props: {
  sessionId: string;
  externalTranscriptItem: Extract<ExternalTranscriptItem, { kind: "diaryEntry" }>;
}) {
  const { t } = useLingui();
  const { diaryEntry } = props.externalTranscriptItem;
  const notedAtPlainDateTimeMs = diaryEntry.lookbackRange?.endPlainDateTimeMs;
  return (
    <li className={styles.externalTranscriptItemRow}>
      <Link
        className={styles.link}
        to="/session/$sessionId/$room"
        params={{ sessionId: props.sessionId, room: "transcription" }}
        search={{ diaryEntry: diaryEntry.id }}
      >
        <span className={styles.time}>
          {notedAtPlainDateTimeMs === undefined
            ? ""
            : toPlainTimeString(notedAtPlainDateTimeMs, { smallestUnit: "minute" })}
        </span>
        <b className={styles.label} data-kind="diary">
          {diaryEntry.label}
        </b>
        <span className={styles.text}>
          {diaryEntry.shortText ||
            diaryEntry.fullText ||
            t({
              comment:
                "Row between the transcript lines for a diary entry noted at that time that has no text yet, room “Transkription”",
              message: "Tagebucheintrag",
            })}
        </span>
      </Link>
    </li>
  );
}

/** A photo taken while the recording runs: its time, label and file name; a click shows it large. */
function PhotoRow(props: { source: SourceView; photo: SourceView; atMediaMs: number }) {
  const { t } = useLingui();
  const { photo } = props;
  const [isShownLarge, setIsShownLarge] = useState(false);
  const getMediaAddress = useMediaAddress();
  const { fileName } = photo;
  return (
    <li className={styles.externalTranscriptItemRow}>
      <button type="button" className={styles.link} onClick={() => setIsShownLarge(true)}>
        <span className={styles.time}>{formatTranscriptLineTime(props.source, props.atMediaMs)}</span>
        <b className={styles.label} data-kind="photo">
          {photo.label}
        </b>
        <span className={styles.text}>
          {t({
            comment:
              "Row between the transcript lines for a photo taken at that time, room “Transkription”; {fileName}: the photo's file",
            message: `Foto ${fileName}`,
          })}
        </span>
      </button>
      <Lightbox
        open={isShownLarge}
        onClose={() => setIsShownLarge(false)}
        title={`${photo.label} ${fileName}`}
        isMagnifiable
      >
        <img src={getMediaAddress(photo.id)} alt="" />
      </Lightbox>
    </li>
  );
}
