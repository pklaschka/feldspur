import { Trans, useLingui } from "@lingui/react/macro";
import { useId } from "react";
import type { SessionExportOverview } from "../../../shared/api.ts";
import { useCommandInfo } from "../../commands/index.ts";
import { getTooltipProps, Icon, LinkButton, Tooltip } from "../../ui/index.ts";
import { EXPORT_COMMANDS } from "./commands.ts";
import { getSessionDirPath } from "./sessionDirPath.ts";
import styles from "./ExportDirBar.module.css";

/** The last folder of a path, whichever separator the system uses. */
const getLastFolderName = (dir: string) => dir.split(/[\\/]/).findLast((part) => part !== "") ?? dir;

/**
 * The path of the session's folder, shortened: “…/{export folder}/” muted, the session's subfolder in bold. A button,
 * so the whole path is at hand as its tooltip, with pointer and keyboard; pressing it does nothing.
 */
function SessionDirPath(props: { sessionExportDir: NonNullable<SessionExportOverview["sessionExportDir"]> }) {
  const { t } = useLingui();
  const tooltipId = useId();
  const sessionDirPath = getSessionDirPath(props.sessionExportDir);
  return (
    <>
      <button
        type="button"
        className={styles.path}
        aria-label={t({
          comment:
            "Room “Ausgabe”, read out for the shortened path of the export folder; {sessionDirPath}: the whole path",
          message: `Ordner dieses Einsatzes: ${sessionDirPath}`,
        })}
        {...getTooltipProps(tooltipId)}
      >
        <Icon name="folder" />
        <span>
          …/{getLastFolderName(props.sessionExportDir.parentDir)}/
          <strong className={styles.sessionFolder}>{props.sessionExportDir.folderName}</strong>
        </span>
      </button>
      <Tooltip id={tooltipId}>{sessionDirPath}</Tooltip>
    </>
  );
}

/**
 * The bar at the top of the room “Ausgabe”: the heading “Ausgabeordner”, the folder this session is written into
 * (shortened, the session's subfolder in bold, the whole path in the tooltip), and the link “Ausgabeordner ändern…”,
 * which changes the project's default. Without a chosen folder it says so and offers “Ausgabeordner wählen…”; a
 * folder that is not there or not writable gets a warning behind the path. While the next export goes into another
 * folder this one time, the bar is about that folder: “Einmaliger Ordner”, and the link leads back to the export folder.
 * The link is off while an export runs (the command does not apply then).
 */
export function ExportDirBar(props: { sessionExportOverview: SessionExportOverview; headingId: string }) {
  const changeExportDir = useCommandInfo(EXPORT_COMMANDS.changeExportDir);
  const forgetOneTimeExportDir = useCommandInfo(EXPORT_COMMANDS.forgetOneTimeExportDir);
  const { sessionExportDir, exportDirState, oneTimeExportDir } = props.sessionExportOverview;
  const isOneTime = oneTimeExportDir !== null;
  const folderCommand = isOneTime ? forgetOneTimeExportDir : changeExportDir;
  return (
    <header className={styles.exportDirBar}>
      <h2 id={props.headingId} className={styles.heading}>
        {isOneTime ? (
          <Trans comment="Room “Ausgabe”: heading of the bar while it shows the folder chosen for the next export only">
            Einmaliger Ordner
          </Trans>
        ) : (
          <Trans comment="Room “Ausgabe”: heading of the bar with the export folder">Ausgabeordner</Trans>
        )}
      </h2>
      {sessionExportDir ? (
        <SessionDirPath sessionExportDir={sessionExportDir} />
      ) : (
        <span className={styles.noDir}>
          <Trans comment="Room “Ausgabe”, bar at the top, while the project has no export folder">
            Noch kein Ausgabeordner gewählt.
          </Trans>
        </span>
      )}
      {exportDirState === "missing" && (
        <strong className={styles.warning}>
          <Trans comment="Room “Ausgabe”, bar at the top: the export folder is not there (other computer, drive unplugged)">
            Feldspur findet diesen Ordner nicht.
          </Trans>
        </strong>
      )}
      {exportDirState === "notWritable" && (
        <strong className={styles.warning}>
          <Trans comment="Room “Ausgabe”, bar at the top: the export folder cannot be written to">
            In diesen Ordner kann Feldspur nicht schreiben.
          </Trans>
        </strong>
      )}
      <LinkButton className={styles.change} disabled={!folderCommand.active} onClick={folderCommand.run}>
        {sessionExportDir ? (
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
