import { Trans, useLingui } from "@lingui/react/macro";
import type { WaveformScale } from "@feldspur/core/waveform";
import { useMediaAddress } from "../../platform/index.ts";
import { Button, FieldGroup, Segmented } from "../../ui/index.ts";
import {
  getRefinementStereoPair,
  LISTEN_DURATION_MS,
  type AnchorRefinement,
  type VisibleDuration,
} from "./anchorRefinement.ts";
import { UnplayableRecordingStatus } from "./UnplayableRecordingStatus.tsx";
import { useStereoPairPlayer } from "./useStereoPairPlayer.ts";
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
// long-function: one row of controls, read left to right as it stands on the screen
export function AnchorRefinementControls(props: AnchorRefinementControlsProps) {
  const { t } = useLingui();
  const getMediaAddress = useMediaAddress();
  const pair = getRefinementStereoPair(props.anchorRefinement, props.refinementOffsetMs);
  const pairPlayer = useStereoPairPlayer(pair, { autoStart: false, listenDurationMs: LISTEN_DURATION_MS });
  const leftLabel = pair.left.label;
  const rightLabel = pair.right.label;
  const visibleDurationLabel = t({
    comment: "Label of the choice in fine alignment of how much time the waveforms show",
    message: "Ausschnitt",
  });
  const scaleLabel = t({
    comment: "Label of the choice in fine alignment of how the height of the waveforms is scaled",
    message: "Skala",
  });
  return (
    <div className={styles.anchorRefinementControls}>
      <FieldGroup label={visibleDurationLabel} className={styles.choice}>
        <Segmented
          size="sm"
          label={visibleDurationLabel}
          value={props.visibleDuration}
          onChange={props.onVisibleDurationChange}
          options={[
            // lingui-set comment="Choice of “Ausschnitt” in fine alignment: how many seconds the waveforms show"
            { value: "oneSecond", label: t`1 s` },
            { value: "fiveSeconds", label: t`5 s` },
            { value: "thirtySeconds", label: t`30 s` },
            // lingui-reset
          ]}
        />
      </FieldGroup>
      <FieldGroup label={scaleLabel} className={styles.choice}>
        <Segmented
          size="sm"
          label={scaleLabel}
          value={props.scale}
          onChange={props.onScaleChange}
          options={[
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
      <Button
        size="sm"
        aria-disabled={props.isAligning || undefined}
        tooltip={t({
          comment: "Tooltip of “Automatisch ausrichten” in fine alignment",
          message: "Schiebt die untere Welle auf den nächsten passenden Ausschlag",
        })}
        onClick={props.onAlignAutomatically}
      >
        <Trans comment="Button in fine alignment: lets Feldspur move the lower waveform onto the nearest match">
          Automatisch ausrichten
        </Trans>
      </Button>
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
        src={getMediaAddress(pair.left.sourceId)}
        crossOrigin="anonymous"
        preload="auto"
      />
      <audio
        {...pairPlayer.rightPlayerProps}
        src={getMediaAddress(pair.right.sourceId)}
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
    </div>
  );
}
