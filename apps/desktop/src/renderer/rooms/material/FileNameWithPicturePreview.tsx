/**
 * The name of an image file in a device's table (`FileRow.tsx`) that shows the image larger while the pointer rests
 * on it or the keyboard focuses it.
 */
import { useId, useState } from "react";
import type { SourceView } from "../../../shared/api.ts";
import { useMediaAddress } from "../../platform/index.ts";
import { getTooltipProps } from "../../ui/index.ts";
import styles from "./FileNameWithPicturePreview.module.css";

/**
 * The file name of a photo or an image scan, set off by a dotted line: while the pointer rests on it or it has the
 * keyboard's focus, a larger preview of the image appears beside it; Esc or moving on puts it away. Built on the
 * platform like `Tooltip` (Modern Web Guidance, “hovercard”): the name is a button with `interestfor`, the preview a
 * `popover="hint"` anchored to it. The image is only loaded while the preview is open, so a long list fetches nothing
 * by itself. Pressing the name chooses the file or lets it go, like a click anywhere else in its row, and the row
 * can still be dragged by it. The preview adds nothing for screen readers and stays out of their way.
 *
 * @param props.source A file whose original the browser can show as an image (`canShowPicturePreview`).
 * @param props.isChosen The file is among the chosen ones; the name says so as a pressed button.
 * @param props.onToggleChosen Called when the name is pressed; `extendRange` is true with Shift.
 */
export function FileNameWithPicturePreview(props: {
  source: SourceView;
  isChosen: boolean;
  onToggleChosen: (extendRange: boolean) => void;
}) {
  const { source } = props;
  const picturePreviewId = useId();
  const getMediaAddress = useMediaAddress();
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        className={styles.fileNameWithPicturePreview}
        aria-pressed={props.isChosen}
        onClick={(event) => props.onToggleChosen(event.shiftKey)}
        {...getTooltipProps(picturePreviewId)}
      >
        {source.fileName}
      </button>
      <figure
        id={picturePreviewId}
        popover="hint"
        aria-hidden="true"
        className={styles.picturePreview}
        onToggle={(event) => setIsPreviewOpen(event.newState === "open")}
      >
        {isPreviewOpen && <img className={styles.picture} src={getMediaAddress(source.id)} alt="" />}
        <figcaption className={styles.fileNameCaption}>{source.fileName}</figcaption>
      </figure>
    </>
  );
}

/**
 * Whether a file's name can show a larger preview: a photo or an image scan the browser can draw. A PDF scan would
 * need its page drawn first and a video a frame; both have their large view on the timeline.
 */
export function canShowPicturePreview(source: SourceView) {
  return source.previewable && !source.isPDF && (source.sourceKind === "photo" || source.sourceKind === "diary");
}
