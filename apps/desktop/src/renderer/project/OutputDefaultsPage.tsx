/**
 * The defaults of the export for the whole project: output folder, montage video, which files are written. Nothing
 * waits for a “Speichern” button: every choice is saved at once, each is one step of the history. The room “Ausgabe”
 * shows and changes the same defaults.
 */
import { Trans, useLingui } from "@lingui/react/macro";
import { useNavigate } from "@tanstack/react-router";
import { ErrorNote } from "../errors/index.ts";
import { Button, Field, SavedMark, Sheet } from "../ui/index.ts";
import { OutputDefaultsFiles } from "./OutputDefaultsFiles.tsx";
import { OutputDefaultsGroup } from "./OutputDefaultsGroup.tsx";
import { OutputDefaultsVideo } from "./OutputDefaultsVideo.tsx";
import { OutputDirControl } from "./OutputDirControl.tsx";
import { useExportDefaults, type ExportDefaultsHandle } from "./useExportDefaults.ts";
import { WithAside } from "./WithAside.tsx";
import styles from "./OutputDefaultsPage.module.css";

/**
 * The part “Vorgaben für die Ausgabe” of “Projekt und Datensatz” (design screen `projekt-vorgaben`): where every export
 * goes, how the montage video becomes and which files are written; beside it the way to “Alle Einsätze ausgeben”. Takes
 * no props: it reads and changes the defaults of the open project itself.
 */
export function OutputDefaultsPart() {
  const exportDefaultsHandle = useExportDefaults();
  const { exportDefaults, error, savedAt, changeExportDefaults } = exportDefaultsHandle;
  return (
    <WithAside
      isMainNarrow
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
        {exportDefaults && (
          <div className={styles.outputDefaultsPage}>
            <OutputDirGroup exportDefaultsHandle={exportDefaultsHandle} />
            <OutputDefaultsVideo exportDefaults={exportDefaults} onChange={changeExportDefaults} />
            <OutputDefaultsFiles exportDefaults={exportDefaults} onChange={changeExportDefaults} />
          </div>
        )}
      </Sheet>
    </WithAside>
  );
}

/** The group “Ausgabeordner”: the folder every session gets its subfolder in. */
function OutputDirGroup(props: { exportDefaultsHandle: ExportDefaultsHandle }) {
  const { exportDefaults, isChanging, chooseOutputDir } = props.exportDefaultsHandle;
  return (
    <OutputDefaultsGroup
      heading={<Trans comment="Defaults for the export: heading of the group on the folder">Ausgabeordner</Trans>}
    >
      <Field
        layout="row"
        label={<Trans comment="Defaults for the export: label of the output folder">Ordner</Trans>}
        hint={<Trans>Jeder Einsatz bekommt darin einen Unterordner mit Datum und Namen.</Trans>}
      >
        <OutputDirControl
          place="page"
          outputDir={exportDefaults?.outputDir ?? null}
          isChanging={isChanging}
          onChoose={chooseOutputDir}
        />
      </Field>
    </OutputDefaultsGroup>
  );
}

/** The box beside the form: with these defaults the overview exports all sessions at once. */
function AllSessionsBox() {
  const { t } = useLingui();
  const navigate = useNavigate();
  return (
    <Sheet
      quiet
      heading={<Trans comment="Heading of a box beside the export settings">Alle Einsätze auf einmal</Trans>}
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
