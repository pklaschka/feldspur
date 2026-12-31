import { Trans, useLingui } from "@lingui/react/macro";
import type { WaveformScale } from "@feldspur/core/waveform";
import { useMediaAddress } from "../../../../../platform/index.ts";
import { Button, FieldGroup, Segmented } from "../../../../../ui/index.ts";
import { UnplayableRecordingStatus } from "../../../../../session/index.ts";
import { getRefinementStereoPair, LISTEN_DURATION_MS, type VisibleDuration } from "./anchorRefinement.ts";
import { useStereoPairPlayer } from "../stereoPairCheck/index.ts";
import type { AnchorRefinement } from "../../../model/index.ts";
import styles from "./AnchorRefinementControls.module.css";

/** Properties of `AnchorRefinementControls`. */
export interface AnchorRefinementControlsProps {
  anchorRefinement: AnchorRefinement;
  refinementOffsetMs: number;
  visibleDuration: VisibleDuration;
  onVisibleDurationChange: (visibleDuration: VisibleDuration) => void;
  scale: WaveformScale;
  onScaleChange: (scale: WaveformScale) => void;
  isAligning: boolean;
  onAlignAutomatically: () => void;
}

/**
 * The row below the waveforms: how much they show (“Ausschnitt”), how their height is scaled, “Automatisch ausrichten”,
 * and “Anhören”, which plays a short stretch around the moment with the recording that stands still in the left ear
 * and the moved one in the right. Each choice is a group named by its legend (`FieldGroup`). The two players only
 * sound; they live here with their button. A file that cannot be played is named below the row, as in “Zur Kontrolle
 * anhören”, and “Anhören” rests.
 */
export function AnchorRefinementControls(props: AnchorRefinementControlsProps) {
  const { t } = useLingui();
  return (
    <div className={styles.anchorRefinementControls}>
      <VisibleDurationChoice visibleDuration={props.visibleDuration} onChange={props.onVisibleDurationChange} />
      <ScaleChoice scale={props.scale} onChange={props.onScaleChange} />
      <Button
        size="sm"
        aria-disabled={props.isAligning || undefined}
        tooltip={t({
          comment: "Tooltip of “Automatisch ausrichten” in fine alignment",
          message: "Schiebt die Umrisslinie auf den nächsten passenden Ausschlag",
        })}
        onClick={props.onAlignAutomatically}
      >
        <Trans comment="Button in fine alignment: lets Feldspur move the dragged waveform onto the nearest match">
          Automatisch ausrichten
        </Trans>
      </Button>
      <ListenControls anchorRefinement={props.anchorRefinement} refinementOffsetMs={props.refinementOffsetMs} />
    </div>
  );
}

/** The choice “Ausschnitt”: how many seconds the waveforms show. */
function VisibleDurationChoice(props: {
  visibleDuration: VisibleDuration;
  onChange: (visibleDuration: VisibleDuration) => void;
}) {
  const { t } = useLingui();
  const visibleDurationLabel = t({
    comment: "Label of the choice in fine alignment of how much time the waveforms show",
    message: "Ausschnitt",
  });
  return (
    <FieldGroup label={visibleDurationLabel} className={styles.choice}>
      <Segmented
        size="sm"
        label={visibleDurationLabel}
        value={props.visibleDuration}
        onChange={props.onChange}
        choices={[
          // lingui-set comment="Choice of “Ausschnitt” in fine alignment: how many seconds the waveforms show"
          { value: "fifthOfASecond", label: t`0,2 s` },
          { value: "oneSecond", label: t`1 s` },
          { value: "fiveSeconds", label: t`5 s` },
          { value: "thirtySeconds", label: t`30 s` },
          // lingui-reset
        ]}
      />
    </FieldGroup>
  );
}

/** The choice “Skala”: the height of the waveforms in decibels, where quiet parts stay visible, or as measured. */
function ScaleChoice(props: { scale: WaveformScale; onChange: (scale: WaveformScale) => void }) {
  const { t } = useLingui();
  const scaleLabel = t({
    comment: "Label of the choice in fine alignment of how the height of the waveforms is scaled",
    message: "Skala",
  });
  return (
    <FieldGroup label={scaleLabel} className={styles.choice}>
      <Segmented
        size="sm"
        label={scaleLabel}
        value={props.scale}
        onChange={props.onChange}
        choices={[
          {
            value: "log",
            label: t({
              comment: "Choice of “Skala” in fine alignment: decibels, quiet parts stay visible",
              message: "dB",
            }),
          },
          {
            value: "linear",
            label: t({ comment: "Choice of “Skala” in fine alignment: heights as measured", message: "linear" }),
          },
        ]}
      />
    </FieldGroup>
  );
}

/**
 * “Anhören” with its hint and its two players, which only sound: the recording that stands still in the left ear, the
 * moved one in the right. A file that cannot be played is named below, and the button rests.
 */
function ListenControls(props: { anchorRefinement: AnchorRefinement; refinementOffsetMs: number }) {
  const getMediaAddress = useMediaAddress();
  const stereoPair = getRefinementStereoPair(props.anchorRefinement, props.refinementOffsetMs);
  const pairPlayer = useStereoPairPlayer(stereoPair, { autoStart: false, listenDurationMs: LISTEN_DURATION_MS });
  const leftLabel = stereoPair.left.label;
  const rightLabel = stereoPair.right.label;
  return (
    <>
      <Button
        size="sm"
        icon="headphones"
        disabled={pairPlayer.unplayableRecording !== null}
        onClick={pairPlayer.restart}
      >
        <Trans comment="Button in fine alignment: plays a short stretch of both recordings; {leftLabel}, {rightLabel}: short labels of the recordings">
          Anhören: {leftLabel} linkes Ohr, {rightLabel} rechtes
        </Trans>
      </Button>
      <p className={styles.hint}>
        <Trans comment="Beside “Anhören” in fine alignment: how to tell by ear that the waveforms lie right">
          Liegen sie richtig, verschmelzen beide zu einem Klang.
        </Trans>
      </p>
      <audio
        {...pairPlayer.leftPlayerProps}
        src={getMediaAddress(stereoPair.left.sourceId)}
        crossOrigin="anonymous"
        preload="auto"
      />
      <audio
        {...pairPlayer.rightPlayerProps}
        src={getMediaAddress(stereoPair.right.sourceId)}
        crossOrigin="anonymous"
        preload="auto"
      />
      <UnplayableRecordingStatus
        className={styles.unplayableRecordingStatus}
        unplayableRecording={pairPlayer.unplayableRecording}
        consequenceSentence={
          <Trans comment="In fine alignment, after the sentence “… lässt sich nicht abspielen.”">
            Ohne beide Aufnahmen lässt sich nichts anhören. Die Wellen kannst du trotzdem übereinanderlegen.
          </Trans>
        }
      />
    </>
  );
}
