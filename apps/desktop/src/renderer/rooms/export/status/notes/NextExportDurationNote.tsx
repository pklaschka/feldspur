import { Trans, useLingui } from "@lingui/react/macro";
import { MINUTE_DURATION_MS } from "@feldspur/core/time";
import type { SessionExportOverview } from "../../../../../shared/api/index.ts";
import { formatEstimatedDuration } from "../../exportTexts/index.ts";
import { StatusCardNote } from "../StatusCard.tsx";

/**
 * How long the next export takes, below the button “Ausgeben”: with the montage video the estimate and why; without
 * it that the viewer is missing then; without a learned duration only that the video takes longest.
 */
export function NextExportDurationNote(props: {
  sessionExportOverview: SessionExportOverview;
  includesVideo: boolean;
}) {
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
