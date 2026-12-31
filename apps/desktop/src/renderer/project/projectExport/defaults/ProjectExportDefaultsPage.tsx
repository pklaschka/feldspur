/**
 * The defaults of the export for the whole project: export folder, montage video, which files are written. Nothing
 * waits for a “Speichern” button: every choice is saved at once, each is one step of the history. The room “Ausgabe”
 * shows and changes the same defaults.
 */
import { Trans, useLingui } from "@lingui/react/macro";
import { useNavigate } from "@tanstack/react-router";
import { ErrorNote } from "../../../errors/index.ts";
import { Button, Caption, Field, SavedMark, Sheet } from "../../../ui/index.ts";
import { ProjectExportDefaultsFiles } from "./ProjectExportDefaultsFiles.tsx";
import { ProjectExportDefaultsGroup } from "./ProjectExportDefaultsGroup.tsx";
import { ProjectExportDefaultsVideo } from "./ProjectExportDefaultsVideo.tsx";
import { ExportFolderControl } from "./ExportFolderControl.tsx";
import { useProjectExportDefaults, type ProjectExportDefaultsHandle } from "./useProjectExportDefaults.ts";
import { WithAside } from "../../WithAside.tsx";
import styles from "./ProjectExportDefaultsPage.module.css";

/**
 * The part “Vorgaben für die Ausgabe” of “Projekt und Datensatz” (design screen `projekt-vorgaben`): where every export
 * goes, how the montage video becomes and which files are written; beside it the way to “Alle Einsätze ausgeben”. Takes
 * no props: it reads and changes the defaults of the open project itself.
 */
export function ProjectExportDefaultsPart() {
  const projectExportDefaultsHandle = useProjectExportDefaults();
  const { projectExportDefaults, error, savedAt, changeProjectExportDefaults } = projectExportDefaultsHandle;
  return (
    <WithAside
      asideLayout="besideForm"
      aside={<AllSessionsBox />}
      note={
        <Trans>Auflösung und Bildrate ändern die Montage-ID nicht. Sie stehen in der LIESMICH neben dem Video.</Trans>
      }
    >
      <Sheet
        heading={
          <Trans comment="Heading of the form with the project's export settings">Vorgaben für die Ausgabe</Trans>
        }
        description={
          <Trans>
            Gelten für jeden Einsatz dieses Projekts. Im Raum Ausgabe siehst du dieselben Einstellungen und kannst sie
            dort ändern.
          </Trans>
        }
        actions={<SavedMark savedAt={savedAt} isShown={savedAt > 0} />}
      >
        {error && <ErrorNote error={error} />}
        {projectExportDefaults && (
          <div className={styles.projectExportDefaultsPage}>
            <ExportFolderGroup projectExportDefaultsHandle={projectExportDefaultsHandle} />
            <ProjectExportDefaultsVideo
              projectExportDefaults={projectExportDefaults}
              onChange={changeProjectExportDefaults}
            />
            <ProjectExportDefaultsFiles
              projectExportDefaults={projectExportDefaults}
              onChange={changeProjectExportDefaults}
            />
          </div>
        )}
      </Sheet>
    </WithAside>
  );
}

/** The group “Ausgabeordner”: the folder every session gets its subfolder in. */
function ExportFolderGroup(props: { projectExportDefaultsHandle: ProjectExportDefaultsHandle }) {
  const { projectExportDefaults, isChanging, chooseExportFolder } = props.projectExportDefaultsHandle;
  return (
    <ProjectExportDefaultsGroup
      heading={<Trans comment="Defaults for the export: heading of the group on the folder">Ausgabeordner</Trans>}
    >
      <Field
        layout="row"
        label={<Trans comment="Defaults for the export: label of the export folder">Ordner</Trans>}
        hint={<Trans>Jeder Einsatz bekommt darin einen Unterordner mit Datum und Namen.</Trans>}
      >
        <ExportFolderControl
          place="page"
          exportFolder={projectExportDefaults?.exportFolder ?? null}
          isChanging={isChanging}
          onChoose={chooseExportFolder}
        />
      </Field>
    </ProjectExportDefaultsGroup>
  );
}

/** The box beside the form: with these defaults the overview exports all sessions at once. */
function AllSessionsBox() {
  const { t } = useLingui();
  const navigate = useNavigate();
  return (
    <Sheet
      quiet
      heading={
        <Caption>
          <Trans comment="Heading of a box beside the export settings">Alle Einsätze auf einmal</Trans>
        </Caption>
      }
    >
      <div className={styles.allSessions}>
        <p>
          <Trans>Mit diesen Vorgaben gibst du in der Übersicht alle Einsätze in einem Zug aus.</Trans>
        </p>
        <Button iconEnd="arrow" onClick={() => void navigate({ to: "/overview" })}>
          {t({ comment: "Button that leads to the project overview", message: "Zur Übersicht" })}
        </Button>
      </div>
    </Sheet>
  );
}
