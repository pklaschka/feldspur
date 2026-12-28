import { useRef, useState } from "react";
import type { SessionView, SourceView } from "../../../shared/api.ts";
import { useMediaAddress } from "../../platform/index.ts";
import { EnlargeButton, Icon, Lightbox } from "../../ui/index.ts";
import { FilePictureLightbox, hasLargePicture, LightboxFileTitle, ScanPagePicture } from "../../session/index.ts";
import { TIMELINE_COMMANDS } from "./commands.ts";
import { PlaybackButton } from "./PlaybackButton.tsx";
import { useVideoAtPlayhead } from "./useVideoAtPlayhead.ts";
import styles from "./FilePreview.module.css";

/** The room's commands whose keys apply while a photo or scan is shown large; ← and → page there. */
const COMMANDS_IN_LARGE_PICTURE = [
  TIMELINE_COMMANDS.togglePlayback,
  TIMELINE_COMMANDS.skipFiveSecondsBack,
  TIMELINE_COMMANDS.skipFiveSecondsForward,
];
/** The room's commands whose keys apply while a video is shown large. */
const COMMANDS_IN_LARGE_VIDEO = [
  ...COMMANDS_IN_LARGE_PICTURE,
  TIMELINE_COMMANDS.skipBack,
  TIMELINE_COMMANDS.skipForward,
  TIMELINE_COMMANDS.skipFarBack,
  TIMELINE_COMMANDS.skipFarForward,
];

/** How a file's picture is shown in its sidebar; `null` for a file without one (sound, a document). */
const FILE_MEDIA_KINDS = {
  /** A photo or an image scan, or a PDF scan of the diary: the image itself, or its first scan page. */
  picture: "picture",
  /** A video, at the frame under the playhead. */
  video: "video",
} as const satisfies Record<string, string>;

/** How a file's picture is shown (`FILE_MEDIA_KINDS`). */
type FileMediaKind = keyof typeof FILE_MEDIA_KINDS;

/** How many device pixels wide the first page of a PDF scan is drawn: enough for the sidebar at any window zoom. */
const PDF_SCAN_RESOLUTION_WIDTH_PX = 900;

/**
 * The picture of a file in its sidebar (`FileInspector`): a photo or scan itself, a video at the frame under the
 * playhead, running along while the axis plays (silent; the sound comes from the axis), a sign for sound and anything
 * else. A PDF scan of the diary shows its first scan page, drawn by pdf.js as in the task “Tagebuch”. A photo, scan or
 * video has “Groß ansehen” in its corner, which shows it large: a photo or a scan (image or PDF) in the
 * `FilePictureLightbox` with “Lupe” (key L), a video in step with the playhead too, with “Abspielen” in the heading.
 * The keys that play and move the axis (Space, F4, F8 and F9, for a video also the arrows) apply there too. The picture
 * itself is hidden from screen readers: the heading names the file.
 */
export function FilePreview(props: { source: SourceView; sessionView: SessionView }) {
  const { source } = props;
  const [isLarge, setIsLarge] = useState(false);
  const fileMediaKind = getFileMediaKind(source);
  return (
    <div className={styles.filePreview}>
      <div className={styles.picture} aria-hidden="true">
        {fileMediaKind !== null ? (
          <FileMedia source={source} fileMediaKind={fileMediaKind} />
        ) : (
          <Icon name={source.sourceKind === "audio" ? "mic" : "file"} />
        )}
      </div>
      {fileMediaKind !== null && (
        <>
          <EnlargeButton className={styles.enlargeButton} onClick={() => setIsLarge(true)} />
          {fileMediaKind === "picture" ? (
            <FilePictureLightbox
              open={isLarge}
              onClose={() => setIsLarge(false)}
              source={source}
              sessionView={props.sessionView}
              commandsInLightbox={COMMANDS_IN_LARGE_PICTURE}
            />
          ) : (
            <Lightbox
              open={isLarge}
              onClose={() => setIsLarge(false)}
              controls={<PlaybackButton />}
              commandsInLightbox={COMMANDS_IN_LARGE_VIDEO}
              title={<LightboxFileTitle source={source} />}
            >
              <FileMedia source={source} fileMediaKind="video" />
            </Lightbox>
          )}
        </>
      )}
    </div>
  );
}

/**
 * The photo or scan as an image, a PDF scan's first page drawn into a canvas, or the video in step with the playhead.
 * A picture that cannot be shown offers no second try here, as this one is hidden from screen readers; the lightbox
 * does.
 */
function FileMedia({ source, fileMediaKind }: { source: SourceView; fileMediaKind: FileMediaKind }) {
  const getMediaAddress = useMediaAddress();
  const mediaAddress = getMediaAddress(source.id);
  const video = useRef<HTMLVideoElement>(null);
  const { startPlainDateTimeMs, endPlainDateTimeMs } = source;
  useVideoAtPlayhead(
    video,
    fileMediaKind === "video" && startPlainDateTimeMs !== null && endPlainDateTimeMs !== null
      ? { startPlainDateTimeMs, endPlainDateTimeMs }
      : null,
  );
  if (fileMediaKind === "picture") {
    return (
      <ScanPagePicture
        scan={source}
        scanPageIndex={0}
        resolutionWidthPx={PDF_SCAN_RESOLUTION_WIDTH_PX}
        onMeasured={onMeasuredNoOp}
        offersRetry={false}
      />
    );
  }
  // Without `autoplay` and `controls`: the playhead leads, the video follows (`useVideoAtPlayhead`).
  return <video ref={video} src={mediaAddress} preload="metadata" muted playsInline />;
}

/** How the picture of a file is shown in its sidebar; `null` when it has none. */
function getFileMediaKind(source: SourceView): FileMediaKind | null {
  if (hasLargePicture(source)) return "picture";
  return source.sourceKind === "video" ? "video" : null;
}

/** The picture keeps its proportions by itself (`object-fit`); the lightbox reads them from it. */
function onMeasuredNoOp() {}
