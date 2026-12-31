import { Trans, useLingui } from "@lingui/react/macro";
import { useId } from "react";
import type { SessionExportOverview } from "../../../../shared/api/index.ts";
import { useCommandInfo } from "../../../commands/index.ts";
import { getTooltipProps, Icon, LinkButton, Tooltip } from "../../../ui/index.ts";
import { EXPORT_COMMANDS } from "../commands.ts";
import { getSessionExportFolderPath } from "./sessionExportFolderPath.ts";
import styles from "./ExportFolderBar.module.css";

/**
 * The bar at the top of the room “Ausgabe”: the heading “Ausgabeordner”, the folder this session is written into
 * (shortened, the session's subfolder in bold, the whole path in the tooltip), and the link “Ausgabeordner ändern…”,
 * which changes the project's default. Without a chosen folder it says so and offers “Ausgabeordner wählen…”; a
 * folder that is not there or not writable gets a warning behind the path. While the next export goes into another
 * folder this one time, the bar is about that folder: “Einmaliger Ordner”, and the link leads back to the export
 * folder. The link is off while an export runs (the command does not apply then).
 */
export function ExportFolderBar(props: { sessionExportOverview: SessionExportOverview; headingId: string }) {
  const changeExportFolder = useCommandInfo(EXPORT_COMMANDS.changeExportFolder);
  const forgetOneTimeExportFolder = useCommandInfo(EXPORT_COMMANDS.forgetOneTimeExportFolder);
  const { sessionExportFolder, exportFolderReadiness, oneTimeExportFolder } = props.sessionExportOverview;
  const isOneTime = oneTimeExportFolder !== null;
  const folderCommand = isOneTime ? forgetOneTimeExportFolder : changeExportFolder;
  return (
    <header className={styles.exportFolderBar}>
      <h2 id={props.headingId} className={styles.heading}>
        {isOneTime ? (
          <Trans comment="Room “Ausgabe”: heading of the bar while it shows the folder chosen for the next export only">
            Einmaliger Ordner
          </Trans>
        ) : (
          <Trans comment="Room “Ausgabe”: heading of the bar with the export folder">Ausgabeordner</Trans>
        )}
      </h2>
      {sessionExportFolder ? (
        <SessionExportFolderPath sessionExportFolder={sessionExportFolder} />
      ) : (
        <p className={styles.noFolder}>
          <Trans comment="Room “Ausgabe”, bar at the top, while the project has no export folder">
            Noch kein Ausgabeordner gewählt.
          </Trans>
        </p>
      )}
      {exportFolderReadiness === "missing" && (
        <strong className={styles.warning}>
          <Trans comment="Room “Ausgabe”, bar at the top: the export folder is not there (other computer, drive unplugged)">
            Feldspur findet diesen Ordner nicht.
          </Trans>
        </strong>
      )}
      {exportFolderReadiness === "notWritable" && (
        <strong className={styles.warning}>
          <Trans comment="Room “Ausgabe”, bar at the top: the export folder cannot be written to">
            In diesen Ordner kann Feldspur nicht schreiben.
          </Trans>
        </strong>
      )}
      <LinkButton className={styles.change} disabled={!folderCommand.active} onClick={folderCommand.run}>
        {sessionExportFolder ? (
          folderCommand.label
        ) : (
          <Trans comment="Room “Ausgabe”, bar at the top: link that asks for the export folder while none is chosen">
            Ausgabeordner wählen…
          </Trans>
        )}
      </LinkButton>
    </header>
  );
}

/**
 * The path of the session's folder, shortened: “…/{export folder}/” muted, the session's subfolder in bold. A button,
 * so the whole path is at hand as its tooltip, with pointer and keyboard; pressing it does nothing. While the subfolder
 * has no name yet, a sentence behind the path says why.
 */
function SessionExportFolderPath(props: {
  sessionExportFolder: NonNullable<SessionExportOverview["sessionExportFolder"]>;
}) {
  const { t } = useLingui();
  const tooltipId = useId();
  const { parentFolder, folderName } = props.sessionExportFolder;
  const sessionFolderPath = getSessionExportFolderPath(props.sessionExportFolder);
  return (
    <>
      <button
        type="button"
        className={styles.path}
        aria-label={t({
          comment:
            "Room “Ausgabe”, read out for the shortened path of the export folder; {sessionFolderPath}: the whole path",
          message: `Ordner dieses Einsatzes: ${sessionFolderPath}`,
        })}
        {...getTooltipProps(tooltipId)}
      >
        <Icon name="folder" />
        <code className={styles.shortenedPath}>
          …/{getLastFolderName(parentFolder)}/
          {folderName && <strong className={styles.sessionFolder}>{folderName}</strong>}
        </code>
      </button>
      <Tooltip id={tooltipId}>{sessionFolderPath}</Tooltip>
      {folderName === null && (
        <p className={styles.noFolder}>
          <Trans comment="Room “Ausgabe”, bar at the top, behind the export folder: the session's subfolder has no name yet, because the name begins with the date and that is not known yet">
            Der Ordnername folgt mit dem Datum.
          </Trans>
        </p>
      )}
    </>
  );
}

/** The last folder of a path, whichever separator the system uses. */
function getLastFolderName(folder: string) {
  return folder.split(/[\\/]/).findLast((part) => part !== "") ?? folder;
}
