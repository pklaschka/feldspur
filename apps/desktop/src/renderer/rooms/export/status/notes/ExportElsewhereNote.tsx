import { Trans, useLingui } from "@lingui/react/macro";
import type { LastSessionExport } from "../../../../../shared/api/index.ts";
import { formatDateTime } from "../../../../i18n/index.ts";
import { LinkButton, Note } from "../../../../ui/index.ts";
import type { ExportRoomActions } from "../../exportRoomActions.ts";
import styles from "./ExportElsewhereNote.module.css";

/**
 * That the last export lies in another folder and stays there: when it was, where, and a link that shows the folder.
 */
export function ExportElsewhereNote(props: { exportElsewhere: LastSessionExport; actions: ExportRoomActions }) {
  const { i18n } = useLingui();
  const { folder, exportedAt } = props.exportElsewhere;
  const exportedAtText = formatDateTime(exportedAt, i18n.locale);
  return (
    <Note
      className={styles.exportElsewhereNote}
      title={
        <Trans comment="Room “Ausgabe”, card of a session whose export folder is another one now: title of the note on the export before">
          Deine letzte Ausgabe liegt in einem anderen Ordner
        </Trans>
      }
    >
      <p>
        <Trans comment="Room “Ausgabe”, note on an export in another folder; {exportedAtText}: date and time; {folder}: path of the folder">
          Ausgegeben am <time dateTime={exportedAt}>{exportedAtText}</time> Uhr nach {folder}. Feldspur ändert dort
          nichts.
        </Trans>{" "}
        <LinkButton onClick={() => props.actions.showSessionExportFolder(folder)}>
          <Trans comment="Room “Ausgabe”, note on an export in another folder: link that shows that folder in the file manager">
            Diesen Ordner zeigen
          </Trans>
        </LinkButton>
      </p>
    </Note>
  );
}
