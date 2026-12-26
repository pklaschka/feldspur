/**
 * The room “Material” of a session that has no files yet: the invitation to drop or choose them.
 */
import { Trans } from "@lingui/react/macro";
import { useNavigate } from "@tanstack/react-router";
import { getHandbookSectionUrl } from "../../../shared/handbook.ts";
import { useCommandInfo } from "../../commands/index.ts";
import { useErrorToast } from "../../errors/index.ts";
import { useDiaryEntryCreateMutation } from "../../files/index.ts";
import { APP_NAME } from "../../i18n/index.ts";
import { usePlatform } from "../../platform/index.ts";
import { Button, LinkButton } from "../../ui/index.ts";
import { MATERIAL_COMMANDS } from "./commands.ts";
import { FORMATS_HANDBOOK_ANCHOR } from "./collectText.ts";
import styles from "./Empty.module.css";

/**
 * The room “Material” of a session without files: an invitation to drop everything the day in the field produced, with
 * buttons that open the system's dialog for files or for folders, one paragraph on what happens to the files in the
 * other rooms, and below it two links (`LinksBelowInvitation`). The whole room takes dropped files (`DropZone`); this
 * only says so.
 *
 * @param props.sessionId The session the room shows; the entry without a scan is created in it.
 */
export function Empty({ sessionId }: { sessionId: string }) {
  const collectFilesCommandInfo = useCommandInfo(MATERIAL_COMMANDS.collectFiles);
  const collectFoldersCommandInfo = useCommandInfo(MATERIAL_COMMANDS.collectFolders);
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
        <p className={styles.collectButtons}>
          <Button variant="primary" icon="plus" onClick={collectFilesCommandInfo.run}>
            {collectFilesCommandInfo.label}
          </Button>
          <Button icon="folder" onClick={collectFoldersCommandInfo.run}>
            {collectFoldersCommandInfo.label}
          </Button>
        </p>
      </div>
      <p className={styles.roomsOutlook}>
        <Trans comment="{appName}: name of the app; the rooms are named as in the tabs">
          {appName} legt alles nach Uhrzeit auf die Zeitachse. Dort gleichst du die Uhren ab und ordnest das Tagebuch
          ein, in der Transkription schreibst du mit, in der Vorschau siehst du alles zusammen. Die Ausgabe ist ein
          Ordner für MAXQDA und fürs Archiv.
        </Trans>
      </p>
      <LinksBelowInvitation sessionId={sessionId} />
    </div>
  );
}

/**
 * Below the invitation: the link to the handbook's list of formats, and for a diary that was not scanned the link
 * “Eintrag ohne Scan anlegen”, which creates a diary entry in the session and opens it in the task “Tagebuch” of the
 * time axis, where its time and text are noted.
 */
function LinksBelowInvitation({ sessionId }: { sessionId: string }) {
  const platform = usePlatform();
  const showErrorToast = useErrorToast();
  const navigate = useNavigate();
  const createDiaryEntryMutation = useDiaryEntryCreateMutation(sessionId);
  const createDiaryEntryWithoutScan = () =>
    createDiaryEntryMutation.mutate((currentPlatform) => currentPlatform.createDiaryEntryWithoutScan(sessionId), {
      onSuccess: ({ diaryEntryId }) =>
        void navigate({
          to: "/session/$sessionId/timeline/diary",
          params: { sessionId },
          search: { diaryEntry: diaryEntryId },
        }),
      onError: showErrorToast,
    });
  return (
    <p className={styles.handbookLink}>
      <LinkButton
        onClick={() => platform.openCitationLink(getHandbookSectionUrl(FORMATS_HANDBOOK_ANCHOR)).catch(showErrorToast)}
      >
        <Trans comment="Link: opens the handbook's list of file formats in the browser">Welche Formate gehen?</Trans>
      </LinkButton>{" "}
      <span aria-hidden="true" className={styles.linkSeparator}>
        ·
      </span>{" "}
      <Trans comment="Below the invitation of the empty room “Material”, before the link “Eintrag ohne Scan anlegen”">
        Tagebuch nicht gescannt?
      </Trans>{" "}
      <LinkButton disabled={createDiaryEntryMutation.isPending} onClick={createDiaryEntryWithoutScan}>
        <Trans comment="Link in the empty room “Material”, after “Tagebuch nicht gescannt?”: creates a diary entry that has no scan and opens it on the time axis, where its time is noted">
          Eintrag ohne Scan anlegen
        </Trans>
      </LinkButton>
    </p>
  );
}
