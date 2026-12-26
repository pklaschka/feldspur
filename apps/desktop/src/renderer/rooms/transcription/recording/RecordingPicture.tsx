import { SECOND_DURATION_MS, formatDuration, toPlainTimeString } from "@feldspur/core/time";
import { Trans, useLingui } from "@lingui/react/macro";
import { useState } from "react";
import type { SourceView } from "../../../../shared/api.ts";
import { SOURCE_KIND_ICON, useMediaAddress } from "../../../platform/index.ts";
import { Icon, IconButton, Progress } from "../../../ui/index.ts";
import { keepTranscriptLineInWorkOnPress } from "../recordingTranscript/transcriptLineEdit.ts";
import { LargeRecordingVideo } from "./LargeRecordingVideo.tsx";
import type { RecordingPlayer } from "./recordingPlayer.ts";
import { useRecordingPlayerValue } from "./useRecordingPlayerValue.ts";
import styles from "./RecordingPicture.module.css";

/** Properties of `RecordingPicture`. */
export interface RecordingPictureProps {
  /** The open recording. */
  source: SourceView;
  /** Its player; the picture hands it the media element. */
  player: RecordingPlayer;
}

/**
 * The picture of the open recording in the playback column: the video without controls of its own (a click plays or
 * pauses, a double click or “Groß ansehen” in its corner shows it large, `LargeRecordingVideo`), for a sound recording
 * a flat area with the icon of its kind. With it, large, the time of day at the point
 * and the point (“10:41:34 Stelle 8:22”; without a place on the time axis only the point): below a video, so nothing
 * of it is covered, and in the flat area of a sound recording. A progress bar shows while the medium loads. It holds
 * the one media element the player plays; the element must be in the page for anything to sound, so this stands
 * wherever a recording that has its original is open.
 */
export function RecordingPicture({ source, player }: RecordingPictureProps) {
  const { t } = useLingui();
  const getMediaAddress = useMediaAddress();
  const isLoading = useRecordingPlayerValue(player, (snapshot) => snapshot.status === "loading");
  const isUnplayable = useRecordingPlayerValue(player, (snapshot) => snapshot.status === "unplayable");
  const [isLarge, setIsLarge] = useState(false);
  const canShowLarge = source.sourceKind === "video" && !isUnplayable;
  // `crossOrigin` before the address: only a player loaded this way can be given its volume (`applyVolume`). The key
  // gives every recording an element of its own, so nothing of the last one is left in it.
  const mediaProps = {
    ref: player.attach,
    src: getMediaAddress(source.id),
    crossOrigin: "anonymous",
    preload: "auto",
  } as const;
  return (
    <figure className={styles.recordingPicture} data-kind={source.sourceKind}>
      <div className={styles.screen}>
        {source.sourceKind === "video" ? (
          // eslint-disable-next-line jsx-a11y/media-has-caption, jsx-a11y/click-events-have-key-events, jsx-a11y/no-noninteractive-element-interactions -- field recordings have no captions (the lines beside it are being written); click and double click are shortcuts for the pointer, the keyboard has “Abspielen” below, Esc and “Groß ansehen” in the corner
          <video
            key={source.id}
            {...mediaProps}
            className={styles.video}
            playsInline
            onMouseDown={keepTranscriptLineInWorkOnPress}
            onClick={player.togglePlayback}
            // Its two clicks have played and paused (or the reverse): the playback is as it was.
            onDoubleClick={() => canShowLarge && setIsLarge(true)}
          />
        ) : (
          <>
            {/* eslint-disable-next-line jsx-a11y/media-has-caption -- field recordings have no captions; the lines beside it are being written */}
            <audio key={source.id} {...mediaProps} />
            <Icon name={SOURCE_KIND_ICON[source.sourceKind]} />
          </>
        )}
        {canShowLarge && <EnlargeButton onClick={() => setIsLarge(true)} />}
        {isLoading && (
          <Progress
            className={styles.loading}
            label={t({
              comment: "Read out while the recording open in the room “Transkription” is not ready to play yet",
              message: "Die Aufnahme wird geladen",
            })}
          />
        )}
      </div>
      <figcaption className={styles.position}>
        <PositionText source={source} player={player} />
      </figcaption>
      {/* Beside the picture, not in it: a click in the lightbox is none on the small picture. */}
      {canShowLarge && (
        <LargeRecordingVideo open={isLarge} onClose={() => setIsLarge(false)} source={source} player={player} />
      )}
    </figure>
  );
}

/** “Groß ansehen” in the corner of the video: the way to the large video for the keyboard and for whoever looks for it. */
function EnlargeButton(props: { onClick: () => void }) {
  const { t } = useLingui();
  return (
    <IconButton
      icon="enlarge"
      size="sm"
      className={styles.enlargeButton}
      label={t({
        comment:
          "Button in the corner of the video of the open recording in the room “Transkription”: shows the video large",
        message: "Groß ansehen",
      })}
      aria-haspopup="dialog"
      onClick={props.onClick}
    />
  );
}

/**
 * Where the playback stands, in words: the time of day, large, and the point in the file, or the point alone, large, for a
 * recording without a place on the time axis. Draws itself anew once a second at most.
 */
function PositionText({ source, player }: RecordingPictureProps) {
  const positionSeconds = useRecordingPlayerValue(player, (snapshot) =>
    Math.floor(snapshot.positionMediaMs / SECOND_DURATION_MS),
  );
  const positionText = formatDuration(positionSeconds * SECOND_DURATION_MS);
  const pointInFile = (
    <Trans comment="With the picture of the recording open in the room “Transkription”, beside the time of day if it has one; {positionText}: where the playback stands in the file, like 8:22">
      Stelle {positionText}
    </Trans>
  );
  if (source.startPlainDateTimeMs === null) return <strong className={styles.leading}>{pointInFile}</strong>;
  const plainTimeString = toPlainTimeString(source.startPlainDateTimeMs + positionSeconds * SECOND_DURATION_MS);
  return (
    <>
      <strong className={styles.leading}>
        <time dateTime={plainTimeString}>{plainTimeString}</time>
      </strong>{" "}
      {pointInFile}
    </>
  );
}
