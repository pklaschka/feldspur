import { SECOND_DURATION_MS, formatDuration, toPlainTimeString } from "@feldspur/core/time";
import { Trans, useLingui } from "@lingui/react/macro";
import type { SourceView } from "../../../../shared/api.ts";
import { KIND_ICON, useMediaAddress } from "../../../platform/index.ts";
import { Icon, Progress } from "../../../ui/index.ts";
import { keepTranscriptLineInWorkOnPress } from "../transcript/transcriptLineEdit.ts";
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
 * pauses), for a sound recording a flat area with the icon of its kind. On it the tag with the time of day and the
 * point (“10:41:34 · Stelle 8:22”; without a place on the time axis only the point), and a progress bar while the
 * medium loads. It holds the one media element the player plays; the element must be in the page for anything to
 * sound, so this stands wherever a recording that has its original is open.
 */
export function RecordingPicture({ source, player }: RecordingPictureProps) {
  const { t } = useLingui();
  const getMediaAddress = useMediaAddress();
  const isLoading = useRecordingPlayerValue(player, (snapshot) => snapshot.status === "loading");
  // `crossOrigin` before the address: only a player loaded this way can be given its volume (`applyVolume`). The key
  // gives every recording an element of its own, so nothing of the last one is left in it.
  const mediaProps = {
    ref: player.attach,
    src: getMediaAddress(source.id),
    crossOrigin: "anonymous",
    preload: "auto",
  } as const;
  return (
    <figure className={styles.recordingPicture} data-kind={source.kind}>
      {source.kind === "video" ? (
        // eslint-disable-next-line jsx-a11y/media-has-caption, jsx-a11y/click-events-have-key-events, jsx-a11y/no-noninteractive-element-interactions -- field recordings have no captions (the lines beside it are being written); the click is a shortcut for the pointer, the keyboard has “Abspielen” below and Esc
        <video
          key={source.id}
          {...mediaProps}
          className={styles.video}
          playsInline
          onMouseDown={keepTranscriptLineInWorkOnPress}
          onClick={player.togglePlayback}
        />
      ) : (
        <>
          {/* eslint-disable-next-line jsx-a11y/media-has-caption -- field recordings have no captions; the lines beside it are being written */}
          <audio key={source.id} {...mediaProps} />
          <Icon name={KIND_ICON[source.kind]} />
        </>
      )}
      {isLoading && (
        <Progress
          className={styles.loading}
          label={t({
            comment: "Read out while the recording open in the room “Transkription” is not ready to play yet",
            message: "Die Aufnahme wird geladen",
          })}
        />
      )}
      <figcaption className={styles.positionTag}>
        <PositionText source={source} player={player} />
      </figcaption>
    </figure>
  );
}

/**
 * Where the playback stands, in words: the time of day and the point in the file, or the point alone for a recording
 * without a place on the time axis. Draws itself anew once a second at most.
 */
function PositionText({ source, player }: RecordingPictureProps) {
  const positionSeconds = useRecordingPlayerValue(player, (snapshot) =>
    Math.floor(snapshot.positionMediaMs / SECOND_DURATION_MS),
  );
  const positionText = formatDuration(positionSeconds * SECOND_DURATION_MS);
  if (source.startPlainDateTimeMs === null)
    return (
      <Trans comment="Tag on the picture of the recording open in the room “Transkription”, for a recording without a time of day; {positionText}: where the playback stands in the file, like 8:22">
        Stelle {positionText}
      </Trans>
    );
  const plainTimeString = toPlainTimeString(source.startPlainDateTimeMs + positionSeconds * SECOND_DURATION_MS);
  return (
    <Trans comment="Tag on the picture of the recording open in the room “Transkription”; {plainTimeString}: the time of day at the point heard, like 10:41:34; {positionText}: where the playback stands in the file, like 8:22">
      {plainTimeString} · Stelle {positionText}
    </Trans>
  );
}
