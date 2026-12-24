import { Trans, useLingui } from "@lingui/react/macro";
import type { ReactNode, Ref } from "react";
import { MINUTE_DURATION_MS } from "@feldspur/core/time";
import type { SessionExportOverview } from "../../../../shared/api.ts";
import { CommandButton } from "../../../ui/index.ts";
import { EXPORT_COMMANDS } from "../commands.ts";
import type { ExportRoomActions } from "../exportRoomActions.ts";
import { MontageIdText } from "../MontageIdText.tsx";
import { formatEstimatedDuration } from "../exportTexts.ts";
import { DeletedFilesNote } from "./DeletedFilesNote.tsx";
import { ExportElsewhereNote } from "./ExportElsewhereNote.tsx";
import { ExportBlockedNote, StatusCard, StatusCardActions, StatusCardNote, StatusCardSection } from "./StatusCard.tsx";

/**
 * How long the next export takes, below the button “Ausgeben”: with the montage video the estimate and why; without
 * it that the viewer is missing then; without a learned duration only that the video takes longest.
 */
function NextExportDurationNote(props: { sessionExportOverview: SessionExportOverview; includesVideo: boolean }) {
  const { i18n } = useLingui();
  const { nextExportDurationMs } = props.sessionExportOverview;
  if (!props.includesVideo) {
    // Without the video only small files are written: about a minute, also where nothing was learned yet.
    const estimatedDuration = formatEstimatedDuration(nextExportDurationMs ?? MINUTE_DURATION_MS, i18n);
    return (
      <StatusCardNote>
        <Trans comment="Room “Ausgabe”, below “Ausgeben” while the montage video is not chosen; {estimatedDuration}: like “1 Minute”">
          Ohne Montagevideo dauert es etwa {estimatedDuration}. Den Viewer gibt es dann nicht: Wer mitlesen soll,
          braucht MAXQDA oder Word.
        </Trans>
      </StatusCardNote>
    );
  }
  const estimatedDuration = nextExportDurationMs === null ? null : formatEstimatedDuration(nextExportDurationMs, i18n);
  return (
    <StatusCardNote>
      {estimatedDuration ? (
        <Trans comment="Room “Ausgabe”, below “Ausgeben”; {estimatedDuration}: like “20 Minuten”">
          Dauert etwa {estimatedDuration}, vor allem wegen des Montagevideos. Du kannst währenddessen weiterarbeiten.
        </Trans>
      ) : (
        <Trans comment="Room “Ausgabe”, below “Ausgeben” while this computer has not rendered a montage video yet">
          Das Montagevideo braucht am längsten. Du kannst währenddessen weiterarbeiten.
        </Trans>
      )}
    </StatusCardNote>
  );
}

/**
 * The card of a session of which nothing lies in the export folder (design `ordner-erste`): “Noch nicht ausgegeben.”,
 * or for a folder chosen anew “In diesen Ordner noch nicht ausgegeben.” with where the last export lies; then what the list on
 * the left means, the montage ID of the state as it is, the main button “Ausgeben” and how long it takes.
 *
 * @param props.openPointsNote The sentence about open points of the time axis; nothing while none are open.
 */
export function NeverExportedCard(props: {
  sessionExportOverview: SessionExportOverview;
  includesVideo: boolean;
  /** Why “Ausgeben” is off while another session is being exported; `undefined`: it is not. */
  exportBlockedReason: string | undefined;
  openPointsNote: ReactNode;
  actions: ExportRoomActions;
  headingRef: Ref<HTMLHeadingElement>;
}) {
  const { lastExportElsewhere } = props.sessionExportOverview;
  return (
    <StatusCard
      headingRef={props.headingRef}
      heading={
        lastExportElsewhere ? (
          <Trans comment="Room “Ausgabe”: heading of the card of a session that was exported before, but not into the export folder chosen now">
            In diesen Ordner noch nicht ausgegeben.
          </Trans>
        ) : (
          <Trans comment="Room “Ausgabe”: heading of the card of a session never exported">
            Noch nicht ausgegeben.
          </Trans>
        )
      }
    >
      {lastExportElsewhere && <ExportElsewhereNote exportElsewhere={lastExportElsewhere} actions={props.actions} />}
      <p>
        <Trans comment="Room “Ausgabe”, card of a session never exported">
          Links steht, was in den Ordner kommt. Was ein Häkchen hat, wird geschrieben, alles andere lässt du weg.
        </Trans>
      </p>
      <StatusCardSection
        caption={
          <Trans comment="Room “Ausgabe”: caption above the montage ID of the session as it is now">
            Montage-ID dieses Stands
          </Trans>
        }
      >
        <MontageIdText montageId={props.sessionExportOverview.montageId} />
        <StatusCardNote>
          <Trans comment="Room “Ausgabe”, below the montage ID of a session never exported">
            Sie gehört zu genau diesem Stand von Zeitachse und Transkript. Mit ihr zitierst du später.
          </Trans>
        </StatusCardNote>
      </StatusCardSection>
      {/* Files of Feldspur can lie in the folder although the project knows of no export there. */}
      <DeletedFilesNote plannedExportFiles={props.sessionExportOverview.plannedExportFiles} />
      <StatusCardActions>
        <CommandButton command={EXPORT_COMMANDS.startExport} variant="primary" />
      </StatusCardActions>
      <ExportBlockedNote exportBlockedReason={props.exportBlockedReason} />
      <NextExportDurationNote sessionExportOverview={props.sessionExportOverview} includesVideo={props.includesVideo} />
      {props.openPointsNote}
    </StatusCard>
  );
}
