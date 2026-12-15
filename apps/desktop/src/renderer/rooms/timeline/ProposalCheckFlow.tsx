import { Trans, useLingui } from "@lingui/react/macro";
import { useEffect, useRef } from "react";
import type { ProposalRow, SessionView } from "../../../shared/api.ts";
import { formatErrorLine } from "../../errors/index.ts";
import { formatDurationDigitsWithDays } from "../../i18n/index.ts";
import { useMediaAddress } from "../../platform/index.ts";
import { Button, showToast } from "../../ui/index.ts";
import type { StereoPair, StereoPairSide } from "./stereoPair.ts";
import { timeline } from "./store.ts";
import { useStereoPairPlayer } from "./useStereoPairPlayer.ts";
import { useSessionChangeMutation } from "./useSessionChangeMutation.ts";
import styles from "./ProposalCheckFlow.module.css";

/** Properties of `ProposalCheckFlow`. */
export interface ProposalCheckProps {
  view: SessionView;
  proposal: ProposalRow;
  /** The two recordings that sound together. */
  pair: StereoPair;
  /** Called after the suggestion was accepted or discarded: the table of clocks comes back. */
  onClose: (outcome: "accepted" | "discarded") => void;
}

/**
 * “Zur Kontrolle anhören” in the task panel: the two recordings of a suggestion sound together as the suggestion lays
 * them, the reference in the left ear and the other in the right. Beside the picture of the recording (a video shows
 * it) stand what the suggestion says, which recording is in which ear, and what to do with it: “Übernehmen”,
 * “Verwerfen”, listen once more, or go on to its fine alignment. A file that cannot be played is named (in a live region that is always there).
 * The heading takes the focus as the pane appears; it sits below the title “Zur Kontrolle anhören” (`h2`) in the
 * head of the task panel. Give it `key` by the suggestion: new players for each.
 */
export function ProposalCheckFlow({ view, proposal, pair, onClose }: ProposalCheckProps) {
  const { i18n } = useLingui();
  const heading = useRef<HTMLHeadingElement>(null);
  const pairPlayer = useStereoPairPlayer(pair);
  const sessionChangeMutation = useSessionChangeMutation(view.session.id);
  useEffect(() => heading.current?.focus(), []);
  const settle = (outcome: "accepted" | "discarded") => {
    if (sessionChangeMutation.isPending) return;
    sessionChangeMutation.mutate(
      (platform) =>
        outcome === "accepted" ? platform.confirmAnchor(proposal.anchorId) : platform.removeAnchor(proposal.anchorId),
      {
        onSuccess: () => onClose(outcome),
        onError: (error) => showToast({ text: formatErrorLine(error, i18n) }),
      },
    );
  };
  return (
    <div className={styles.proposalCheckFlow}>
      <Players
        pair={pair}
        leftPlayerProps={pairPlayer.leftPlayerProps}
        rightPlayerProps={pairPlayer.rightPlayerProps}
      />
      <div className={styles.text}>
        <h3 ref={heading} tabIndex={-1} className={styles.heading}>
          <ProposalSentence proposal={proposal} />
        </h3>
        <p className={styles.hint}>
          <Trans comment="In the pane “Zur Kontrolle anhören”: what one hears and how to tell whether the suggestion fits">
            Du hörst beide Tonspuren so, wie der Vorschlag sie legt. Passt er, klingen sie wie eine.
          </Trans>
        </p>
        <ul className={styles.ears}>
          <EarLine recording={pair.left} ear="left" />
          <EarLine recording={pair.right} ear="right" />
        </ul>
        <p role="status" className={styles.problem}>
          {pairPlayer.unplayableRecording && <UnplayableSentence recording={pairPlayer.unplayableRecording} />}
        </p>
        <div className={styles.actions}>
          <Button size="sm" variant="primary" onClick={() => settle("accepted")}>
            <Trans context="suggestion" comment="Button in the pane “Zur Kontrolle anhören”: accepts the suggestion">
              Übernehmen
            </Trans>
          </Button>
          <Button size="sm" onClick={() => settle("discarded")}>
            <Trans comment="Button in the pane “Zur Kontrolle anhören”: discards the suggestion">Verwerfen</Trans>
          </Button>
          <ListenAgainButton pairPlayer={pairPlayer} />
          <RefineButton anchorId={proposal.anchorId} />
        </div>
      </div>
    </div>
  );
}

