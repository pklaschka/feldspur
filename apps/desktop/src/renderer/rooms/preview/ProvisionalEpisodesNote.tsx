/**
 * The note in the lead of the room “Vorschau” that the episodes shown may still change. The montage is cut as an export
 * would cut it now: by when recordings run. Idle gaps inside a recording end an episode as well, and only the audio
 * analysis finds them. Until then the time axis draws no episodes at all (`SessionView.episodes` is `null`).
 */
import { Trans } from "@lingui/react/macro";
import type { SessionView } from "../../../shared/api.ts";
import { Badge } from "../../ui/index.ts";

const hasRecording = (sessionView: SessionView) =>
  sessionView.sources.some((source) => source.kind === "audio" || source.kind === "video");

/** Says that the episodes are provisional while no sound track is analysed yet; otherwise nothing. */
export function ProvisionalEpisodesNote({ sessionView }: { sessionView: SessionView }) {
  const isProvisional = sessionView.session.episodes && sessionView.episodes === null && hasRecording(sessionView);
  if (!isProvisional) return null;
  return (
    <Badge>
      <Trans comment="Badge in the room “Vorschau”: the episodes shown may still change, because quiet stretches inside the recordings are only found when the sound tracks are analysed (room “Zeitachse”)">
        Episoden vorläufig, bis die Tonspuren ausgewertet sind
      </Trans>
    </Badge>
  );
}
