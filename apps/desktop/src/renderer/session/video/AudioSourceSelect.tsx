import { Trans, useLingui } from "@lingui/react/macro";
import { useId, type ReactNode } from "react";
import type { SessionView, SourceView } from "../../../shared/api/index.ts";
import { announce, getTooltipProps, Select, Tooltip } from "../../ui/index.ts";
import { getAudioSourceCandidatesOfSession } from "../audioSources.ts";
import { getFileNameWithoutExtension } from "../../model/index.ts";
import styles from "./AudioSourceSelect.module.css";

/** Properties of `AudioSourceSelect`. */
export interface AudioSourceSelectProps {
  sessionView: Pick<SessionView, "sources">;
  /** The recording whose picture is shown; its own sound is the entry “dieser Aufnahme”. */
  source: SourceView;
  /**
   * Whose sound is heard: the id of `source` or of a recording that runs at the same time; `null` for every recording
   * together (“allen Aufnahmen”), which needs `offersAllRecordings`. An id that is neither shows the first entry.
   */
  audioSourceId: string | null;
  /**
   * Called with the choice: the id of the recording, `null` for “allen Aufnahmen”. The choice is read out
   * (“Ton von A-01”) by the field itself.
   */
  onChoose: (audioSourceId: string | null) => void;
  /**
   * Whether the list begins with “allen Aufnahmen”: where the playback mixes every recording under the playhead (the
   * time axis), not where one recording plays (the room “Transkription”).
   */
  offersAllRecordings?: boolean;
  /** What the tooltip says the choice is for. Without another recording to choose, the tooltip says that instead. */
  hint: ReactNode;
  /**
   * The sentence below the field while the chosen recording is not what is heard (“A-01 läuft hier nicht. …”);
   * `undefined` otherwise. It stands in a live region that is always there.
   */
  notAudibleStatus: ReactNode;
}

/** The value of the entry “allen Aufnahmen”: no recording has an empty id. */
const ALL_RECORDINGS_VALUE = "";

/**
 * “Ton hören von”: the label and the field for choosing whose sound runs with the picture of a recording: its own
 * (“dieser Aufnahme”), that of another recording that runs at the same time and whose original is there (“A-01
 * ZOOM0001”), or, with `offersAllRecordings`, all of them together (“allen Aufnahmen”). Without another recording the
 * field is greyed out and its tooltip says why. The caller holds the choice (`audioSourceId`, `onChoose`), plays it,
 * and says below the field when the chosen recording is not heard (`notAudibleStatus`).
 */
export function AudioSourceSelect(props: AudioSourceSelectProps) {
  const { sessionView, source, audioSourceId } = props;
  const { t } = useLingui();
  const announceAudibleSound = useAnnounceAudibleSoundFunction();
  const selectId = useId();
  const tooltipId = useId();
  const candidateSources = getCandidateSources(sessionView, source);
  const hasCandidates = candidateSources.length > 0;
  const allRecordingsText = t({
    comment:
      "Choice after “Ton hören von” below a video of the time axis in the lightbox: the sound of every recording under the playhead together, as the time axis plays it",
    message: "allen Aufnahmen",
  });
  const isAudioSourceOffered =
    audioSourceId === source.id || candidateSources.some((candidateSource) => candidateSource.id === audioSourceId);
  const firstOptionValue = props.offersAllRecordings ? ALL_RECORDINGS_VALUE : source.id;
  const chooseAudioSource = (chosenValue: string) => {
    const chosenSource = [source, ...candidateSources].find((offeredSource) => offeredSource.id === chosenValue);
    props.onChoose(chosenSource?.id ?? null);
    announceAudibleSound(chosenSource?.label ?? null);
  };
  return (
    <div className={styles.audioSourceSelect}>
      {/* plain: label and field in a row; both name themselves */}
      <div className={styles.choice}>
        <label htmlFor={selectId}>
          <Trans comment="Label of the choice of whose sound runs with the picture of a recording; the choice follows, like “dieser Aufnahme”, “A-01 ZOOM0001” or “allen Aufnahmen”">
            Ton hören von
          </Trans>
        </label>
        <Select
          id={selectId}
          className={styles.select}
          value={isAudioSourceOffered && audioSourceId !== null ? audioSourceId : firstOptionValue}
          disabled={!hasCandidates}
          onChange={(event) => chooseAudioSource(event.target.value)}
          {...getTooltipProps(tooltipId, true)}
        >
          {props.offersAllRecordings && <option value={ALL_RECORDINGS_VALUE}>{allRecordingsText}</option>}
          <option value={source.id}>
            {t({
              comment: "Choice after “Ton hören von”: the sound of the recording whose picture is shown, alone",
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
          <AudioSourceHint hasCandidates={hasCandidates}>{props.hint}</AudioSourceHint>
        </Tooltip>
      </div>
      <p role="status" className={styles.notAudible}>
        {props.notAudibleStatus}
      </p>
    </div>
  );
}

/**
 * What the tooltip of “Ton hören von” says: what the choice is for (`children`, the caller's words), or why there is
 * nothing to choose.
 */
function AudioSourceHint(props: { hasCandidates: boolean; children: ReactNode }) {
  return props.hasCandidates ? (
    props.children
  ) : (
    <Trans comment="Tooltip of the greyed-out choice “Ton hören von”, when no other recording overlaps the shown one in time">
      Keine andere Aufnahme läuft zur selben Zeit.
    </Trans>
  );
}

/**
 * Gives the function that reads out whose sound was chosen (“Ton von A-01”).
 *
 * @returns The function; it takes the short label of the chosen recording, `null` for “allen Aufnahmen”.
 */
function useAnnounceAudibleSoundFunction(): (audioSourceLabel: string | null) => void {
  const { t } = useLingui();
  return (audioSourceLabel) =>
    announce(
      audioSourceLabel === null
        ? t({
            comment: "Read out after “allen Aufnahmen” was chosen under “Ton hören von” below a video in the lightbox",
            message: "Ton von allen Aufnahmen",
          })
        : t({
            comment:
              "Read out after “Ton hören von” was chosen; {audioSourceLabel}: short label of the recording now heard, like A-01",
            message: `Ton von ${audioSourceLabel}`,
          }),
    );
}

/** The other recordings whose sound can be chosen for the shown one, as the files of the session. */
function getCandidateSources(sessionView: Pick<SessionView, "sources">, source: SourceView): SourceView[] {
  return getAudioSourceCandidatesOfSession(sessionView, source).flatMap(
    (recording) => sessionView.sources.find((candidateSource) => candidateSource.id === recording.sourceId) ?? [],
  );
}
