import { Trans, useLingui } from "@lingui/react/macro";
import type { ReactNode, Ref } from "react";
import type { SessionExportOverview } from "../../../../shared/api.ts";
import { formatDateTime } from "../../../i18n/index.ts";
import { CommandButton } from "../../../ui/index.ts";
import { EXPORT_COMMANDS } from "../commands.ts";
import { DeletedFilesNote } from "./DeletedFilesNote.tsx";
import { NextExportDurationNote } from "./NextExportDurationNote.tsx";
import { ExportBlockedNote, StatusCard, StatusCardActions, StatusCardNote } from "./StatusCard.tsx";
import styles from "./OneTimeExportCard.module.css";

/**
 * The card after “Einmalig in anderen Ordner ausgeben…”, before anything starts: which folder the next export goes
 * into, that this holds for one export only and changed choices stay, an export of the session that lies there already
 * and what the next one deletes there; then “Ausgeben” and the way back, “Doch in den Ausgabeordner”.
 *
 * @param props.oneTimeExportFolder The chosen folder; the session gets its subfolder in it, which the bar above names.
 * @param props.timelineOpenWorkNote the sentence about open work on the time axis; nothing while none are open.
 */
export function OneTimeExportCard(props: {
  oneTimeExportFolder: string;
  sessionExportOverview: SessionExportOverview;
  includesVideo: boolean;
  /** Why “Ausgeben” is off while another session is being exported; `undefined`: it is not. */
  exportBlockedReason: string | undefined;
  timelineOpenWorkNote: ReactNode;
  headingRef: Ref<HTMLHeadingElement>;
}) {
  const { i18n } = useLingui();
  const { oneTimeExportFolder, sessionExportOverview } = props;
  const { lastExport } = sessionExportOverview;
  const exportedAtText = lastExport ? formatDateTime(lastExport.exportedAt, i18n.locale) : "";
  return (
    <StatusCard
      className={styles.oneTimeExportCard}
      headingRef={props.headingRef}
      heading={
        <Trans comment="Room “Ausgabe”: heading of the card after another folder was chosen for the next export only">
          Einmalig in einen anderen Ordner
        </Trans>
      }
    >
      <p>
        <Trans comment="Room “Ausgabe”, card about an export into another folder this one time; {oneTimeExportFolder}: path of the chosen folder, set bold">
          Die nächste Ausgabe geht nach <strong>{oneTimeExportFolder}</strong>, die danach wieder in den Ausgabeordner.
        </Trans>
      </p>
      {lastExport && (
        <p>
          <Trans comment="Room “Ausgabe”, card about an export into another folder this one time: an earlier export of the session lies there; {exportedAtText}: date and time">
            Dort liegt schon deine Ausgabe vom <time dateTime={lastExport.exportedAt}>{exportedAtText}</time> Uhr.
            Feldspur bringt sie auf den jetzigen Stand.
          </Trans>
        </p>
      )}
      <StatusCardNote>
        <Trans comment="Room “Ausgabe”, card about an export into another folder this one time: the ticks of the files and the video settings are to the left of the card; unlike the folder, they stay changed for every later export of every session">
          Dateien und Video kannst du links noch ändern. Das gilt dann auch für spätere Ausgaben aller Einsätze.
        </Trans>
      </StatusCardNote>
      <DeletedFilesNote plannedExportFiles={sessionExportOverview.plannedExportFiles} />
      <StatusCardActions>
        <CommandButton command={EXPORT_COMMANDS.startExport} variant="primary" />
        <CommandButton command={EXPORT_COMMANDS.forgetOneTimeExportFolder} />
      </StatusCardActions>
      <ExportBlockedNote exportBlockedReason={props.exportBlockedReason} />
      <NextExportDurationNote sessionExportOverview={sessionExportOverview} includesVideo={props.includesVideo} />
      {props.timelineOpenWorkNote}
    </StatusCard>
  );
}
