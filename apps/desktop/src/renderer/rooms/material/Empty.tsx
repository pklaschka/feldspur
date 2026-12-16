import { Trans } from "@lingui/react/macro";
import { getHandbookSectionUrl } from "../../../shared/handbook.ts";
import { useCommandInfo } from "../../commands/index.ts";
import { useErrorToast } from "../../errors/index.ts";
import { APP_NAME } from "../../i18n/index.ts";
import { usePlatform } from "../../platform/index.ts";
import { Button, LinkButton } from "../../ui/index.ts";
import { MATERIAL_COMMANDS } from "./commands.ts";
import styles from "./Empty.module.css";

/** Anchor of the handbook's section on the formats Feldspur reads. */
const FORMATS = "sec-formate";

/**
 * The room “Material” of a session without files: an invitation to drop everything the day in the field produced, with
 * buttons that open the system's dialog for files or for folders, one paragraph on what happens to the files in the
 * other rooms, and a link to the handbook's list of formats. The whole room takes dropped files (`DropZone`); this
 * only says so.
 */
export function Empty() {
  const platform = usePlatform();
  const showErrorToast = useErrorToast();
  const files = useCommandInfo(MATERIAL_COMMANDS.collectFiles);
  const folders = useCommandInfo(MATERIAL_COMMANDS.collectFolders);
  const appName = APP_NAME;
  return (
    <div className={styles.empty}>
      <div className={styles.invitation}>
        <h2 className={styles.heading}>
          <Trans>Zieh alles hierher, was bei diesem Einsatz entstanden ist.</Trans>
        </h2>
        <p>
          <Trans comment="{appName}: name of the app">
            Videos, Tonaufnahmen, Fotos, Tagebuchscans und Notizen, einzeln oder als ganze Ordner. {appName} liest die
            Dateien nur und lässt sie, wo sie sind.
          </Trans>
        </p>
        <p className={styles.buttons}>
          <Button variant="primary" icon="plus" onClick={files.run}>
            {files.label}
          </Button>
          <Button icon="folder" onClick={folders.run}>
            {folders.label}
          </Button>
        </p>
      </div>
      <p className={styles.after}>
        <Trans comment="{appName}: name of the app; the rooms are named as in the tabs">
          {appName} legt alles nach Uhrzeit auf die Zeitachse. Dort gleichst du die Uhren ab und ordnest das Tagebuch
          ein, in der Transkription schreibst du mit, in der Vorschau siehst du alles zusammen. Die Ausgabe ist ein
          Ordner für MAXQDA und fürs Archiv.
        </Trans>
      </p>
      <p className={styles.links}>
        <LinkButton onClick={() => platform.openCitationLink(getHandbookSectionUrl(FORMATS)).catch(showErrorToast)}>
          <Trans comment="Link: opens the handbook's list of file formats in the browser">Welche Formate gehen?</Trans>
        </LinkButton>
      </p>
    </div>
  );
}
