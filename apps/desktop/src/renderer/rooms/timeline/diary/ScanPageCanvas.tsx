/**
 * The scan page with the frames of its entries: the middle of the task “Tagebuch”. Frames (`DiaryEntryFrame`) are
 * relative coordinates 0 … 1 on the scan as the file holds it, independent of zoom, window size and how the page is
 * turned; the calculation is in `diaryEntryFrameEdit.ts`.
 */
import { useLingui } from "@lingui/react/macro";
import { useState, type RefObject } from "react";
import type { DiaryEntryView, ScanPageView, SourceView } from "../../../../shared/api.ts";
import { toCSSVars } from "../../../ui/index.ts";
import { isTurnedSideways, type DiaryEntryFrameBox } from "../../../session/index.ts";
import { SCAN_SPREAD_SIDES, type ScanSpreadSide } from "./scanSpreadSides.ts";
import { ShownScanPage } from "./ShownScanPage.tsx";
import styles from "./ScanPageCanvas.module.css";

/** Width divided by height of a page whose picture is not measured yet: an upright sheet (1 : √2). */
const UNMEASURED_ASPECT_RATIO = 0.707;

/** Properties of `ScanPageCanvas`. */
export interface ScanPageCanvasProps {
  scan: SourceView;
  scanPage: ScanPageView;
  /** The entries with a frame on this scan page, in reading order. */
  diaryEntries: readonly DiaryEntryView[];
  selectedDiaryEntryId: string | null;
  /** Which part of a double page is shown; `both` for a single page. */
  shownSide: ScanSpreadSide;
  /** How far the page is zoomed in: 1 = the whole page fits (`ScanPageZoom.zoomFactor`). */
  zoomFactor: number;
  /**
   * Whether the magnifier lies over the page: it follows the pointer, and otherwise stands on the frame whose flag has
   * the focus, or on the selected entry's frame.
   */
  isMagnifierOn: boolean;
  /**
   * Goes on the scrolling element around the page, by which the zoom measures and scrolls (`ScanPageZoom.stageRef`).
   */
  stageRef: RefObject<HTMLDivElement | null>;
  onSelectDiaryEntry: (diaryEntryId: string) => void;
  /** A frame was drawn where none was: in the coordinates of the file. */
  onDrawDiaryEntryFrame: (fileDiaryEntryFrameBox: DiaryEntryFrameBox) => void;
  /**
   * The flag of the frame being drawn while it belongs to an entry that has a frame already (“Weiteren Rahmen
   * ziehen”): the entry's number, as its other frames carry it; `null` while the frame drawn will be a new entry.
   */
  drawnFlagText: string | null;
  /**
   * A frame was moved or resized: in the coordinates of the file. The frame is drawn there until the promise settles.
   */
  onMoveDiaryEntryFrame: (
    diaryEntryId: string,
    frameIndex: number,
    fileDiaryEntryFrameBox: DiaryEntryFrameBox,
  ) => Promise<unknown>;
  onRemoveDiaryEntryFrame: (diaryEntryId: string, frameIndex: number) => void;
}

/**
 * A scan page (image or PDF page, turned clockwise by its `rotationDegrees`) with the frames of its entries. Dragging
 * on the page draws a new frame; a click into a frame selects its entry (the innermost of nested ones). A frame is
 * moved at its flag and resized at the handles of the selected one, also with the keyboard (`DiaryEntryFrameOutline`).
 * The whole page fits the space at zoom 1; zoomed in, or with one half of a double page in full width (`shownSide`),
 * the area scrolls. Backspace removes the frame whose flag has the focus (command `removeDiaryEntryFrame`), as Delete
 * does. The page itself, with all that happens on it, is `ShownScanPage`; this is the scrolling area around it.
 */
export function ScanPageCanvas(props: ScanPageCanvasProps) {
  const { t } = useLingui();
  const { scan, shownSide, zoomFactor, stageRef, ...shownScanPageProps } = props;
  const [pictureAspectRatio, setPictureAspectRatio] = useState<number | null>(null);
  const fileAspectRatio = pictureAspectRatio ?? UNMEASURED_ASPECT_RATIO;
  const shownAspectRatio = isTurnedSideways(props.scanPage.rotationDegrees) ? 1 / fileAspectRatio : fileAspectRatio;
  const sideNote = SCAN_SPREAD_SIDES[shownSide].note;
  if (!scan.previewable && !scan.isPDF) {
    const fileName = scan.fileName;
    return (
      <p className={styles.unshownNote}>
        {t({
          comment: "In the place of a diary scan whose file format the app cannot show; {fileName} is the file's name",
          message: `${fileName}: Dieses Format lässt sich nicht anzeigen.`,
        })}
      </p>
    );
  }
  return (
    <div className={styles.scanPageCanvas}>
      <div
        ref={stageRef}
        className={styles.stage}
        data-side={shownSide}
        // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- a zoomed page scrolls and must be reachable by keyboard (axe: scrollable-region-focusable); it also takes the focus of a removed frame
        tabIndex={0}
        style={toCSSVars({
          "shown-aspect-ratio": String(shownAspectRatio),
          "zoom-factor": String(zoomFactor),
        })}
      >
        <div className={styles.sideClip}>
          <ShownScanPage
            scan={scan}
            zoomFactor={zoomFactor}
            stageRef={stageRef}
            {...shownScanPageProps}
            shownAspectRatio={shownAspectRatio}
            onPictureMeasured={setPictureAspectRatio}
          />
        </div>
      </div>
      {sideNote && <p className={styles.sideNote}>{t(sideNote)}</p>}
    </div>
  );
}
