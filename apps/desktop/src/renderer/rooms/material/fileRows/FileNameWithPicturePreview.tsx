/**
 * The name of an image file in a device's table (`FileRow.tsx`) that shows the image larger while the pointer rests
 * on it or the keyboard is on the file's box.
 */
import { Trans } from "@lingui/react/macro";
import { useState } from "react";
import type { SourceView } from "../../../../shared/api/index.ts";
import { OWN_ESCAPE_PROPS } from "../../../commands/index.ts";
import { useMediaAddress } from "../../../platform/index.ts";
import { getTooltipProps } from "../../../ui/index.ts";
import { canReadOriginal } from "../fileDialogs/index.ts";
import styles from "./FileNameWithPicturePreview.module.css";

/**
 * The file name of a photo or an image scan, set off by a dotted line: while the pointer rests on it, a larger preview
 * of the image appears beside it; Esc or moving on puts it away. Built on the platform like `Tooltip` (Modern Web
 * Guidance, “hovercard”): the name is a button with `interestfor`, the preview a `popover="hint"` anchored to it. The
 * image is only loaded while the preview is open, so a long list fetches nothing by itself.
 *
 * Pressing the name chooses the file, like a click anywhere else in its row. The keyboard and screen readers have the
 * box of the row for that, so the name is no stop for the Tab key; the row opens the preview while the keyboard is on
 * the box (`showPicturePreview`). The preview says nothing that the row does not, and stays out of the way of screen
 * readers.
 *
 * @param props.source A file whose original the browser can show as an image (`canShowPicturePreview`).
 * @param props.onToggleChosen Called when the name is pressed; `extendRange` is true with Shift.
 */
export function FileNameWithPicturePreview(props: {
  source: SourceView;
  onToggleChosen: (extendRange: boolean) => void;
}) {
  const { source } = props;
  const picturePreviewId = getPicturePreviewId(source.id);
  const getMediaAddress = useMediaAddress();
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);
  const [hasPictureFailed, setHasPictureFailed] = useState(false);
  return (
    <>
      <button
        type="button"
        tabIndex={-1}
        className={styles.fileNameWithPicturePreview}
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
        {...OWN_ESCAPE_PROPS}
        onToggle={(event) => {
          setIsPreviewOpen(event.newState === "open");
          // The original may be back when the preview opens again.
          setHasPictureFailed(false);
        }}
      >
        {isPreviewOpen && !hasPictureFailed && (
          <img
            className={styles.picture}
            src={getMediaAddress(source.id)}
            alt=""
            onError={() => setHasPictureFailed(true)}
          />
        )}
        {hasPictureFailed && (
          <p>
            <Trans comment="In the larger preview of a photo in the list of files, in place of the picture: its original could not be read just now">
              Das Bild lässt sich gerade nicht anzeigen.
            </Trans>
          </p>
        )}
        <figcaption className={styles.fileNameCaption}>{source.fileName}</figcaption>
      </figure>
    </>
  );
}

/**
 * Whether a file's name can show a larger preview: a photo or an image scan the browser can draw, whose original is
 * there. A PDF scan would need its page drawn first and a video a frame; the scan has “Groß ansehen” in its menu, both
 * have it on the timeline.
 */
export function canShowPicturePreview(source: SourceView) {
  return (
    source.previewable &&
    !source.isPDF &&
    (source.sourceKind === "photo" || source.sourceKind === "diary") &&
    canReadOriginal(source)
  );
}

/** Opens the larger preview beside the file's name, if the file has one. */
export function showPicturePreview(sourceId: string): void {
  const picturePreviewId = getPicturePreviewId(sourceId);
  const nameButton = document.querySelector<HTMLElement>(`[interestfor="${CSS.escape(picturePreviewId)}"]`);
  if (nameButton) document.getElementById(picturePreviewId)?.showPopover({ source: nameButton });
}

/** Puts the larger preview of the file away, if it is open. */
export function hidePicturePreview(sourceId: string): void {
  document.getElementById(getPicturePreviewId(sourceId))?.hidePopover();
}

/** Id of a file's larger preview in the document, so the row can open it. */
function getPicturePreviewId(sourceId: string) {
  return `picture-preview-${sourceId}`;
}
