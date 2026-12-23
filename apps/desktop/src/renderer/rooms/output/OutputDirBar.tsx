import { Trans, useLingui } from "@lingui/react/macro";
import { useId } from "react";
import type { SessionOutputOverview } from "../../../shared/api.ts";
import { useCommandInfo } from "../../commands/index.ts";
import { getTooltipProps, Icon, LinkButton, Tooltip } from "../../ui/index.ts";
import { OUTPUT_COMMANDS } from "./commands.ts";
import styles from "./OutputDirBar.module.css";

/** The last folder of a path, whichever separator the system uses. */
const getLastFolderName = (dir: string) => dir.split(/[\\/]/).findLast((part) => part !== "") ?? dir;

/** The whole path of the session's folder, with the separator the parent folder uses. */
function getSessionDirPath(sessionOutputDir: NonNullable<SessionOutputOverview["sessionOutputDir"]>): string {
  const { parentDir, folderName } = sessionOutputDir;
  const separator = parentDir.includes("\\") ? "\\" : "/";
  return `${parentDir.replace(/[\\/]+$/, "")}${separator}${folderName}`;
}

/**
 * The path of the session's folder, shortened: “…/{output folder}/” muted, the session's subfolder in bold. A button,
 * so the whole path is at hand as its tooltip, with pointer and keyboard; pressing it does nothing.
 */
function SessionDirPath(props: { sessionOutputDir: NonNullable<SessionOutputOverview["sessionOutputDir"]> }) {
  const { t } = useLingui();
  const tooltipId = useId();
  const sessionDirPath = getSessionDirPath(props.sessionOutputDir);
  return (
    <>
      <button
        type="button"
        className={styles.path}
        aria-label={t({
          comment:
            "Room “Ausgabe”, read out for the shortened path of the output folder; {sessionDirPath}: the whole path",
          message: `Ordner dieses Einsatzes: ${sessionDirPath}`,
        })}
        {...getTooltipProps(tooltipId)}
      >
        <Icon name="folder" />
        <span>
          …/{getLastFolderName(props.sessionOutputDir.parentDir)}/
          <strong className={styles.sessionFolder}>{props.sessionOutputDir.folderName}</strong>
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
 * folder that is not there or not writable gets a warning behind the path. The link is off while an export runs
 * (the command does not apply then).
 */
export function OutputDirBar(props: { sessionOutputOverview: SessionOutputOverview; headingId: string }) {
  const changeOutputDir = useCommandInfo(OUTPUT_COMMANDS.changeOutputDir);
  const { sessionOutputDir, outputDirState } = props.sessionOutputOverview;
  return (
    <header className={styles.outputDirBar}>
      <h2 id={props.headingId} className={styles.heading}>
        <Trans comment="Room “Ausgabe”: heading of the bar with the output folder">Ausgabeordner</Trans>
      </h2>
      {sessionOutputDir ? (
        <SessionDirPath sessionOutputDir={sessionOutputDir} />
      ) : (
        <span className={styles.noDir}>
          <Trans comment="Room “Ausgabe”, bar at the top, while the project has no output folder">
            Noch kein Ausgabeordner gewählt.
          </Trans>
        </span>
      )}
      {outputDirState === "missing" && (
        <strong className={styles.warning}>
          <Trans comment="Room “Ausgabe”, bar at the top: the output folder is not there (other computer, drive unplugged)">
            Feldspur findet diesen Ordner nicht.
          </Trans>
        </strong>
      )}
      {outputDirState === "notWritable" && (
        <strong className={styles.warning}>
          <Trans comment="Room “Ausgabe”, bar at the top: the output folder cannot be written to">
            In diesen Ordner kann Feldspur nicht schreiben.
          </Trans>
        </strong>
      )}
      <LinkButton className={styles.change} disabled={!changeOutputDir.active} onClick={changeOutputDir.run}>
        {sessionOutputDir ? (
          changeOutputDir.label
        ) : (
          <Trans comment="Room “Ausgabe”, bar at the top: link that asks for the output folder while none is chosen">
            Ausgabeordner wählen…
          </Trans>
        )}
      </LinkButton>
    </header>
  );
}
