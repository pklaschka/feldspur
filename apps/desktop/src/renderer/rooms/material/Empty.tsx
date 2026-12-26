/**
 * The room “Material” of a session that has no files yet: the invitation to drop or choose them.
 */
import { Trans } from "@lingui/react/macro";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { getHandbookSectionUrl } from "../../../shared/handbook.ts";
import { useCommandInfo } from "../../commands/index.ts";
import { useErrorToast } from "../../errors/index.ts";
import { APP_NAME } from "../../i18n/index.ts";
import { setSessionView, usePlatform } from "../../platform/index.ts";
import { Button, LinkButton } from "../../ui/index.ts";
import { MATERIAL_COMMANDS } from "./commands.ts";
import { FORMATS_HANDBOOK_ANCHOR } from "./collectText.ts";
import styles from "./Empty.module.css";

/**
 * The room “Material” of a session without files: an invitation to drop everything the day in the field produced, with
 * buttons that open the system's dialog for files or for folders, one paragraph on what happens to the files in the
 * other rooms, and below it two links: to the handbook's list of formats, and “Eintrag ohne Scan anlegen” for a diary
 * that was not scanned, which creates a diary entry without a scan and opens it in the task “Tagebuch” of the time
 * axis. The whole room takes dropped files (`DropZone`); this only says so.
 *
 * @param props.sessionId The session the room shows; the entry without a scan is created in it.
 */
export function Empty(props: { sessionId: string }) {
  const platform = usePlatform();
  const showErrorToast = useErrorToast();
  const createDiaryEntryWithoutScanMutation = useDiaryEntryWithoutScanCreateMutation(props.sessionId);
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
      <p className={styles.handbookLink}>
        <LinkButton
          onClick={() =>
            platform.openCitationLink(getHandbookSectionUrl(FORMATS_HANDBOOK_ANCHOR)).catch(showErrorToast)
          }
        >
          <Trans comment="Link: opens the handbook's list of file formats in the browser">Welche Formate gehen?</Trans>
        </LinkButton>
        <span aria-hidden> · </span>
        <Trans comment="Below the invitation of the empty room “Material”, before the link “Eintrag ohne Scan anlegen”">
          Tagebuch nicht gescannt?
        </Trans>{" "}
        <LinkButton
          disabled={createDiaryEntryWithoutScanMutation.isPending}
          onClick={() => createDiaryEntryWithoutScanMutation.mutate(undefined, { onError: showErrorToast })}
        >
          <Trans comment="Link in the empty room “Material”, after “Tagebuch nicht gescannt?”: creates a diary entry that has no scan and opens it on the time axis, where its time is noted">
            Eintrag ohne Scan anlegen
          </Trans>
        </LinkButton>
      </p>
    </div>
  );
}

/**
 * The mutation behind “Eintrag ohne Scan anlegen”: creates a diary entry without a scan in the session (a step of the
 * project's history), puts the session's new view into the cache and opens the task “Tagebuch” of the time axis at the
 * new entry, where its time and text are noted. The caller reports a failure.
 */
function useDiaryEntryWithoutScanCreateMutation(sessionId: string) {
  const platform = usePlatform();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  return useMutation({
    mutationFn: () => platform.createDiaryEntryWithoutScan(sessionId),
    onSuccess: ({ sessionView, diaryEntryId }) => {
      setSessionView(queryClient, sessionId, sessionView);
      void navigate({
        to: "/session/$sessionId/timeline/diary",
        params: { sessionId },
        search: { diaryEntry: diaryEntryId },
      });
    },
  });
}
