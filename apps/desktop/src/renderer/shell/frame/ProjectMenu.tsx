/**
 * The project menu at the top of the bar: says which project is open and switches to another one, a recent one, a file
 * from the disk or a new one, or shows the project file in the file manager. If a project cannot be opened, a dialog
 * says why; the open project stays.
 */
import { Trans, useLingui } from "@lingui/react/macro";
import { useQuery } from "@tanstack/react-query";
import type { ProjectInfo } from "../../../shared/api/index.ts";
import { ErrorNote, useErrorToast } from "../../errors/index.ts";
import { getRecentProjectsQuery, usePlatform } from "../../platform/index.ts";
import { PROJECT_COMMANDS, useProject } from "../../project/index.ts";
import { useCommand } from "../../commands/index.ts";
import { Button, Caption, CommandMenuItem, Dialog, MenuButton, MenuItem, MenuSeparator } from "../../ui/index.ts";
import styles from "./ProjectMenu.module.css";

/** More recent projects than this make the menu a list to read through; the start page shows all of them. */
const RECENT_PROJECTS_SHOWN = 5;

/**
 * The button at the top of the bar with the name of the open project, and its menu: switch to a recently opened
 * project, open another file, create a new project, or show the open one in the file manager. If a project cannot be
 * opened, a dialog says why and the open project stays.
 */
export function ProjectMenu(props: { project: ProjectInfo }) {
  const { t } = useLingui();
  const platform = usePlatform();
  const showErrorToast = useErrorToast();
  const { open, create, openRecent, error, dismissError } = useProject();
  const recentProjects = useQuery(getRecentProjectsQuery(platform)).data ?? [];
  const projectName = props.project.name;
  useCommand(PROJECT_COMMANDS.openProject, open);
  useCommand(PROJECT_COMMANDS.newProject, create);
  useCommand(PROJECT_COMMANDS.showProjectInFolder, () => void platform.showProjectInFolder().catch(showErrorToast));
  const otherRecentProjects = recentProjects
    .filter((recentProject) => recentProject.path !== props.project.path && !recentProject.missing)
    .slice(0, RECENT_PROJECTS_SHOWN);
  return (
    <div className={styles.projectMenu}>
      <Caption className={styles.caption}>
        <Trans comment="Caption above the name of the open project in the bar on the left">Projekt</Trans>
      </Caption>
      <MenuButton variant="rail" className={styles.projectSwitch} label={projectName}>
        {otherRecentProjects.map((recentProject) => (
          <MenuItem key={recentProject.path} icon="file" onSelect={() => openRecent(recentProject.path)}>
            {recentProject.name}
          </MenuItem>
        ))}
        {otherRecentProjects.length > 0 && <MenuSeparator />}
        <CommandMenuItem icon="folder" command={PROJECT_COMMANDS.openProject} />
        <CommandMenuItem icon="plus" command={PROJECT_COMMANDS.newProject} />
        <MenuSeparator />
        <CommandMenuItem icon="folder" command={PROJECT_COMMANDS.showProjectInFolder} />
      </MenuButton>
      <Dialog
        open={error !== null}
        onClose={dismissError}
        size="md"
        title={t({
          comment: "Heading of the dialog shown when switching to another project failed",
          message: "Das Projekt lässt sich nicht öffnen",
        })}
        actions={
          <Button data-autofocus onClick={dismissError}>
            <Trans comment="Button that closes a dialog which only reports something">Schließen</Trans>
          </Button>
        }
      >
        {error && <ErrorNote error={error} />}
        <p className={styles.stillOpenSentence}>
          <Trans comment="After a project failed to open; {projectName}: the project that stays open">
            „{projectName}“ bleibt geöffnet.
          </Trans>
        </p>
      </Dialog>
    </div>
  );
}
