import type { MessageDescriptor } from "@lingui/core";
import { msg } from "@lingui/core/macro";
import { Trans, useLingui } from "@lingui/react/macro";
import { type ReactNode, useEffect, useRef } from "react";
import { useMediaAddress } from "../../../../../platform/index.ts";
import { Button } from "../../../../../ui/index.ts";
import { UnplayableRecordingStatus } from "../../../../../session/index.ts";
import type { StereoPair, StereoPairSide } from "../../../model/index.ts";
import { TaskPanelFlowHeader } from "../../taskParts/index.ts";
import type { useStereoPairPlayer } from "./useStereoPairPlayer.ts";
import styles from "./StereoPairCheck.module.css";

/** Properties of `StereoPairCheck`. */
export interface StereoPairCheckProps {
  /** The two recordings that sound together. */
  pair: StereoPair;
  /** The players of the pair, from `useStereoPairPlayer(pair)` in the flow that shows this pane. */
  pairPlayer: StereoPairPlayer;
  /** What is listened to, in a sentence: the text of the pane's heading. */
  heading: ReactNode;
  /** What is to be heard and how to tell whether it fits, below the heading. */
  hint: ReactNode;
  /** A sentence that follows “… lässt sich nicht abspielen.”: what cannot be done without both recordings. */
  unplayableConsequenceSentence: ReactNode;
  /** The buttons of the flow, below the two lines that say which recording sounds in which ear. */
  children: ReactNode;
}

/** What `useStereoPairPlayer` hands to the pane that shows its two players. */
type StereoPairPlayer = ReturnType<typeof useStereoPairPlayer>;

/** Where each recording of the pair sounds, in the words of the list below the hint. */
const EAR_TEXTS = {
  // lingui-set comment="In the pane “Zur Kontrolle anhören” next to a recording: where it sounds"
  left: msg`im linken Ohr`,
  right: msg`im rechten Ohr`,
  // lingui-reset
} as const satisfies Record<keyof StereoPair, MessageDescriptor>;

/**
 * The pane “Zur Kontrolle anhören” in the task panel, as `ProposalCheckFlow` (a suggestion) and `AnchorCheckFlow` (a
 * set anchor) share it: two recordings sound together, the reference in the left ear and the other in the right.
 * Beside the picture of the recording (a video shows it) stand what is listened to, which recording is in which
 * ear, and the flow's buttons. A file that cannot be played is named, in a live region that is always there. The
 * heading takes the focus as the pane appears; it sits below the title “Zur Kontrolle anhören” (`h2`) in the head
 * of the task panel.
 */
export function StereoPairCheck(props: StereoPairCheckProps) {
  const { pair, pairPlayer, unplayableConsequenceSentence } = props;
  const heading = useRef<HTMLHeadingElement>(null);
  // Syncs the focus with the pane appearing: its heading takes it.
  useEffect(() => heading.current?.focus(), []);
  return (
    <div className={styles.stereoPairCheck}>
      <StereoPairCheckPlayers
        pair={pair}
        leftPlayerProps={pairPlayer.leftPlayerProps}
        rightPlayerProps={pairPlayer.rightPlayerProps}
      />
      <div className={styles.text}>
        <h3 ref={heading} tabIndex={-1} className={styles.heading}>
          {props.heading}
        </h3>
        <p className={styles.hint}>{props.hint}</p>
        <ul className={styles.ears}>
          <EarLine recording={pair.left} ear="left" />
          <EarLine recording={pair.right} ear="right" />
        </ul>
        <UnplayableRecordingStatus
          unplayableRecording={pairPlayer.unplayableRecording}
          consequenceSentence={unplayableConsequenceSentence}
        />
        <div className={styles.actions}>{props.children}</div>
      </div>
    </div>
  );
}

/** “Noch einmal anhören”: lets the two recordings sound again from their starting points. */
export function ListenAgainButton({ pairPlayer }: { pairPlayer: StereoPairPlayer }) {
  return (
    <Button
      size="sm"
      variant="ghost"
      icon="play"
      disabled={pairPlayer.unplayableRecording !== null}
      onClick={pairPlayer.restart}
    >
      <Trans comment="Button in the pane “Zur Kontrolle anhören”: lets the two recordings sound again from the start">
        Noch einmal anhören
      </Trans>
    </Button>
  );
}

/**
 * The title in the head of the task panel while this pane is shown, for both flows (`ProposalCheckFlow`,
 * `AnchorCheckFlow`), in place of the tools of the task (`DeviceClockTaskTools`).
 */
export function StereoPairCheckHeader() {
  return (
    <TaskPanelFlowHeader
      title={
        <Trans comment="Title in the head of the task panel while the two recordings of a suggestion or of a set anchor sound together">
          Zur Kontrolle anhören
        </Trans>
      }
      hint={
        <Trans comment="Next to the title “Zur Kontrolle anhören”: the red line is the playhead of the time axis">
          2 Aufnahmen an der roten Linie
        </Trans>
      }
    />
  );
}

/**
 * The two players of the pane, one per recording of the pair. The reference only sounds; the other recording shows its
 * picture when it is a video, with its name in the lower left corner and, while Feldspur only assumes where it lies
 * (as long as a suggestion is not accepted), “Lage unsicher” in the lower right. Both allow `crossOrigin`, so each can
 * be routed to one ear.
 */
function StereoPairCheckPlayers(props: {
  pair: StereoPair;
  leftPlayerProps: StereoPairPlayer["leftPlayerProps"];
  rightPlayerProps: StereoPairPlayer["rightPlayerProps"];
}) {
  const { pair, leftPlayerProps, rightPlayerProps } = props;
  const getMediaAddress = useMediaAddress();
  const rightAddress = getMediaAddress(pair.right.sourceId);
  return (
    <>
      <audio {...leftPlayerProps} src={getMediaAddress(pair.left.sourceId)} crossOrigin="anonymous" preload="auto" />
      {pair.right.isVideo ? (
        <figure className={styles.picture}>
          <video
            {...rightPlayerProps}
            className={styles.video}
            src={rightAddress}
            crossOrigin="anonymous"
            preload="auto"
            playsInline
          />
          <figcaption className={styles.caption}>
            {pair.right.label} · {pair.right.deviceLabel}
          </figcaption>
          {pair.right.isPlacementUncertain && (
            <strong className={styles.uncertainPlacement}>
              <Trans comment="On the picture of a video in the pane “Zur Kontrolle anhören”: Feldspur only assumes where the recording lies on the time axis">
                Lage unsicher
              </Trans>
            </strong>
          )}
        </figure>
      ) : (
        <audio {...rightPlayerProps} src={rightAddress} crossOrigin="anonymous" preload="auto" />
      )}
    </>
  );
}

/**
 * A line of the list below the hint, one per recording of the pair: its label and device on the left, on the right
 * the ear it sounds in (“im linken Ohr”, “im rechten Ohr”).
 */
function EarLine({ recording, ear }: { recording: StereoPairSide; ear: keyof StereoPair }) {
  const { i18n } = useLingui();
  return (
    <li className={styles.ear}>
      {recording.label} · {recording.deviceLabel}
      <small className={styles.side}>{i18n._(EAR_TEXTS[ear])}</small>
    </li>
  );
}
