import { Plural, Trans, useLingui } from "@lingui/react/macro";
import type { FolderCheck } from "../../../../shared/api/index.ts";
import { ErrorNote } from "../../../errors/index.ts";
import type { ExportFolderCheckOutcome } from "../../../platform/index.ts";
import { Button, Dialog, Note } from "../../../ui/index.ts";
import { countDeviatingFiles } from "./useExportFolderCheck.ts";
import styles from "./FolderCheckDialog.module.css";

/**
 * The dialog “Ordner geprüft”: the result of a check of an export folder against its checksum list. It names the
 * folder, says whether all files are unchanged (read out as a status) or how many changed and are missing (read out as
 * an alert) with their names, and lists apart what lies in the folder without being in the list. A check that failed
 * as a whole (no checksum list) shows its error instead. Open while there is an outcome; “Schließen” drops it.
 */
export function FolderCheckDialog(props: {
  exportFolderCheckOutcome: ExportFolderCheckOutcome | null;
  onClose: () => void;
}) {
  const { exportFolderCheckOutcome } = props;
  return (
    <Dialog
      className={styles.folderCheckDialog}
      open={exportFolderCheckOutcome !== null}
      onClose={props.onClose}
      title={<Trans comment="Title of the dialog with the result of checking an export folder">Ordner geprüft</Trans>}
      actions={
        <Button data-autofocus variant="primary" onClick={props.onClose}>
          <Trans comment="Dialog “Ordner geprüft”: closes the dialog">Schließen</Trans>
        </Button>
      }
    >
      {exportFolderCheckOutcome?.outcomeKind === "failed" && <ErrorNote error={exportFolderCheckOutcome.error} />}
      {exportFolderCheckOutcome?.outcomeKind === "checked" && (
        <>
          <p className={styles.folderPath}>{exportFolderCheckOutcome.folderCheck.folder}</p>
          <FolderCheckResult folderCheck={exportFolderCheckOutcome.folderCheck} />
        </>
      )}
    </Dialog>
  );
}

/** What a finished check found: all unchanged, or how many changed and are missing, with their names. */
function FolderCheckResult(props: { folderCheck: FolderCheck }) {
  const { t } = useLingui();
  const { folderCheck } = props;
  const [changedCount, missingCount, okCount, listedCount] = [
    folderCheck.changedFileNames.length,
    folderCheck.missingFileNames.length,
    folderCheck.unchangedFileCount,
    folderCheck.listedFileCount,
  ];
  return (
    <>
      {countDeviatingFiles(folderCheck) === 0 ? (
        <Note tone="good" role="status">
          <Plural
            comment="Dialog “Ordner geprüft”: every file of the checksum list is unchanged; #: their number"
            value={listedCount}
            one="Die eine Datei ist unverändert."
            other="Alle # Dateien sind unverändert."
          />
        </Note>
      ) : (
        <Note tone="warn" role="alert">
          <Trans comment="Dialog “Ordner geprüft”: files differ from the checksum list; all three are counts of files, no sentence, so no full stop">
            {changedCount} geändert, <Plural value={missingCount} one="# fehlt" other="# fehlen" />, {okCount}{" "}
            unverändert
          </Trans>
        </Note>
      )}
      <FileNameList
        caption={t({ comment: "Dialog “Ordner geprüft”: caption of the list of changed files", message: "Geändert" })}
        fileNames={folderCheck.changedFileNames}
      />
      <FileNameList
        caption={t({ comment: "Dialog “Ordner geprüft”: caption of the list of missing files", message: "Fehlt" })}
        fileNames={folderCheck.missingFileNames}
      />
      <FileNameList
        isQuiet
        caption={t({
          comment:
            "Dialog “Ordner geprüft”: caption of the list of files in the folder that the checksum list does not name",
          message: "Nicht in der Liste (kein Fehler)",
        })}
        fileNames={folderCheck.unlistedFileNames}
      />
    </>
  );
}

/** A caption with the names of files below it; nothing for an empty list. */
function FileNameList(props: { caption: string; fileNames: readonly string[]; isQuiet?: boolean }) {
  if (props.fileNames.length === 0) return null;
  return (
    <section className={styles.fileNameList} data-quiet={props.isQuiet || undefined}>
      <h2 className={styles.caption}>{props.caption}</h2>
      <ul>
        {props.fileNames.map((fileName) => (
          <li key={fileName}>{fileName}</li>
        ))}
      </ul>
    </section>
  );
}
