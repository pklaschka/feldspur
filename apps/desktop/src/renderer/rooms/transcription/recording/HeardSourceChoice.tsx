import { Trans, useLingui } from "@lingui/react/macro";
import { useId } from "react";
import type { SessionView, SourceView } from "../../../../shared/api.ts";
import { getPlayableRecordings } from "../../../session/index.ts";
import { announce, Select, Tooltip, getTooltipProps } from "../../../ui/index.ts";
import { getHeardSourceCandidates } from "./heardSources.ts";
import type { RecordingPlayer } from "./recordingPlayer.ts";
import { useRecordingPlayerValue } from "./useRecordingPlayerValue.ts";
import styles from "./HeardSourceChoice.module.css";

const getFileNameWithoutExtension = (fileName: string) => fileName.replace(/\.[^.]+$/, "");

/** Properties of `HeardSourceChoice`. */
export interface HeardSourceChoiceProps {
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
export function HeardSourceChoice({ sessionView, source, player }: HeardSourceChoiceProps) {
  const { t } = useLingui();
  const selectId = useId();
  const tooltipId = useId();
  const heardSourceId = useRecordingPlayerValue(player, (snapshot) => snapshot.heardSourceId);
  const isHeardSourceCovering = useRecordingPlayerValue(player, (snapshot) => snapshot.isHeardSourceCovering);
  const candidateSources = getHeardSourceCandidates(source, getPlayableRecordings(sessionView)).flatMap(
    (recording) => sessionView.sources.find((candidateSource) => candidateSource.id === recording.sourceId) ?? [],
  );
  const heardSource = candidateSources.find((candidateSource) => candidateSource.id === heardSourceId);
  const hasCandidates = candidateSources.length > 0;
  const chooseHeardSource = (chosenSourceId: string) => {
    player.setHeardSource(chosenSourceId);
    const chosenSource = candidateSources.find((candidateSource) => candidateSource.id === chosenSourceId);
    const heardLabel = (chosenSource ?? source).label;
    announce(
      t({
        comment:
          "Read out after “Ton hören von” was chosen in the room “Transkription”; {heardLabel}: short label of the recording now heard, like A-01",
        message: `Ton von ${heardLabel}`,
      }),
    );
  };
  const ownLabel = source.label;
  const heardLabel = heardSource?.label;
  return (
    <div className={styles.heardSourceChoice}>
      <div className={styles.choice}>
        <label htmlFor={selectId}>
          <Trans comment="Label of the choice in the room “Transkription” of whose sound runs with the picture of the open recording; the choice follows, like “dieser Aufnahme” or “A-01 ZOOM0001”">
            Ton hören von
          </Trans>
        </label>
        <Select
          id={selectId}
          className={styles.select}
          value={heardSource ? heardSourceId : source.id}
          disabled={!hasCandidates}
          onChange={(event) => chooseHeardSource(event.target.value)}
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
          {hasCandidates ? (
            <Trans comment="Tooltip of the choice “Ton hören von” in the room “Transkription”">
              Wenn ein anderes Gerät besser zu verstehen ist, hörst du dessen Ton zu diesem Bild
            </Trans>
          ) : (
            <Trans comment="Tooltip of the greyed-out choice “Ton hören von” in the room “Transkription”, when no other recording overlaps the open one in time">
              Keine andere Aufnahme läuft zur selben Zeit.
            </Trans>
          )}
        </Tooltip>
      </div>
      <p role="status" className={styles.notCovering}>
        {heardLabel !== undefined && !isHeardSourceCovering && (
          <Trans comment="Below “Ton hören von” in the room “Transkription”, while the chosen other recording does not run at the point heard; {heardLabel}: its short label, like A-01; {ownLabel}: short label of the open recording, like V-02">
            {heardLabel} läuft hier nicht. Du hörst {ownLabel}.
          </Trans>
        )}
      </p>
    </div>
  );
}
