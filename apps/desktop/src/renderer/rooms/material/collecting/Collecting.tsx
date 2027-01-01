import { Plural, Trans, useLingui } from "@lingui/react/macro";
import { formatBytes } from "../../../i18n/index.ts";
import type { Collecting as CollectingRun } from "../../../../shared/api/index.ts";
import { Button, getSharedTooltipProps, Progress, Sheet } from "../../../ui/index.ts";
import { getReadingFraction } from "../model/index.ts";
import { getNameInPath } from "../../../model/index.ts";
import { formatTallyList } from "./collectText.ts";
import styles from "./Collecting.module.css";

/**
 * The collecting run in the room “Material”: first Feldspur searches for files (the count grows), then it reads
 * each one. Says how many files are read and which one is being read, shows a bar that follows the bytes read (the
 * checksums of large videos decide the duration), counts what was found per kind so far, and offers “Abbrechen”.
 * Nothing reaches the session before everything is read, so cancelling takes nothing over; the files themselves are
 * never touched, and the text says so.
 *
 * @param props.onCancel Asks to stop; the button rests while the main process winds down.
 */
export function Collecting(props: { collectingRun: CollectingRun; onCancel: () => void }) {
  const { i18n, t } = useLingui();
  const { progress, cancelling } = props.collectingRun;
  const readingProgress = progress?.phase === "reading" ? progress : null;
  const foundKindsText =
    readingProgress && readingProgress.done > 0 ? formatTallyList(readingProgress.found, i18n) : "";
  return (
    <Sheet className={styles.collecting}>
      <div className={styles.statusLine}>
        <p className={styles.statusSentence}>
          <strong>
            <CollectingHeadline collectingRun={props.collectingRun} />
          </strong>{" "}
          {readingProgress && !cancelling && <ReadingDetail progress={readingProgress} />}
        </p>
        <Button size="sm" disabled={cancelling} onClick={props.onCancel}>
          <Trans comment="Button: stops the collecting run; nothing is taken over">Abbrechen</Trans>
        </Button>
      </div>
      <Progress label={t`Einsammeln`} value={getReadingFraction(progress)} />
      <p className={styles.readSoFar}>
        {foundKindsText && (
          <Trans comment="While collecting; {foundKindsText}: what was read so far, such as “2 Videos und 14 Fotos”">
            Bisher gelesen: {foundKindsText}.
          </Trans>
        )}{" "}
        <Trans comment="While collecting: what “Abbrechen” means. It takes nothing over; the files on the disk are not touched">
          Erst wenn alles gelesen ist, kommt es in den Einsatz, auf einmal. Brichst du ab, übernimmt Feldspur nichts.
          Die Dateien bleiben, wo sie sind.
        </Trans>
      </p>
    </Sheet>
  );
}

/** The sentence that says what Feldspur is doing right now. */
function CollectingHeadline(props: { collectingRun: CollectingRun }) {
  const { progress, cancelling } = props.collectingRun;
  if (cancelling) return <Trans comment="While collecting, after “Abbrechen”">Feldspur bricht ab.</Trans>;
  const fileCount = progress?.total ?? 0;
  if (progress?.phase !== "reading") {
    return fileCount > 0 ? (
      <Plural
        comment="While collecting, first step: files are being searched for in the chosen folders; the count grows"
        value={fileCount}
        one="Feldspur sucht Dateien: eine gefunden."
        other="Feldspur sucht Dateien: # gefunden."
      />
    ) : (
      <Trans comment="While collecting, first step, before anything was found">Feldspur sucht Dateien.</Trans>
    );
  }
  return (
    <Plural
      comment="While collecting, second step: every file is read (kind, length, time of day, checksum)"
      value={fileCount}
      one="Feldspur sammelt eine Datei ein."
      other="Feldspur sammelt # Dateien ein."
    />
  );
}

/** How far reading is: files, bytes, the file in hand and what an earlier, cancelled attempt already had read. */
function ReadingDetail(props: { progress: NonNullable<CollectingRun["progress"]> }) {
  const { i18n } = useLingui();
  const { done: readCount, total: fileCount, bytesDone, bytesTotal, path, reused: reusedCount } = props.progress;
  const [readSize, totalSize] = [formatBytes(bytesDone, i18n.locale), formatBytes(bytesTotal, i18n.locale)];
  const fileName = getNameInPath(path);
  return (
    <small className={styles.readingDetail}>
      <Trans comment="While collecting; {readCount}, {fileCount}: counts of files; {readSize}, {totalSize}: sizes such as “1,2 GB”">
        {readCount} von {fileCount} · {readSize} von {totalSize}
      </Trans>
      {fileName && (
        <>
          {" · "}
          <Trans comment="While collecting; {fileName}: name of the file being read right now">
            gerade{" "}
            <code className={styles.fileInHand} {...getSharedTooltipProps(path)}>
              {fileName}
            </code>
          </Trans>
        </>
      )}
      {reusedCount > 0 && (
        <>
          {" · "}
          <Plural
            comment="While collecting: files that an earlier, cancelled attempt had read already"
            value={reusedCount}
            one="eine schon beim letzten Versuch gelesen"
            other="# schon beim letzten Versuch gelesen"
          />
        </>
      )}
    </small>
  );
}
