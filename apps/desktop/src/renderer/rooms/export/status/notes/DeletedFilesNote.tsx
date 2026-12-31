import { msg } from "@lingui/core/macro";
import { Trans, useLingui } from "@lingui/react/macro";
import type { PlannedExportFile } from "../../../../../shared/api/index.ts";
import { formatBytes, toIntlLocale } from "../../../../i18n/index.ts";
import { EXPORT_FILE_ROWS } from "../../exportFileList/index.ts";
import styles from "./DeletedFilesNote.module.css";

/** The copies of the originals as the sentence on what is deleted names them: never the originals themselves. */
const COPIES_OF_ORIGINALS_TEXT = msg({
  comment: "Room “Ausgabe”, in the list of what the next export deletes from the folder",
  message: "Kopien der Originale und der Projektdatei",
});

/**
 * What the next export deletes from the folder because its tick is gone, each kind of file by name and their size
 * together, above the button that does it; nothing while it deletes nothing.
 */
export function DeletedFilesNote(props: { plannedExportFiles: readonly PlannedExportFile[] }) {
  const { i18n, t } = useLingui();
  const deletedFiles = props.plannedExportFiles.filter(({ nextAction }) => nextAction === "remove");
  if (deletedFiles.length === 0) return null;
  // Every one by name, however many: `formatLabelList` cuts after the third, and the copies of the originals come late.
  const deletedFileList = new Intl.ListFormat(toIntlLocale(i18n.locale), { type: "conjunction" }).format(
    deletedFiles.map(({ exportFileKind }) =>
      t(exportFileKind === "originals" ? COPIES_OF_ORIGINALS_TEXT : EXPORT_FILE_ROWS[exportFileKind].name),
    ),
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