/** “Fein abgleichen”: leaves listening and opens the fine alignment of the same suggestion. */
function RefineButton({ anchorId }: { anchorId: string }) {
  return (
    <Button
      size="sm"
      variant="ghost"
      onClick={() => timeline.send({ type: "startFlow", flow: { kind: "anchorRefinement", anchorId } })}
    >
      <Trans comment="Button in the pane “Zur Kontrolle anhören”: opens the fine alignment of the suggestion instead">
        Fein abgleichen
      </Trans>
    </Button>
  );
}

/** “Noch einmal anhören”: lets the two recordings sound again from their starting points. */
function ListenAgainButton({ pairPlayer }: { pairPlayer: ReturnType<typeof useStereoPairPlayer> }) {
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

/** What a player of `Players` takes from `useStereoPairPlayer`: its `ref` and what it reports. */
type PlayerProps = ReturnType<typeof useStereoPairPlayer>["rightPlayerProps"];

/**
 * The players of the two recordings. The reference only sounds; the other recording shows its picture when it is a
 * video, with its name in a corner. Both allow `crossOrigin`, so each can be routed to one ear.
 */
function Players(props: { pair: StereoPair; leftPlayerProps: PlayerProps; rightPlayerProps: PlayerProps }) {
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
        </figure>
      ) : (
        <audio {...rightPlayerProps} src={rightAddress} crossOrigin="anonymous" preload="auto" />
      )}
    </>
  );
}

/** Which recording cannot be played, and that the suggestion cannot be listened to without it. */
function UnplayableSentence({ recording }: { recording: StereoPairSide }) {
  const recordingLabel = recording.label;
  return (
    <Trans comment="In the pane “Zur Kontrolle anhören” when a file cannot be played; {recordingLabel}: short name of the recording, such as V-03">
      {recordingLabel} lässt sich nicht abspielen. Ohne beide Aufnahmen lässt sich der Vorschlag nicht anhören.
    </Trans>
  );
}

/** What the suggestion says: whose clock is off, by how much and which way. */
function ProposalSentence({ proposal }: { proposal: ProposalRow }) {
  const { i18n } = useLingui();
  const { deviceLabel } = proposal;
  const offsetMs = proposal.impliedOffsetMs ?? 0;
  const offset = formatDurationDigitsWithDays(offsetMs, i18n.locale);
  return offsetMs < 0 ? (
    <Trans comment="Heading of the pane “Zur Kontrolle anhören”; {deviceLabel}: name of a device; {offset}: m:ss">
      Vorschlag: {deviceLabel} geht {offset} nach.
    </Trans>
  ) : (
    <Trans comment="Heading of the pane “Zur Kontrolle anhören”; {deviceLabel}: name of a device; {offset}: m:ss">
      Vorschlag: {deviceLabel} geht {offset} vor.
    </Trans>
  );
}

/** One of the two recordings with the ear it sounds in. */
function EarLine({ recording, ear }: { recording: StereoPairSide; ear: "left" | "right" }) {
  return (
    <li className={styles.ear}>
      <span>
        {recording.label} · {recording.deviceLabel}
      </span>
      <span className={styles.side}>
        {ear === "left" ? (
          <Trans comment="In the pane “Zur Kontrolle anhören” next to a recording: where it sounds">
            im linken Ohr
          </Trans>
        ) : (
          <Trans comment="In the pane “Zur Kontrolle anhören” next to a recording: where it sounds">
            im rechten Ohr
          </Trans>
        )}
      </span>
    </li>
  );
}
