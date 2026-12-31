import { isExportFileInFolder } from "@feldspur/media/export-files";
import { Plural, Trans } from "@lingui/react/macro";
import type { ReactNode, Ref } from "react";
import type { SessionExportOutcome } from "../../../../shared/api/index.ts";
import type { ExportRoomActions } from "../exportRoomActions.ts";
import { ExportAgainButton } from "./ExportAgainButton.tsx";
import {
  DismissOutcomeButton,
  ExportBlockedNote,
  StatusCard,
  StatusCardActions,
  StatusCardNote,
} from "./StatusCard.tsx";

/**
 * The card of a cancelled export: “Ausgabe abgebrochen.”, how many files lie in the folder already, with a
 * montage video also that rendered segments are kept for the next time, the main button “Erneut ausgeben” and below
 * it “Verstanden”, which takes the card away.
 */
export function CancelledCard(props: {
  cancelledOutcome: Extract<SessionExportOutcome, { outcomeKind: "cancelled" }>;
  /** Why no export can start while another session is being exported; `undefined`: none is. */
  exportBlockedReason: string | undefined;
  /** What the next attempt deletes from the folder; nothing while it deletes nothing. */
  deletedFilesNote: ReactNode;
  actions: ExportRoomActions;
  headingRef: Ref<HTMLHeadingElement>;
}) {
  const { exportFiles } = props.cancelledOutcome;
  const fileCount = exportFiles.length;
  const writtenFileCount = exportFiles.filter(isExportFileInFolder).length;
  const includesVideo = exportFiles.some(({ exportFileKind }) => exportFileKind === "montageVideo");
  return (
    <StatusCard
      headingRef={props.headingRef}
      heading={<Trans comment="Room “Ausgabe”: heading of the card of a cancelled export">Ausgabe abgebrochen.</Trans>}
    >
      <p>
        {writtenFileCount === 0 ? (
          <Trans comment="Room “Ausgabe”, card of a cancelled export when nothing was written">
            Es wurde noch nichts in den Ordner geschrieben.
          </Trans>
        ) : (
          <Plural
            comment="Room “Ausgabe”, card of a cancelled export; #, {fileCount}: how many files were written of how many"
            value={writtenFileCount}
            one={`Eine von ${fileCount} Dateien liegt schon im Ordner.`}
            other={`# von ${fileCount} Dateien liegen schon im Ordner.`}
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
      {props.deletedFilesNote}
      <StatusCardActions>
        <ExportAgainButton />
        <DismissOutcomeButton isExportCancelled onDismiss={props.actions.dismissOutcome} />
      </StatusCardActions>
      <ExportBlockedNote exportBlockedReason={props.exportBlockedReason} />
    </StatusCard>
  );
}
