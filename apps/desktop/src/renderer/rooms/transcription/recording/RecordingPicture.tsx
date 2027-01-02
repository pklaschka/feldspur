import { SECOND_DURATION_MS, formatDuration, toPlainTimeString } from "@feldspur/core/time";
import { Trans, useLingui } from "@lingui/react/macro";
import type { SourceView } from "../../../../shared/api/index.ts";
import { SOURCE_KIND_ICON, useMediaAddress } from "../../../platform/index.ts";
import { PlaybackActionSign, usePlaybackActionSign } from "../../../session/index.ts";
import { EnlargeButton, Icon, Progress } from "../../../ui/index.ts";
import { keepTranscriptLineInWorkOnPress } from "../recordingTranscript/index.ts";
import { type RecordingPlayer, useRecordingPlayerValue } from "../recordingPlayer/index.ts";
import { useVideoClickHandlers } from "./useVideoClickHandlers.ts";
import styles from "./RecordingPicture.module.css";

/** Properties of `RecordingPicture`. */
export interface RecordingPictureProps {
  /** The open recording. */
  source: SourceView;
  /** Its player; the picture hands it the media element. */
  player: RecordingPlayer;
  /** Opens the video in the lightbox (`RecordingVideoLightbox`, which the playback column holds); asked for only for a video. */
  onOpenLightbox: () => void;
}

/**
 * The picture of the open recording in the playback column: the video, or an area with an icon for a sound recording.
 * It also shows the time of day and the playback position (“10:41:34 Stelle 8:22”), or the position alone if the
 * recording has no place on the time axis. A click on the video plays or pauses it, and a brief sign on it says which;
 * a double click or “Groß ansehen” calls `onOpenLightbox` and does not affect the playback.
 *
 * This component contains the media element that the player plays, so render it whenever a recording with an existing
 * original is open. Use the recording's id as `key`: each recording then gets its own media element, and a click that
 * is still waiting for a possible double click is dropped.
 */
export function RecordingPicture({ source, player, onOpenLightbox }: RecordingPictureProps) {
  const { t } = useLingui();
  const getMediaAddress = useMediaAddress();
  const isLoading = useRecordingPlayerValue(player, (snapshot) => snapshot.status === "loading");
  const isUnplayable = useRecordingPlayerValue(player, (snapshot) => snapshot.status === "unplayable");
  const canOpenLightbox = source.sourceKind === "video" && !isUnplayable;
  const playbackActionSign = usePlaybackActionSign();
  const videoClickHandlers = useVideoClickHandlers(player, playbackActionSign, () => {
    if (canOpenLightbox) onOpenLightbox();
  });
  // Without `crossOrigin`, Web Audio outputs silence, and the volume is set there (`applyVolume`).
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
          // eslint-disable-next-line jsx-a11y/media-has-caption, jsx-a11y/click-events-have-key-events, jsx-a11y/no-noninteractive-element-interactions -- field recordings have no captions (the lines beside it are being written); click and double click are shortcuts for the pointer, the keyboard has “Abspielen” below, F4 and “Groß ansehen” in the corner
          <video
            {...mediaProps}
            className={styles.video}
            playsInline
            onMouseDown={(event) => {
              keepTranscriptLineInWorkOnPress(event);
              videoClickHandlers.onMouseDown(event);
            }}
            onClick={videoClickHandlers.onClick}
            onDoubleClick={videoClickHandlers.onDoubleClick}
          />
        ) : (
          <>
            {/* eslint-disable-next-line jsx-a11y/media-has-caption -- field recordings have no captions; the lines beside it are being written */}
            <audio {...mediaProps} />
            <Icon name={SOURCE_KIND_ICON[source.sourceKind]} />
          </>
        )}
        <PlaybackActionSign shownSign={playbackActionSign.shownSign} onFaded={playbackActionSign.hideSign} />
        {canOpenLightbox && <EnlargeButton onMouseDown={keepTranscriptLineInWorkOnPress} onClick={onOpenLightbox} />}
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
    </figure>
  );
}

/**
 * The current point of the playback, in words: the time of day, large, and the point in the file, or the point alone,
 * large, for a recording without a place on the time axis. Re-renders once a second at most.
 */
function PositionText({ source, player }: Pick<RecordingPictureProps, "source" | "player">) {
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
