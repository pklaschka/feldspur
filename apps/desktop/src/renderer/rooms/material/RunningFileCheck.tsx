import { Plural, Trans, useLingui } from "@lingui/react/macro";
import type { FileCheckRun } from "../../../shared/api.ts";
import { Progress, Sheet } from "../../ui/index.ts";
import styles from "./RunningFileCheck.module.css";

/**
 * A check or search of the session's originals while it runs, in the room “Material” above the devices: what Feldspur
 * is doing, the file in hand, and a bar. A check counts the files it has read; a search does not know beforehand how
 * many files the folder holds, so its bar only says that it runs. Neither changes an original; a search only links what matches by checksum.
 */
export function RunningFileCheck(props: { activeRun: FileCheckRun }) {
  const { t } = useLingui();
  const { task, progress } = props.activeRun;
  const checkedFraction =
    task === "checking" && progress && progress.total > 0 ? progress.done / progress.total : undefined;
  const fileName = progress?.fileName ?? "";
  return (
    <Sheet className={styles.runningFileCheck}>
      <p className={styles.state}>
        <strong>
          <Headline activeRun={props.activeRun} />
        </strong>{" "}
        {fileName && <span className={styles.file}>{fileName}</span>}
      </p>
      <Progress
        label={t({ comment: "Name of the bar while the originals are checked or searched", message: "Originale" })}
        value={checkedFraction}
      />
      <p className={styles.aside}>
        <Trans>Feldspur liest die Originale nur und verändert keins.</Trans>
      </p>
    </Sheet>
  );
}

/** The sentence that says what Feldspur is doing right now. */
function Headline(props: { activeRun: FileCheckRun }) {
  const { task, progress } = props.activeRun;
  const doneCount = progress?.done ?? 0;
  if (task === "checking") {
    const fileCount = progress?.total ?? 0;
    const currentNumber = Math.min(doneCount + 1, fileCount);
    return fileCount > 0 ? (
      <Trans comment="While every original is read again; {currentNumber}: the file in hand, {fileCount}: count of files">
        Feldspur prüft die Originale: {currentNumber} von {fileCount}.
      </Trans>
    ) : (
      <Trans comment="While every original is read again, before the first report">Feldspur prüft die Originale.</Trans>
    );
  }
  if (progress?.phase === "checking") {
    return (
      <Trans comment="While searching a folder, second step: files of the right size are compared by checksum">
        Feldspur vergleicht Prüfsummen.
      </Trans>
    );
  }
  return (
    <Plural
      comment="While searching a folder for originals, first step; the count of files looked at grows"
      value={doneCount}
      one="Feldspur durchsucht den Ordner: # Datei angesehen."
      other="Feldspur durchsucht den Ordner: # Dateien angesehen."
    />
  );
}
