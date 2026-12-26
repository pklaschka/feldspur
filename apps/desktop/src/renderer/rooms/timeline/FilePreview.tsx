import { Trans, useLingui } from "@lingui/react/macro";
import { useRef, useState, type KeyboardEvent } from "react";
import type { SessionView, SourceView } from "../../../shared/api.ts";
import { runCommand } from "../../commands/index.ts";
import { useMediaAddress } from "../../platform/index.ts";
import { Icon, IconButton, Lightbox } from "../../ui/index.ts";
import { FilePictureLightbox, hasLargePicture, ScanPagePicture } from "../../session/index.ts";
import { TIMELINE_COMMANDS } from "./commands.ts";
import { PlaybackButton } from "./PlaybackButton.tsx";
import { useVideoAtPlayhead } from "./useVideoAtPlayhead.ts";
import styles from "./FilePreview.module.css";

/** A control that Space presses; within the lightbox these are its buttons. */
const SPACE_PRESSED_CONTROL_SELECTOR = "button";

/** How a file's picture is shown in its sidebar; `null` for a file without one (sound, a document). */
const FILE_MEDIA_KINDS = {
  /** A photo or an image scan, or a PDF scan of the diary: the image itself, or its first scan page. */
  picture: "picture",
  /** A video, at the frame under the playhead. */
  video: "video",
} as const satisfies Record<string, string>;

/** How a file's picture is shown (`FILE_MEDIA_KINDS`). */
type FileMediaKind = keyof typeof FILE_MEDIA_KINDS;

/** How many device pixels wide the first page of a PDF scan is drawn: enough for the sidebar at any zoom of the window. */
const PDF_SCAN_RESOLUTION_WIDTH_PX = 900;

/**
 * The picture of a file in its sidebar (`FileInspector`): a photo or scan itself, a video at the frame under the
 * playhead, running along while the axis plays (silent; the sound comes from the axis), a sign for sound and anything
 * else. A PDF scan of the diary shows its first scan page, drawn by pdf.js as in the task “Tagebuch”. A photo, scan or
 * video has “Groß ansehen” in its corner, which shows it large: a photo or a scan (image or PDF) in the
 * `FilePictureLightbox` with “Lupe” (key L), a video in step with the playhead too, with “Abspielen” in the heading and
 * the space bar playing and stopping as on the axis. The picture itself is hidden from screen readers: the heading names
 * the file.
 */
export function FilePreview(props: { source: SourceView; sessionView: SessionView }) {
  const { source } = props;
  const { t } = useLingui();
  const [isLarge, setIsLarge] = useState(false);
  const { label: fileLabel, fileName } = source;
  const kind = getFileMediaKind(source);
  return (
    <div className={styles.filePreview}>
      <div className={styles.picture} aria-hidden="true">
        {kind !== null ? (
          <FileMedia source={source} fileMediaKind={kind} />
        ) : (
          <Icon name={source.sourceKind === "audio" ? "mic" : "file"} />
        )}
      </div>
      {kind !== null && (
        <>
          <IconButton
            icon="enlarge"
            size="sm"
            className={styles.enlargeButton}
            label={t({
              comment: "Button in the corner of a file's picture in its sidebar: shows the photo, scan or video large",
              message: "Groß ansehen",
            })}
            aria-haspopup="dialog"
            onClick={() => setIsLarge(true)}
          />
          {kind === "picture" ? (
            <FilePictureLightbox
              open={isLarge}
              onClose={() => setIsLarge(false)}
              source={source}
              sessionView={props.sessionView}
            />
          ) : (
            <Lightbox
              open={isLarge}
              onClose={() => setIsLarge(false)}
              controls={<PlaybackButton />}
              onKeyDown={togglePlaybackOnSpaceKeyDownInLightbox}
              title={
                <Trans comment="Heading of a file's picture shown large: its short label like V-02 and its file name">
                  {fileLabel} · {fileName}
                </Trans>
              }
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
 * A picture that cannot be shown offers no second try here, as this one is hidden from screen readers; the lightbox does.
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

/**
 * The keydown handler of the lightbox of a video: Space starts or stops playing, as on the axis (Zuri, 21.12.2026).
 * An open dialog holds the commands' keys (`commands/binding.ts`), so the lightbox hands the key over. A focused
 * button keeps Space: the cross closes, and on “Abspielen” the room has played already
 * (`togglePlaybackOnSpaceKeyDown`, which prevents the default).
 */
function togglePlaybackOnSpaceKeyDownInLightbox(event: KeyboardEvent<HTMLDialogElement>): void {
  const hasModifier = event.ctrlKey || event.metaKey || event.altKey || event.shiftKey;
  if (event.key !== " " || hasModifier || event.repeat || event.defaultPrevented) return;
  if ((event.target as HTMLElement).closest(SPACE_PRESSED_CONTROL_SELECTOR)) return;
  event.preventDefault();
  runCommand(TIMELINE_COMMANDS.togglePlayback);
}

/** How the picture of a file is shown in its sidebar; `null` when it has none. */
function getFileMediaKind(source: SourceView): FileMediaKind | null {
  if (hasLargePicture(source)) return "picture";
  return source.sourceKind === "video" ? "video" : null;
}

/** The picture keeps its proportions by itself (`object-fit`); the lightbox reads them from it. */
function onMeasuredNoOp() {}
