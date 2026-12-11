import { Plural, Trans, useLingui } from "@lingui/react/macro";
import type { OriginalsRun } from "../../platform/index.ts";
import { Progress, Sheet } from "../../ui/index.ts";
import styles from "./OriginalsRunning.module.css";

/**
 * A check or search of the session's originals while it runs, in the room “Material” above the devices: what Feldspur
 * is doing, the file in hand, and a bar. A check counts the files it has read; a search does not know beforehand how
 * many files the folder holds, so its bar only says that it runs. While the folder dialog of a search is open, nothing
 * shows yet. Neither changes an original; a search only links what matches by checksum.
 */
export function OriginalsRunning(props: { run: OriginalsRun }) {
  const { t } = useLingui();
  const { task, progress } = props.run;
  if (task === "search" && !progress) return null;
  const share = task === "check" && progress && progress.total > 0 ? progress.done / progress.total : undefined;
  const fileName = progress?.fileName ?? "";
  return (
    <Sheet className={styles.originalsRunning}>
      <p className={styles.state}>
        <strong>
          <Headline run={props.run} />
        </strong>{" "}
        {fileName && <span className={styles.file}>{fileName}</span>}
      </p>
      <Progress
        label={t({ comment: "Name of the bar while the originals are checked or searched", message: "Originale" })}
        value={share}
      />
      <p className={styles.aside}>
        <Trans>Feldspur liest die Originale nur und verändert keins.</Trans>
      </p>
    </Sheet>
  );
}

/** The sentence that says what Feldspur is doing right now. */
function Headline(props: { run: OriginalsRun }) {
  const { task, progress } = props.run;
  const done = progress?.done ?? 0;
  if (task === "check") {
    const total = progress?.total ?? 0;
    const at = Math.min(done + 1, total);
    return total > 0 ? (
      <Trans comment="While every original is read again; {at}, {total}: counts of files">
        Feldspur prüft die Originale: {at} von {total}.
      </Trans>
    ) : (
      <Trans comment="While every original is read again, before the first report">Feldspur prüft die Originale.</Trans>
    );
  }
  if (progress?.phase === "check") {
    return (
      <Trans comment="While searching a folder, second step: files of the right size are compared by checksum">
        Feldspur vergleicht Prüfsummen.
      </Trans>
    );
  }
  return (
    <Plural
      comment="While searching a folder for originals, first step; the count of files looked at grows"
      value={done}
      one="Feldspur durchsucht den Ordner: # Datei angesehen."
      other="Feldspur durchsucht den Ordner: # Dateien angesehen."
    />
  );
}
