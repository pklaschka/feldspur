/**
 * The note in the lead of the room “Vorschau” that the episodes shown may still change. The montage is cut as an export
 * would cut it now: by when recordings run. Idle gaps inside a recording end an episode as well, and only the audio
 * analysis finds them. Before the first one is analysed the time axis draws no episodes at all (`SessionView.episodes` is
 * `null`); its row “Episoden” offers to measure as long as one is missing.
 */
import { Trans } from "@lingui/react/macro";
import { Link } from "@tanstack/react-router";
import type { SessionView } from "../../../shared/api/index.ts";
import { Badge } from "../../ui/index.ts";
import { getTimelineRoomAddress } from "./model/index.ts";
import { areEpisodesProvisional } from "../../model/index.ts";

/** Says that the episodes are provisional while a sound track is not analysed yet; otherwise nothing. */
export function ProvisionalEpisodesNote({ sessionView }: { sessionView: SessionView }) {
  if (!areEpisodesProvisional(sessionView)) return null;
  return (
    <>
      <Badge>
        <Trans comment="Badge in the room “Vorschau”: the episodes shown may still change, because quiet stretches inside the recordings are only found when the sound tracks are measured (room “Zeitachse”)">
          Episoden vorläufig, bis die Tonspuren gemessen sind
        </Trans>
      </Badge>
      <Link {...getTimelineRoomAddress(sessionView.session.id)}>
        <Trans comment="Link in the room “Vorschau” behind the badge “Episoden vorläufig, bis die Tonspuren gemessen sind”: leads to the time axis, whose row “Episoden” measures them">
          Auf der Zeitachse messen
        </Trans>
      </Link>
    </>
  );
}
