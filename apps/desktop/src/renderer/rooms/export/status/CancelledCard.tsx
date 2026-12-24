import { isExportFileInFolder } from "@feldspur/media/export-files";
import { Plural, Trans } from "@lingui/react/macro";
import type { Ref } from "react";
import type { SessionExportOutcome } from "../../../../shared/api.ts";
import { CommandButton } from "../../../ui/index.ts";
import { EXPORT_COMMANDS } from "../commands.ts";
import type { ExportRoomActions } from "../exportRoomActions.ts";
import { ExportBlockedNote, StatusCard, StatusCardActions, StatusCardNote } from "./StatusCard.tsx";

/**
 * The card of a cancelled export: “Ausgabe abgebrochen.”, how many files lie in the folder and stay there, with a
 * montage video also that rendered segments are kept for the next time, and the main button “Erneut ausgeben”. The
 * cross closes the card.
 */
export function CancelledCard(props: {
  cancelledOutcome: Extract<SessionExportOutcome, { kind: "cancelled" }>;
  /** Why no export can start while another session is being exported; `undefined`: none is. */
  exportBlockedReason: string | undefined;
  actions: ExportRoomActions;
  headingRef: Ref<HTMLHeadingElement>;
}) {
  const { exportFiles } = props.cancelledOutcome;
  const fileCount = exportFiles.length;
  const writtenFileCount = exportFiles.filter(isExportFileInFolder).length;
  const includesVideo = exportFiles.some(({ kind }) => kind === "montageVideo");
  return (
    <StatusCard
      headingRef={props.headingRef}
      onDismiss={props.actions.dismissOutcome}
      heading={<Trans comment="Room “Ausgabe”: heading of the card of a cancelled export">Ausgabe abgebrochen.</Trans>}
    >
      <p>
        {writtenFileCount === 0 ? (
          <Trans comment="Room “Ausgabe”, card of a cancelled export when nothing was written">
            Es wurde noch nichts in den Ordner geschrieben.
          </Trans>
        ) : (
          <Plural
            comment="Room “Ausgabe”, card of a cancelled export; #: number of files of the export; {writtenFileCount}: how many were written"
            value={fileCount}
            one={`${writtenFileCount} von # Datei liegt im Ordner und bleibt dort.`}
            other={`${writtenFileCount} von # Dateien liegen im Ordner und bleiben dort.`}
          />
        )}
      </p>
      {includesVideo && (
        <StatusCardNote>
          <Trans comment="Room “Ausgabe”, card of a cancelled export with a montage video">
            Schon gerechnete Abschnitte des Montagevideos merkt sich Feldspur für das nächste Mal.
          </Trans>
        </StatusCardNote>
      )}
      <StatusCardActions>
        <CommandButton command={EXPORT_COMMANDS.startExport} variant="primary">
          <Trans comment="Room “Ausgabe”: main button of a session that was exported before">Erneut ausgeben</Trans>
        </CommandButton>
      </StatusCardActions>
      <ExportBlockedNote exportBlockedReason={props.exportBlockedReason} />
    </StatusCard>
  );
}
