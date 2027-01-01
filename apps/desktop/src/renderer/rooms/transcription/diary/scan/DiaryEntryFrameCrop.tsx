/**
 * The frame of a diary entry cut out of its scan page: what the diary transcription sheet shows on the left while
 * “Ganze Scanseite zeigen” is off.
 */
import type { DiaryEntryFrame, ScanPageView } from "../../../../../shared/api/index.ts";
import { type DiaryEntryFrameBox, formatPercent, getShownDiaryEntryFrameBox } from "../../../../model/index.ts";
import {
  type ScanPagePictureProps,
  ShownScanPagePicture,
  useShownScanPageAspectRatio,
} from "../../../../session/index.ts";
import { useState } from "react";
import { toCSSVars } from "../../../../ui/index.ts";
import styles from "./DiaryEntryFrameCrop.module.css";

/** Properties of `DiaryEntryFrameCrop`. */
export interface DiaryEntryFrameCropProps {
  scan: ScanPagePictureProps["scan"];
  scanPage: Pick<ScanPageView, "scanPageIndex" | "rotationDegrees" | "isScanSpread">;
  /** The frame in the coordinates of the file, as it is stored. */
  diaryEntryFrame: Pick<DiaryEntryFrame, "x" | "y" | "width" | "height">;
}

/** How many device pixels wide the framed part of a PDF page is drawn: sharp also in a large window. */
const PDF_FRAME_RESOLUTION_WIDTH_PX = 1800;
/** A PDF page is drawn no wider than this, however small the frame: a larger canvas costs too much memory. */
const PDF_RESOLUTION_WIDTH_MOST_PX = 3600;

/** The window while the page cannot be shown: all of it, so the sentence in its middle is seen. */
const WHOLE_SCAN_PAGE_BOX: DiaryEntryFrameBox = { x: 0, y: 0, width: 1, height: 1 };

/**
 * Only the part of a scan page that a frame encloses, turned as the page is shown and as large as fits the tray around
 * it: the page is placed, enlarged, behind a window of the frame's proportions. Before the picture has measured itself
 * the window has the proportions the frame has on an upright page, so the layout hardly moves once it is drawn. A page
 * that cannot be shown fills the window whole and says so.
 */
export function DiaryEntryFrameCrop(props: DiaryEntryFrameCropProps) {
  const [shownAspectRatio, setPictureAspectRatio] = useShownScanPageAspectRatio(props.scanPage);
  const [isFailed, setIsFailed] = useState(false);
  const shownBox = isFailed
    ? WHOLE_SCAN_PAGE_BOX
    : getShownDiaryEntryFrameBox(props.diaryEntryFrame, props.scanPage.rotationDegrees);
  return (
    <div
      className={styles.diaryEntryFrameCrop}
      style={toCSSVars({
        "crop-aspect-ratio": String((shownBox.width * shownAspectRatio) / shownBox.height),
        // A double page shows two notebook pages side by side: each is half as wide.
        "framed-width-share": String(shownBox.width * (props.scanPage.isScanSpread ? 2 : 1)),
        "scan-page-width": formatPercent(1 / shownBox.width),
        "scan-page-left": formatPercent(-shownBox.x / shownBox.width),
        "scan-page-top": formatPercent(-shownBox.y / shownBox.height),
      })}
    >
      <div className={styles.scanPage}>
        <ShownScanPagePicture
          scan={props.scan}
          scanPage={props.scanPage}
          shownAspectRatio={shownAspectRatio}
          resolutionWidthPx={Math.min(
            Math.round(PDF_FRAME_RESOLUTION_WIDTH_PX / props.diaryEntryFrame.width),
            PDF_RESOLUTION_WIDTH_MOST_PX,
          )}
          onPictureMeasured={setPictureAspectRatio}
          onFailureChange={setIsFailed}
        />
      </div>
    </div>
  );
}
