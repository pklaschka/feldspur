/**
 * Start of the app while no project is open: what Feldspur is for, the ways into a project and the projects opened
 * recently. If a project cannot be opened, the page says why and offers the way out (a backup, opened as a copy).
 */
import { Trans, useLingui } from "@lingui/react/macro";
import iconUrl from "../../../../../../packaging/icon.svg?url";
import { getHandbookSectionUrl } from "../../../shared/handbook.ts";
import { useCommand } from "../../commands/index.ts";
import { ErrorNote, useErrorToast } from "../../errors/index.ts";
import { APP_NAME } from "../../i18n/index.ts";
import { usePlatform } from "../../platform/index.ts";
import { CommandButton, LinkButton } from "../../ui/index.ts";
import { PROJECT_COMMANDS } from "../commands.ts";
import type { FindRoomPlaceLabel } from "./LastPlaceSentence.tsx";
import { Recent } from "./Recent.tsx";
import { useProject } from "../useProject.ts";
import styles from "./Start.module.css";

/** Where the handbook begins for someone who has no project yet. */
const HANDBOOK_FIRST_STEPS = getHandbookSectionUrl("sec-erste-schritte");

/**
 * The start page, shown while no project is open: what Feldspur is for in one sentence, the two ways in (“Neues
 * Projekt…” and “Projekt öffnen…”), the recently opened projects and, at the bottom, the way out when a project does
 * not open (“Sicherung als Kopie öffnen…”, the handbook). If opening a project just failed, the page says why.
 *
 * @param props.findRoomPlaceLabel The name of a session's room as a place, for where work stopped in a recent project
 *   (“zuletzt: 14.09. Wochenmarkt · Transkription von V-02”); the rooms belong to the shell, which passes it in.
 */
export function Start(props: { findRoomPlaceLabel: FindRoomPlaceLabel }) {
  const { t } = useLingui();
  const platform = usePlatform();
  const showErrorToast = useErrorToast();
  const { open, create, openRecent, openBackup, error } = useProject();
  useCommand(PROJECT_COMMANDS.newProject, create);
  useCommand(PROJECT_COMMANDS.openProject, open);
  useCommand(PROJECT_COMMANDS.openBackup, openBackup);
  return (
    <div className={styles.start}>
      <div className={styles.column}>
        <div>
          <div className={styles.appName}>
            <img src={iconUrl} alt="" />
            <h1>{APP_NAME}</h1>
          </div>
          <p className={styles.purpose}>
            <Trans>Legt Video, Ton, Fotos und Feldtagebuch eines Einsatzes auf eine gemeinsame Zeitachse.</Trans>
          </p>
        </div>
        <div className={styles.projectWays}>
          <CommandButton command={PROJECT_COMMANDS.newProject} variant="primary" className={styles.projectWay} />
          <CommandButton command={PROJECT_COMMANDS.openProject} className={styles.projectWay} showsKeys />
        </div>
        {error && <ErrorNote error={error} />}
        <Recent onOpen={openRecent} findRoomPlaceLabel={props.findRoomPlaceLabel} />
        <p className={styles.openingHelp}>
          <Trans comment="Start page, followed by the links “Sicherung als Kopie öffnen…” and “Handbuch”">
            Lässt sich ein Projekt nicht öffnen?
          </Trans>{" "}
          <LinkButton onClick={openBackup}>{t(PROJECT_COMMANDS.openBackup.label)}</LinkButton>{" "}
          <span aria-hidden="true" className={styles.linkSeparator}>
            ·
          </span>{" "}
          <LinkButton onClick={() => platform.openCitationLink(HANDBOOK_FIRST_STEPS).catch(showErrorToast)}>
            {t({
              comment: "Link on the start page: opens the handbook at “Erste Schritte” in the system's browser",
              message: "Handbuch im Browser öffnen",
            })}
          </LinkButton>
        </p>
      </div>
    </div>
  );
}
