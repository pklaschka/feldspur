import { Plural, Trans } from "@lingui/react/macro";
import { useNavigate } from "@tanstack/react-router";
import { useRef, useState } from "react";
import type { SessionView, SourceView } from "../../../shared/api.ts";
import { useCommand } from "../../commands/index.ts";
import { useMediaAddress } from "../../platform/index.ts";
import { Badge, EnlargeButton, Icon } from "../../ui/index.ts";
import { FilePictureLightbox, hasLightboxPicture, ScanPagePicture, findRecordingRange } from "../../session/index.ts";
import { TIMELINE_COMMANDS } from "./commands.ts";
import { TimelineVideoLightbox } from "./TimelineVideoLightbox.tsx";
import { useVideoAtPlayhead } from "./useVideoAtPlayhead.ts";
import styles from "./FilePreview.module.css";

/** The room's commands whose keys apply while a photo or scan is in the lightbox; ← and → page there. */
const COMMANDS_IN_PICTURE_LIGHTBOX = [
  TIMELINE_COMMANDS.togglePlayback,
  TIMELINE_COMMANDS.skipFiveSecondsBack,
  TIMELINE_COMMANDS.skipFiveSecondsForward,
];

/** How a file's picture is shown in its sidebar. */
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
 * playhead, running along while the axis plays (silent; the sound comes from the axis), an icon for sound and anything
 * else. A PDF scan of the diary shows its first scan page, drawn by pdf.js as in the task “Tagebuch”. A photo, scan or
 * video has “Groß ansehen” in its corner (key F), which opens it in the lightbox: a photo or a scan (image or PDF) in the
 * `FilePictureLightbox` with “Lupe” (key L), a video in `TimelineVideoLightbox`, in step with the playhead too, with its
 * seek bar of the time axis and the buttons that play and skip. The keys that play and move the axis (Space, F4, F8 and
 * F9, for a video also the arrows) apply there too. A photo with others stacked below it, or a diary page with further
 * images, says in the lower left corner how many there are (`PictureCountBadge`); “Groß ansehen” pages through them.
 * The picture itself is hidden from screen readers: the heading names the file.
 */
export function FilePreview(props: { source: SourceView; sessionView: SessionView }) {
  const { source } = props;
  const [isInLightbox, setIsInLightbox] = useState(false);
  const navigate = useNavigate();
  const searchOriginals = () => void navigate({ to: "/project/originals" });
  const fileMediaKind = getFileMediaKind(source);
  useCommand(TIMELINE_COMMANDS.openFileLightbox, () => setIsInLightbox(true), fileMediaKind !== null);
  return (
    <div className={styles.filePreview}>
      <div className={styles.picture} aria-hidden="true">
        {fileMediaKind !== null ? (
          // Mounted anew once a missing original is back, so it is loaded once more.
          <FileMedia
            key={source.file === "missing" ? "missing" : "there"}
            source={source}
            fileMediaKind={fileMediaKind}
          />
        ) : (
          <Icon name={source.sourceKind === "audio" ? "mic" : "file"} />
        )}
      </div>
      <PictureCountBadge source={source} />
      {fileMediaKind !== null && (
        <>
          <EnlargeButton className={styles.enlargeButton} command={TIMELINE_COMMANDS.openFileLightbox} />
          {fileMediaKind === "picture" ? (
            <FilePictureLightbox
              open={isInLightbox}
              onClose={() => setIsInLightbox(false)}
              source={source}
              sessionView={props.sessionView}
              commandsInLightbox={COMMANDS_IN_PICTURE_LIGHTBOX}
              onSearchOriginals={searchOriginals}
            />
          ) : (
            <TimelineVideoLightbox
              open={isInLightbox}
              onClose={() => setIsInLightbox(false)}
              source={source}
              sessionView={props.sessionView}
              onSearchOriginals={searchOriginals}
            />
          )}
        </>
      )}
    </div>
  );
}

/**
 * “3 Fotos im Stapel” on the picture of a photo that has others stacked below it, “3 Bilder der Seite” on a diary page
 * with further images: the sidebar shows the one on top only, so this says that there are more. Nothing for a file
 * that stands for itself.
 */
function PictureCountBadge({ source }: { source: SourceView }) {
  if (source.furtherImageIds.length === 0) return null;
  const pictureCount = source.furtherImageIds.length + 1;
  return (
    <Badge icon="copy" className={styles.pictureCountBadge}>
      {source.sourceKind === "photo" ? (
        <Plural
          comment="On the picture of a photo in the sidebar of the time axis that has further photos stacked below it: how many photos the stack holds, this one included"
          value={pictureCount}
          one="# Foto im Stapel"
          other="# Fotos im Stapel"
        />
      ) : (
        <Plural
          comment="On the picture of a diary page in the sidebar of the time axis that has further images: how many images the page has, this one included"
          value={pictureCount}
          one="# Bild der Seite"
          other="# Bilder der Seite"
        />
      )}
    </Badge>
  );
}

/**
 * The photo or scan as an image, a PDF scan's first page drawn into a canvas, or the video in step with the playhead.
 * A picture or video that cannot be shown says so in its place and offers no second try here, as this one is hidden
 * from screen readers; the lightbox does.
 */
function FileMedia({ source, fileMediaKind }: { source: SourceView; fileMediaKind: FileMediaKind }) {
  const getMediaAddress = useMediaAddress();
  const mediaAddress = getMediaAddress(source.id);
  const video = useRef<HTMLVideoElement>(null);
  const [hasVideoFailed, setHasVideoFailed] = useState(false);
  const { fileName } = source;
  useVideoAtPlayhead(video, fileMediaKind === "video" ? findRecordingRange(source) : null, "firstFrame");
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
  if (hasVideoFailed) {
    return (
      <p className={styles.mediaFailure}>
        <Trans comment="In the place of the picture of a video in the sidebar of a file on the time axis: its original is missing or cannot be read, so no frame of it can be shown; {fileName}: its file name">
          {fileName} lässt sich nicht anzeigen.
        </Trans>
      </p>
    );
  }
  // Without `autoplay` and `controls`: the playhead leads, the video follows (`useVideoAtPlayhead`).
  return (
    <video
      ref={video}
      src={mediaAddress}
      preload="metadata"
      muted
      playsInline
      onError={() => setHasVideoFailed(true)}
    />
  );
}

/** How the picture of a file is shown in its sidebar; `null` for a file without one (sound, a document). */
function getFileMediaKind(source: SourceView): FileMediaKind | null {
  if (hasLightboxPicture(source)) return "picture";
  return source.sourceKind === "video" ? "video" : null;
}

/** The picture keeps its proportions by itself (`object-fit`); the lightbox reads them from it. */
function onMeasuredNoOp() {}
