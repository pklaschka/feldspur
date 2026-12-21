/**
 * The scan page as shown in the task “Tagebuch”, inside the canvas (`ScanPageCanvas`): turned by its
 * `rotationDegrees`, with the frames of its entries lying on it in percent.
 */
import { useRef } from "react";
import { Magnifier, toCSSVars } from "../../../ui/index.ts";
import { getShownDiaryEntryFrameBox, isTurnedSideways, type DiaryEntryFrameBox } from "./diaryEntryFrameEdit.ts";
import { DiaryEntryFrameOutlines } from "./DiaryEntryFrameOutlines.tsx";
import { DrawnDiaryEntryFrame } from "./DrawnDiaryEntryFrame.tsx";
import type { ScanPageCanvasProps } from "./ScanPageCanvas.tsx";
import { getDiaryEntryFramesOnScanPage } from "./scanPages.ts";
import { ScanPagePicture } from "./ScanPagePicture.tsx";
import { useDiaryEntryFrameEditing } from "./useDiaryEntryFrameEditing.ts";
import { useFocusedDiaryEntryFrame } from "./useFocusedDiaryEntryFrame.ts";
import { useSaveMovedDiaryEntryFrameFunction } from "./useSaveMovedDiaryEntryFrameFunction.ts";
import { useScanPagePointerHandlers } from "./useScanPagePointerHandlers.ts";
import styles from "./ShownScanPage.module.css";

/** How many device pixels wide a PDF page is drawn, and from which zoom on it is drawn twice as fine. */
const PDF_RESOLUTION_WIDTH_PX = 1800;
const FINE_RESOLUTION_ZOOM_FACTOR = 1.6;

/** The middle of a frame, where the magnifier rests while the pointer is elsewhere. */
const getCenter = (box: DiaryEntryFrameBox) => ({ x: box.x + box.width / 2, y: box.y + box.height / 2 });

/** The image or the canvas of a PDF page that the picture holds, which the magnifier enlarges; `null` before it is there. */
const findDrawnPicture = (picture: HTMLElement | null) =>
  picture?.querySelector<HTMLImageElement | HTMLCanvasElement>("img, canvas") ?? null;

/** Properties of `ShownScanPage`: those of the canvas but the half shown, which the canvas cuts out. */
export interface ShownScanPageProps extends Omit<ScanPageCanvasProps, "shownSide"> {
  /** Width divided by height of the page as shown (turned), as long as the picture has not measured itself an estimate. */
  shownAspectRatio: number;
  /** The picture has measured itself: its width divided by its height, as the file holds it. */
  onPictureMeasured: (pictureAspectRatio: number) => void;
}

/**
 * A scan page turned clockwise by its `rotationDegrees`, as large as its parent, with the frames of its entries
 * (`DiaryEntryFrameOutlines`), the magnifier while it is on, and the frame being drawn (`DrawnDiaryEntryFrame`). The
 * pointer draws, selects, moves and resizes frames on it (`useScanPagePointerHandlers`); Backspace removes the frame
 * whose flag has the focus (`useFocusedDiaryEntryFrame`).
 */
export function ShownScanPage(props: ShownScanPageProps) {
  const { scanPage, zoomFactor, stageRef, onMoveDiaryEntryFrame, onRemoveDiaryEntryFrame } = props;
  const { rotationDegrees } = scanPage;
  const frames = getDiaryEntryFramesOnScanPage(props.diaryEntries, scanPage);
  const saveMovedDiaryEntryFrame = useSaveMovedDiaryEntryFrameFunction(frames, rotationDegrees, onMoveDiaryEntryFrame);
  const editing = useDiaryEntryFrameEditing(saveMovedDiaryEntryFrame);
  const { focusedFrame, focusHandlers, removeDiaryEntryFrame } = useFocusedDiaryEntryFrame(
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
  const picture = useRef<HTMLDivElement>(null);
  const magnifiedFrame = focusedFrame ?? frames.find((frame) => frame.diaryEntry.id === props.selectedDiaryEntryId);
  const magnifiedBox = magnifiedFrame && getShownDiaryEntryFrameBox(magnifiedFrame.frame, rotationDegrees);
  return (
    // eslint-disable-next-line jsx-a11y/no-static-element-interactions -- drawing a frame needs the pointer on the picture itself; everything it does is also offered by the keyboard on the frames' flags (`DiaryEntryFrameOutline`)
    <div
      className={styles.shownScanPage}
      data-turned-sideways={isTurnedSideways(rotationDegrees) || undefined}
      style={toCSSVars({
        "shown-aspect-ratio": String(props.shownAspectRatio),
        "page-rotation-angle": `${rotationDegrees}deg`,
      })}
      {...pointerHandlers}
      {...focusHandlers}
    >
      <div ref={picture} className={styles.picture}>
        <ScanPagePicture
          scan={props.scan}
          scanPageIndex={scanPage.scanPageIndex}
          resolutionWidthPx={PDF_RESOLUTION_WIDTH_PX * (zoomFactor > FINE_RESOLUTION_ZOOM_FACTOR ? 2 : 1)}
          onMeasured={props.onPictureMeasured}
        />
      </div>
      <DiaryEntryFrameOutlines
        frames={frames}
        rotationDegrees={rotationDegrees}
        editing={editing}
        selectedDiaryEntryId={props.selectedDiaryEntryId}
        onSelectDiaryEntry={props.onSelectDiaryEntry}
        onRemoveDiaryEntryFrame={removeDiaryEntryFrame}
      />
      {props.isMagnifierOn && (
        <Magnifier
          getMagnifiedElement={() => findDrawnPicture(picture.current)}
          restingPoint={magnifiedBox ? getCenter(magnifiedBox) : null}
          rotationDegrees={rotationDegrees}
        />
      )}
      {drawnBox && <DrawnDiaryEntryFrame shownDiaryEntryFrameBox={drawnBox} flagText={props.drawnFlagText} />}
    </div>
  );
}
