import { Trans } from "@lingui/react/macro";
import type { ReactNode } from "react";
import type { ExportFolderCheckRun } from "../../../shared/api.ts";
import { useCommandInfo } from "../../commands/index.ts";
import { Icon, LinkButton } from "../../ui/index.ts";
import { EXPORT_COMMANDS } from "./commands.ts";
import styles from "./ExportFolderCheckLink.module.css";

/**
 * The link below the status card that checks a folder against its checksum list (“Prüfsummen prüfen…”, in `children`
 * the wording of the state). While a check runs, “Prüft 3 von 8 Dateien …” with “Abbrechen” stands in its place;
 * that also holds after a change of room or session, since the run belongs to the main process.
 */
export function ExportFolderCheckLink(props: {
  exportFolderCheckRun: ExportFolderCheckRun | null;
  onCancel: () => void;
  children: ReactNode;
}) {
  const checkExportFolder = useCommandInfo(EXPORT_COMMANDS.checkExportFolder);
  const { exportFolderCheckRun } = props;
  if (exportFolderCheckRun) {
    const { doneCount, totalCount } = exportFolderCheckRun;
    return (
      <span className={styles.exportFolderCheckLink} role="group">
        <Icon name="shield" />
        <Trans comment="Room “Ausgabe”, below the status card while a folder is checked against its checksum list; both are counts of files">
          Prüft {doneCount} von {totalCount} Dateien …
        </Trans>
        <LinkButton disabled={exportFolderCheckRun.isCancelling} onClick={props.onCancel}>
          <Trans comment="Room “Ausgabe”: cancels the running check of a folder">Abbrechen</Trans>
        </LinkButton>
      </span>
    );
  }
  return (
    <LinkButton
      className={styles.exportFolderCheckLink}
      data-export-folder-check
      disabled={!checkExportFolder.active}
      onClick={checkExportFolder.run}
    >
      <Icon name="shield" />
      {props.children}
    </LinkButton>
  );
}
