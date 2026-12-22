/**
 * The frame of a diary entry cut out of its scan page: what the diary transcription sheet shows on the left while “Ganze
 * Scanseite zeigen” is off.
 */
import type { DiaryEntryFrame, ScanPageView, SourceView } from "../../../../../shared/api.ts";
import { formatPercent, getShownDiaryEntryFrameBox } from "../../../../session/index.ts";
import { toCSSVars } from "../../../../ui/index.ts";
import { ShownScanPagePicture, useShownScanPageAspectRatio } from "./ShownScanPagePicture.tsx";
import styles from "./DiaryEntryFrameCrop.module.css";

/** Properties of `DiaryEntryFrameCrop`. */
export interface DiaryEntryFrameCropProps {
  scan: Pick<SourceView, "id" | "isPDF" | "fileName">;
  scanPage: Pick<ScanPageView, "scanPageIndex" | "rotationDegrees" | "isScanSpread">;
  /** The frame in the coordinates of the file, as it is stored. */
  diaryEntryFrame: Pick<DiaryEntryFrame, "x" | "y" | "width" | "height">;
}

/**
 * Only the part of a scan page that a frame encloses, turned as the page is shown and as wide as its parent: the page
 * lies enlarged behind a window of the frame's proportions. Before the picture has measured itself the window has the
 * proportions the frame has on an upright page, so the layout hardly moves once it is drawn.
 */
export function DiaryEntryFrameCrop(props: DiaryEntryFrameCropProps) {
  const [shownAspectRatio, setPictureAspectRatio] = useShownScanPageAspectRatio(props.scanPage);
  const shownBox = getShownDiaryEntryFrameBox(props.diaryEntryFrame, props.scanPage.rotationDegrees);
  return (
    <div
      className={styles.diaryEntryFrameCrop}
      style={toCSSVars({
        "crop-aspect-ratio": String((shownBox.width * shownAspectRatio) / shownBox.height),
        "page-width": formatPercent(1 / shownBox.width),
        "page-left": formatPercent(-shownBox.x / shownBox.width),
        "page-top": formatPercent(-shownBox.y / shownBox.height),
      })}
    >
      <div className={styles.page}>
        <ShownScanPagePicture
          scan={props.scan}
          scanPage={props.scanPage}
          shownAspectRatio={shownAspectRatio}
          onPictureMeasured={setPictureAspectRatio}
        />
      </div>
    </div>
  );
}
