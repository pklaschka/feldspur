import { msg } from "@lingui/core/macro";
import { Trans, useLingui } from "@lingui/react/macro";
import type { PlannedExportFile } from "../../../../shared/api.ts";
import { formatBytes, formatLabelList } from "../../../i18n/index.ts";
import { EXPORT_FILE_ROWS } from "../exportFileRows.ts";
import styles from "./DeletedFilesNote.module.css";

/** The copies of the originals as the sentence on what is deleted names them: never the originals themselves. */
const COPIES_OF_ORIGINALS_TEXT = msg({
  comment: "Room “Ausgabe”, in the list of what the next export deletes from the folder",
  message: "Kopien der Originale und der Projektdatei",
});

/**
 * What the next export deletes from the folder because its tick is gone, with its size, above the button that does it;
 * nothing while it deletes nothing.
 */
export function DeletedFilesNote(props: { plannedExportFiles: readonly PlannedExportFile[] }) {
  const { i18n, t } = useLingui();
  const deletedFiles = props.plannedExportFiles.filter(({ nextAction }) => nextAction === "remove");
  if (deletedFiles.length === 0) return null;
  const deletedFileList = formatLabelList(
    deletedFiles.map(({ kind }) => t(kind === "originals" ? COPIES_OF_ORIGINALS_TEXT : EXPORT_FILE_ROWS[kind].name)),
    i18n.locale,
  );
  const deletedSize = formatBytes(
    deletedFiles.reduce((byteSum, { sizeBytes }) => byteSum + (sizeBytes ?? 0), 0),
    i18n.locale,
  );
  return (
    <p className={styles.deletedFilesNote}>
      <Trans comment="Room “Ausgabe”, above “Erneut ausgeben”: files of the last export whose tick was taken away; {deletedFileList}: names of files like “Montagevideo und Viewer”; {deletedSize}: like “2,1 GB”">
        Die nächste Ausgabe löscht die Dateien aus dem Ordner, die kein Häkchen mehr haben: {deletedFileList} (
        {deletedSize}).
      </Trans>
    </p>
  );
}
