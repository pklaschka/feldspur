import { Trans } from "@lingui/react/macro";
import type { ReactNode } from "react";
import type { OutputFolderCheckRun } from "../../../shared/api.ts";
import { useCommandInfo } from "../../commands/index.ts";
import { Icon, LinkButton } from "../../ui/index.ts";
import { OUTPUT_COMMANDS } from "./commands.ts";
import styles from "./OutputFolderCheckLink.module.css";

/**
 * The link below the status card that checks a folder against its checksum list (“Prüfsummen prüfen…”, in `children`
 * the wording of the state). While a check runs, “Prüft 3 von 8 Dateien …” with “Abbrechen” stands in its place;
 * that also holds after a change of room or session, since the run belongs to the main process.
 */
export function OutputFolderCheckLink(props: {
  outputFolderCheckRun: OutputFolderCheckRun | null;
  onCancel: () => void;
  children: ReactNode;
}) {
  const checkOutputFolder = useCommandInfo(OUTPUT_COMMANDS.checkOutputFolder);
  const { outputFolderCheckRun } = props;
  if (outputFolderCheckRun) {
    const { doneCount, totalCount } = outputFolderCheckRun;
    return (
      <span className={styles.outputFolderCheckLink} role="group">
        <Icon name="shield" />
        <Trans comment="Room “Ausgabe”, below the status card while a folder is checked against its checksum list; both are counts of files">
          Prüft {doneCount} von {totalCount} Dateien …
        </Trans>
        <LinkButton disabled={outputFolderCheckRun.isCancelling} onClick={props.onCancel}>
          <Trans comment="Room “Ausgabe”: cancels the running check of a folder">Abbrechen</Trans>
        </LinkButton>
      </span>
    );
  }
  return (
    <LinkButton
      className={styles.outputFolderCheckLink}
      data-output-folder-check
      disabled={!checkOutputFolder.active}
      onClick={checkOutputFolder.run}
    >
      <Icon name="shield" />
      {props.children}
    </LinkButton>
  );
}
