/**
 * The two controls of a video shown large that only the room “Transkription” can set: the tempo and whose sound is
 * heard. Where another room shows the video large they stand in the same place, resting, and say that only that room offers them.
 */
import { Trans, useLingui } from "@lingui/react/macro";
import { useId } from "react";
import { Button, getTooltipProps, Tooltip } from "../../ui/index.ts";
import styles from "./TranscriptionOnlyControls.module.css";

/** The tempo every playback outside the room “Transkription” has: the recording's own. */
const OWN_PLAYBACK_RATE = 1;

/**
 * “Tempo 1,0×”, resting: the button keeps its place after “+ 5 s” and takes the focus, but opens nothing
 * (`aria-disabled`); its tooltip says that only the room “Transkription” offers another tempo.
 */
export function RestingPlaybackRate({ className }: { className?: string }) {
  const { i18n } = useLingui();
  const tooltipId = useId();
  const playbackRateText = `${i18n.number(OWN_PLAYBACK_RATE, { minimumFractionDigits: 1 })}×`;
  return (
    <>
      <Button className={className} iconEnd="chevron" aria-disabled="true" {...getTooltipProps(tooltipId, true)}>
        <Trans comment="Resting button below a video shown large outside the room “Transkription”: the tempo of the playback, which cannot be changed here; {playbackRateText}: the tempo, always 1,0×">
          Tempo {playbackRateText}
        </Trans>
      </Button>
      <Tooltip id={tooltipId} describes>
        <Trans comment="Tooltip of the resting button “Tempo 1,0×” below a video shown large outside the room “Transkription”: playing slower or faster is a function of that room alone, not a setting made there for all rooms">
          Ein anderes Tempo gibt es nur im Raum „Transkription“.
        </Trans>
      </Tooltip>
    </>
  );
}

/**
 * “Ton hören von dieser Aufnahme”, resting: label and button stand where the room “Transkription” has its choice;
 * the button takes the focus but opens nothing (`aria-disabled`), and its tooltip says that only the room “Transkription” plays another recording's sound.
 */
export function RestingAudioSourceChoice() {
  const labelId = useId();
  const buttonId = useId();
  const tooltipId = useId();
  return (
    <div className={styles.transcriptionOnlyControls}>
      <label id={labelId} htmlFor={buttonId}>
        <Trans comment="Label of the resting choice below a video shown large outside the room “Transkription”: whose sound runs with the picture; the choice follows, always “dieser Aufnahme”">
          Ton hören von
        </Trans>
      </label>
      <Button
        id={buttonId}
        size="sm"
        iconEnd="chevron"
        aria-disabled="true"
        aria-labelledby={`${labelId} ${buttonId}`}
        {...getTooltipProps(tooltipId, true)}
      >
        <Trans comment="Resting choice after “Ton hören von” below a video shown large outside the room “Transkription”: the recording's own sound">
          dieser Aufnahme
        </Trans>
      </Button>
      <Tooltip id={tooltipId} describes>
        <Trans comment="Tooltip of the resting choice “Ton hören von dieser Aufnahme” below a video shown large outside the room “Transkription”: hearing another recording's sound with the picture is a function of that room alone, not a setting made there for all rooms">
          Den Ton einer anderen Aufnahme hörst du nur im Raum „Transkription“.
        </Trans>
      </Tooltip>
    </div>
  );
}
