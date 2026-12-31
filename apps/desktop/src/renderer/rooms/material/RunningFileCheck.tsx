/**
 * The progress of a check or search of the session's originals in the room “Material”.
 */
import { Trans, useLingui } from "@lingui/react/macro";
import type { FileCheckRun } from "../../../shared/api/index.ts";
import { FileCheckRunHeadline, Progress, Sheet } from "../../ui/index.ts";
import styles from "./RunningFileCheck.module.css";

/**
 * A check or search of the session's originals while it runs, in the room “Material” above the devices: what Feldspur
 * is doing, the file in hand, and a bar. A check counts the files it has read; a search does not know beforehand how
 * many files the folder holds, so its bar only says that it runs. Neither changes an original; a search only links
 * what matches by checksum.
 */
export function RunningFileCheck(props: { activeRun: FileCheckRun }) {
  const { t } = useLingui();
  const { task, progress } = props.activeRun;
  const checkedFraction =
    task === "checking" && progress && progress.total > 0 ? progress.done / progress.total : undefined;
  const fileName = progress?.fileName ?? "";
  return (
    <Sheet className={styles.runningFileCheck}>
      <p className={styles.statusLine}>
        <strong>
          <FileCheckRunHeadline activeRun={props.activeRun} />
        </strong>{" "}
        {fileName && <code className={styles.fileInHand}>{fileName}</code>}
      </p>
      <Progress
        label={t({ comment: "Name of the bar while the originals are checked or searched", message: "Originale" })}
        value={checkedFraction}
      />
      <p className={styles.readOnlyNote}>
        <Trans>Feldspur liest die Originale nur und verändert keins.</Trans>
      </p>
    </Sheet>
  );
}
