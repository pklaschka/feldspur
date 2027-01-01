import { Trans } from "@lingui/react/macro";
import type { SessionView, SourceView } from "../../../../shared/api/index.ts";
import { AudioSourceSelect } from "../../../session/index.ts";
import { getAudioSourceCandidatesOfSession } from "../../../model/index.ts";
import { type RecordingPlayer, useRecordingPlayerValue } from "../recordingPlayer/index.ts";

/** Properties of `AudioSourceChoice`. */
export interface AudioSourceChoiceProps {
  sessionView: SessionView;
  /** The open recording. */
  source: SourceView;
  player: RecordingPlayer;
}

/**
 * “Ton hören von”: the choice of whose sound runs with the picture of the open recording: its own (“dieser
 * Aufnahme”) or that of another recording that runs at the same time (“A-01 ZOOM0001”), in the field `session` shares
 * with the time axis (`AudioSourceSelect`). Without such a recording the field is greyed out and says why. Below it, a
 * line says so while the chosen recording does not run at the point heard and the own sound plays instead (“A-01 läuft
 * hier nicht. Du hörst V-02.”). Lines are always written into the open recording, whoever is heard.
 */
export function AudioSourceChoice({ sessionView, source, player }: AudioSourceChoiceProps) {
  const audioSourceId = useRecordingPlayerValue(player, (snapshot) => snapshot.audioSourceId);
  const isAudioSourceCovering = useRecordingPlayerValue(player, (snapshot) => snapshot.isAudioSourceCovering);
  // Only a recording the field offers can be the one that does not run here.
  const isOtherRecordingChosen = getAudioSourceCandidatesOfSession(sessionView, source).some(
    (recording) => recording.sourceId === audioSourceId,
  );
  const audioSourceLabel = sessionView.sources.find((otherSource) => otherSource.id === audioSourceId)?.label;
  const ownLabel = source.label;
  return (
    <AudioSourceSelect
      sessionView={sessionView}
      source={source}
      audioSourceId={audioSourceId}
      // The room has no “allen Aufnahmen”, so the choice is always a recording.
      onChoose={(audibleSourceId) => player.setAudioSource(audibleSourceId ?? source.id)}
      hint={
        <Trans comment="Tooltip of the choice “Ton hören von” in the room “Transkription”">
          Wenn ein anderes Gerät besser zu verstehen ist, hörst du dessen Ton zu diesem Bild
        </Trans>
      }
      notAudibleStatus={
        isOtherRecordingChosen && !isAudioSourceCovering ? (
          <Trans comment="Below “Ton hören von” in the room “Transkription”, while the chosen other recording does not run at the point heard; {audioSourceLabel}: its short label, like A-01; {ownLabel}: short label of the open recording, like V-02">
            {audioSourceLabel} läuft hier nicht. Du hörst {ownLabel}.
          </Trans>
        ) : undefined
      }
    />
  );
}
