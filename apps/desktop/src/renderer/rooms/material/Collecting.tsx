import { Plural, Trans, useLingui } from "@lingui/react/macro";
import { formatBytes } from "../../i18n/index.ts";
import type { Collecting as Running } from "../../../shared/api.ts";
import { Button, Progress, Sheet } from "../../ui/index.ts";
import { getReadingFraction, getFileName } from "./collect.ts";
import { formatTallyList } from "./collectText.ts";
import styles from "./Collecting.module.css";

/**
 * The collecting run in the room “Material”: first Feldspur searches for files (the count grows), then it reads
 * each one. Says how many files are read and which one is being read, shows a bar that follows the bytes read (the
 * checksums of large videos decide the duration), counts what was found per kind so far, and offers “Abbrechen”.
 * Nothing reaches the session before everything is read, so cancelling leaves nothing behind.
 *
 * @param props.onCancel Asks to stop; the button rests while the main process winds down.
 */
export function Collecting(props: { running: Running; onCancel: () => void }) {
  const { i18n, t } = useLingui();
  const { progress, cancelling } = props.running;
  const reading = progress?.phase === "reading" ? progress : null;
  const found = reading && reading.done > 0 ? formatTallyList(reading.found, i18n) : "";
  return (
    <Sheet className={styles.collecting}>
      <div className={styles.line}>
        <p className={styles.state}>
          <strong>
            <Headline running={props.running} />
          </strong>{" "}
          {reading && !cancelling && <Detail progress={reading} />}
        </p>
        <Button size="sm" disabled={cancelling} onClick={props.onCancel}>
          <Trans comment="Button: stops the collecting run; nothing is taken over">Abbrechen</Trans>
        </Button>
      </div>
      <Progress label={t`Einsammeln`} value={getReadingFraction(progress)} />
      <p className={styles.aside}>
        {found && (
          <Trans comment="While collecting; {found}: what was read so far, such as “2 Videos und 14 Fotos”">
            Bisher gelesen: {found}.
          </Trans>
        )}{" "}
        <Trans>Erst wenn alles gelesen ist, kommt es in den Einsatz, auf einmal. Abbrechen hinterlässt nichts.</Trans>
      </p>
    </Sheet>
  );
}

/** The sentence that says what Feldspur is doing right now. */
function Headline(props: { running: Running }) {
  const { progress, cancelling } = props.running;
  if (cancelling) return <Trans comment="While collecting, after “Abbrechen”">Feldspur bricht ab.</Trans>;
  const total = progress?.total ?? 0;
  if (progress?.phase !== "reading") {
    return total > 0 ? (
      <Plural
        comment="While collecting, first step: files are being searched for in the chosen folders; the count grows"
        value={total}
        one="Feldspur sucht Dateien: # gefunden."
        other="Feldspur sucht Dateien: # gefunden."
      />
    ) : (
      <Trans comment="While collecting, first step, before anything was found">Feldspur sucht Dateien.</Trans>
    );
  }
  return (
    <Plural
      comment="While collecting, second step: every file is read (kind, length, time of day, checksum)"
      value={total}
      one="Feldspur sammelt # Datei ein."
      other="Feldspur sammelt # Dateien ein."
    />
  );
}

/** How far reading is: files, bytes, the file in hand and what an earlier, cancelled attempt already had read. */
function Detail(props: { progress: NonNullable<Running["progress"]> }) {
  const { i18n } = useLingui();
  const { done, total, bytesDone, bytesTotal, path, reused } = props.progress;
  const [read, all] = [formatBytes(bytesDone, i18n.locale), formatBytes(bytesTotal, i18n.locale)];
  const file = getFileName(path);
  return (
    <span className={styles.detail}>
      <span>
        <Trans comment="While collecting; {done}, {total}: counts of files; {read}, {all}: sizes such as “1,2 GB”">
          {done} von {total} · {read} von {all}
        </Trans>
      </span>
      {file && (
        <span className={styles.file} title={path}>
          <Trans comment="While collecting; {file}: name of the file being read right now">gerade {file}</Trans>
        </span>
      )}
      {reused > 0 && (
        <span>
          <Plural
            comment="While collecting: files that an earlier, cancelled attempt had read already"
            value={reused}
            one="# schon beim letzten Versuch gelesen"
            other="# schon beim letzten Versuch gelesen"
          />
        </span>
      )}
    </span>
  );
}
