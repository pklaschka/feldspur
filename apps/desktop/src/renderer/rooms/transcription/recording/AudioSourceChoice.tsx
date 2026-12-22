import { Trans, useLingui } from "@lingui/react/macro";
import { useId } from "react";
import type { SessionView, SourceView } from "../../../../shared/api.ts";
import { announce, Select, Tooltip, getTooltipProps } from "../../../ui/index.ts";
import { getAudioSourceCandidatesOfSession } from "./audioSources.ts";
import type { RecordingPlayer } from "./recordingPlayer.ts";
import { useRecordingPlayerValue } from "./useRecordingPlayerValue.ts";
import styles from "./AudioSourceChoice.module.css";

const getFileNameWithoutExtension = (fileName: string) => fileName.replace(/\.[^.]+$/, "");

/** The other recordings whose sound can be chosen for the open one, as the files of the session. */
const getCandidateSources = (sessionView: SessionView, source: SourceView): SourceView[] =>
  getAudioSourceCandidatesOfSession(sessionView, source).flatMap(
    (recording) => sessionView.sources.find((candidateSource) => candidateSource.id === recording.sourceId) ?? [],
  );

/** Properties of `AudioSourceChoice`. */
export interface AudioSourceChoiceProps {
  sessionView: SessionView;
  /** The open recording. */
  source: SourceView;
  player: RecordingPlayer;
}

/**
 * “Ton hören von”: the choice of whose sound runs with the picture of the open recording: its own (“dieser
 * Aufnahme”) or that of another recording that runs at the same time (“A-01 ZOOM0001”). Without such a recording the
 * field is greyed out and says why. Below it, a line says so while the chosen recording does not run at the point
 * heard and the own sound plays instead (“A-01 läuft hier nicht. Du hörst V-02.”). Lines are always written into the
 * open recording, whoever is heard.
 */
export function AudioSourceChoice({ sessionView, source, player }: AudioSourceChoiceProps) {
  const { t } = useLingui();
  const selectId = useId();
  const tooltipId = useId();
  const audioSourceId = useRecordingPlayerValue(player, (snapshot) => snapshot.audioSourceId);
  const isAudioSourceCovering = useRecordingPlayerValue(player, (snapshot) => snapshot.isAudioSourceCovering);
  const candidateSources = getCandidateSources(sessionView, source);
  const audioSource = candidateSources.find((candidateSource) => candidateSource.id === audioSourceId);
  const hasCandidates = candidateSources.length > 0;
  const chooseAudioSource = (chosenSourceId: string) => {
    player.setAudioSource(chosenSourceId);
    const chosenSource = candidateSources.find((candidateSource) => candidateSource.id === chosenSourceId);
    const audioSourceLabel = (chosenSource ?? source).label;
    announce(
      t({
        comment:
          "Read out after “Ton hören von” was chosen in the room “Transkription”; {audioSourceLabel}: short label of the recording now heard, like A-01",
        message: `Ton von ${audioSourceLabel}`,
      }),
    );
  };
  return (
    <div className={styles.audioSourceChoice}>
      <div className={styles.choice}>
        <label htmlFor={selectId}>
          <Trans comment="Label of the choice in the room “Transkription” of whose sound runs with the picture of the open recording; the choice follows, like “dieser Aufnahme” or “A-01 ZOOM0001”">
            Ton hören von
          </Trans>
        </label>
        <Select
          id={selectId}
          className={styles.select}
          value={audioSource ? audioSourceId : source.id}
          disabled={!hasCandidates}
          onChange={(event) => chooseAudioSource(event.target.value)}
          {...getTooltipProps(tooltipId, true)}
        >
          <option value={source.id}>
            {t({
              comment: "Choice after “Ton hören von” in the room “Transkription”: the open recording's own sound",
              message: "dieser Aufnahme",
            })}
          </option>
          {candidateSources.map((candidateSource) => (
            <option key={candidateSource.id} value={candidateSource.id}>
              {candidateSource.label} {getFileNameWithoutExtension(candidateSource.fileName)}
            </option>
          ))}
        </Select>
        <Tooltip id={tooltipId} describes>
          <AudioSourceHint hasCandidates={hasCandidates} />
        </Tooltip>
      </div>
      <AudioSourceStatus
        audioSourceLabel={audioSource && !isAudioSourceCovering ? audioSource.label : undefined}
        ownLabel={source.label}
      />
    </div>
  );
}

/** What the tooltip of “Ton hören von” says: what the choice is for, or why there is nothing to choose. */
function AudioSourceHint(props: { hasCandidates: boolean }) {
  return props.hasCandidates ? (
    <Trans comment="Tooltip of the choice “Ton hören von” in the room “Transkription”">
      Wenn ein anderes Gerät besser zu verstehen ist, hörst du dessen Ton zu diesem Bild
    </Trans>
  ) : (
    <Trans comment="Tooltip of the greyed-out choice “Ton hören von” in the room “Transkription”, when no other recording overlaps the open one in time">
      Keine andere Aufnahme läuft zur selben Zeit.
    </Trans>
  );
}

/**
 * The line below the choice, a live region that is always there: says that the chosen recording does not run at the
 * point heard and whose sound plays instead; empty otherwise.
 *
 * @param props.audioSourceLabel Short label of the chosen recording while it does not run here; `undefined` otherwise.
 * @param props.ownLabel Short label of the open recording.
 */
function AudioSourceStatus({ audioSourceLabel, ownLabel }: { audioSourceLabel: string | undefined; ownLabel: string }) {
  return (
    <p role="status" className={styles.notCovering}>
      {audioSourceLabel !== undefined && (
        <Trans comment="Below “Ton hören von” in the room “Transkription”, while the chosen other recording does not run at the point heard; {audioSourceLabel}: its short label, like A-01; {ownLabel}: short label of the open recording, like V-02">
          {audioSourceLabel} läuft hier nicht. Du hörst {ownLabel}.
        </Trans>
      )}
    </p>
  );
}
