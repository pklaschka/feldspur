/**
 * The scan page as shown in the task “Tagebuch”, inside the canvas (`ScanPageCanvas`): turned by its
 * `rotationDegrees`, with the frames of its entries lying on it in percent.
 */
import { useRef } from "react";
import { Magnifier } from "../../../../ui/index.ts";
import {
  DiaryEntryFrameOutlines,
  getDiaryEntryFramesOnScanPage,
  getShownDiaryEntryFrameBox,
  ShownScanPagePicture,
  type DiaryEntryFrameBox,
} from "../../../../session/index.ts";
import { DrawnDiaryEntryFrame } from "../diaryEntryFrames/DrawnDiaryEntryFrame.tsx";
import type { ScanPageCanvasProps } from "./ScanPageCanvas.tsx";
import { useDiaryEntryFrameEditing } from "../diaryEntryFrames/useDiaryEntryFrameEditing.ts";
import { useFocusedDiaryEntryFrame } from "../diaryEntryFrames/useFocusedDiaryEntryFrame.ts";
import { useSaveMovedDiaryEntryFrameFunction } from "../diaryEntryFrames/useSaveMovedDiaryEntryFrameFunction.ts";
import { useScanPagePointerHandlers } from "./useScanPagePointerHandlers.ts";
import styles from "./ShownScanPage.module.css";

/** Properties of `ShownScanPage`: those of the canvas but the half shown, which the canvas cuts out. */
export interface ShownScanPageProps extends Omit<ScanPageCanvasProps, "shownSide"> {
  /** Width divided by height of the page as shown (turned), as long as the picture has not measured itself an estimate. */
  shownAspectRatio: number;
  /** The picture has measured itself: its width divided by its height, as the file holds it. */
  onPictureMeasured: (pictureAspectRatio: number) => void;
}

/** How many device pixels wide a PDF page is drawn, and from which zoom on it is drawn twice as fine. */
const PDF_RESOLUTION_WIDTH_PX = 1800;
const FINE_RESOLUTION_ZOOM_FACTOR = 1.6;

/**
 * A scan page turned clockwise by its `rotationDegrees`, as large as its parent, with the frames of its entries
 * (`DiaryEntryFrameOutlines`), the magnifier while it is on (under the pointer, or on the frame whose flag the keyboard
 * is at), and the frame being drawn (`DrawnDiaryEntryFrame`). The
 * pointer draws, selects, moves and resizes frames on it (`useScanPagePointerHandlers`); Backspace removes the frame
 * whose flag has the focus (`useFocusedDiaryEntryFrame`).
 */
export function ShownScanPage(props: ShownScanPageProps) {
  const { scanPage, zoomFactor, stageRef, onMoveDiaryEntryFrame, onRemoveDiaryEntryFrame } = props;
  const { rotationDegrees } = scanPage;
  const frames = getDiaryEntryFramesOnScanPage(props.diaryEntries, scanPage);
  const saveMovedDiaryEntryFrame = useSaveMovedDiaryEntryFrameFunction(frames, rotationDegrees, onMoveDiaryEntryFrame);
  const editing = useDiaryEntryFrameEditing(saveMovedDiaryEntryFrame);
  const { keyboardFocusedFrame, focusHandlers, removeDiaryEntryFrame } = useFocusedDiaryEntryFrame(
    frames,
    stageRef,
    onRemoveDiaryEntryFrame,
  );
  const { pointerHandlers, drawnBox } = useScanPagePointerHandlers({
    frames,
    rotationDegrees,
    editing,
    onSelectDiaryEntry: props.onSelectDiaryEntry,
    onDrawDiaryEntryFrame: props.onDrawDiaryEntryFrame,
  });
  const shownScanPage = useRef<HTMLDivElement>(null);
  const keyboardFocusedBox =
    keyboardFocusedFrame && getShownDiaryEntryFrameBox(keyboardFocusedFrame.frame, rotationDegrees);
  return (
    // eslint-disable-next-line jsx-a11y/no-static-element-interactions -- drawing a frame needs the pointer on the picture itself; everything it does is also offered by the keyboard on the frames' flags (`DiaryEntryFrameOutline`)
    <div ref={shownScanPage} className={styles.shownScanPage} {...pointerHandlers} {...focusHandlers}>
      <ShownScanPagePicture
        scan={props.scan}
        scanPage={scanPage}
        shownAspectRatio={props.shownAspectRatio}
        resolutionWidthPx={PDF_RESOLUTION_WIDTH_PX * (zoomFactor > FINE_RESOLUTION_ZOOM_FACTOR ? 2 : 1)}
        onPictureMeasured={props.onPictureMeasured}
      >
        <DiaryEntryFrameOutlines
          frames={frames}
          rotationDegrees={rotationDegrees}
          editing={{ ...editing, removeDiaryEntryFrame }}
          selectedDiaryEntryId={props.selectedDiaryEntryId}
          onSelectDiaryEntry={props.onSelectDiaryEntry}
        />
        {props.isMagnifierOn && (
          <Magnifier
            getMagnifiedElement={() => findDrawnPicture(shownScanPage.current)}
            keyboardPoint={keyboardFocusedBox ? getCenter(keyboardFocusedBox) : null}
            rotationDegrees={rotationDegrees}
          />
        )}
        {drawnBox && <DrawnDiaryEntryFrame shownDiaryEntryFrameBox={drawnBox} flagText={props.drawnFlagText} />}
      </ShownScanPagePicture>
    </div>
  );
}

/** The middle of a frame, where the magnifier stands while the keyboard is on the frame's flag. */
function getCenter(box: DiaryEntryFrameBox) {
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

/**
 * The image or the canvas of a PDF page that the page holds, which the magnifier enlarges; `null` before it is there.
 */
function findDrawnPicture(shownScanPage: HTMLElement | null) {
  return shownScanPage?.querySelector<HTMLImageElement | HTMLCanvasElement>("img, canvas") ?? null;
}
