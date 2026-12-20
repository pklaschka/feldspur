import { Trans, useLingui } from "@lingui/react/macro";
import { useRef, useState } from "react";
import type { SourceView } from "../../../shared/api.ts";
import { useMediaAddress } from "../../platform/index.ts";
import { Icon, IconButton, Lightbox } from "../../ui/index.ts";
import { useVideoAtPlayhead } from "./useVideoAtPlayhead.ts";
import styles from "./FilePicture.module.css";

/**
 * The picture of a file in its sidebar (`FileInspector`): a photo or scan itself, a video at the frame under the
 * playhead, running along while the axis plays (silent; the sound comes from the axis), a sign for sound and anything
 * else. A photo, scan or video has “Groß ansehen” in its corner, which shows it large in a `Lightbox`: a photo or an
 * image scan there with “Lupe” (key L), a video in step with the playhead too. The picture itself is hidden from screen readers: the heading names the file.
 */
export function FilePicture({ source }: { source: SourceView }) {
  const { t } = useLingui();
  const [isLarge, setIsLarge] = useState(false);
  const { label: fileLabel, fileName } = source;
  const isPicture = source.previewable && !source.isPdf;
  const isVideo = !isPicture && source.kind === "video";
  return (
    <div className={styles.filePicture}>
      <div className={styles.picture} aria-hidden="true">
        {isPicture || isVideo ? (
          <FileMedia source={source} />
        ) : (
          <Icon name={source.kind === "audio" ? "mic" : "file"} />
        )}
      </div>
      {(isPicture || isVideo) && (
        <>
          <IconButton
            icon="enlarge"
            size="sm"
            className={styles.enlargeButton}
            label={t({
              comment: "Button in the corner of a file's picture in its sidebar: shows the photo, scan or video large",
              message: "Groß ansehen",
            })}
            onClick={() => setIsLarge(true)}
          />
          <Lightbox
            open={isLarge}
            onClose={() => setIsLarge(false)}
            isMagnifiable={isPicture}
            title={
              <Trans comment="Heading of a file's picture shown large: its short label like V-02 and its file name">
                {fileLabel} · {fileName}
              </Trans>
            }
          >
            <FileMedia source={source} />
          </Lightbox>
        </>
      )}
    </div>
  );
}

/** The photo or scan as an image, or the video in step with the playhead. */
function FileMedia({ source }: { source: SourceView }) {
  const getMediaAddress = useMediaAddress();
  const mediaAddress = getMediaAddress(source.id);
  const video = useRef<HTMLVideoElement>(null);
  const { startPlainDateTimeMs, endPlainDateTimeMs } = source;
  const isVideo = !(source.previewable && !source.isPdf);
  useVideoAtPlayhead(
    video,
    isVideo && startPlainDateTimeMs !== null && endPlainDateTimeMs !== null
      ? { startPlainDateTimeMs, endPlainDateTimeMs }
      : null,
  );
  // Without `autoplay` and `controls`: the playhead leads, the video follows (`useVideoAtPlayhead`).
  return isVideo ? (
    <video ref={video} src={mediaAddress} preload="metadata" muted playsInline />
  ) : (
    <img src={mediaAddress} alt="" />
  );
}
