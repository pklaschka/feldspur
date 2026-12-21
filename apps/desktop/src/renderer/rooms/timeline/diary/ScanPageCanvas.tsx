/**
 * The scan page with the frames of its entries: the middle of the task “Tagebuch”. Frames (`DiaryEntryFrame`) are
 * relative coordinates 0 … 1 on the scan as the file holds it, independent of zoom, window size and how the page is
 * turned; the calculation is in `diaryEntryFrameEdit.ts`.
 */
import { useLingui } from "@lingui/react/macro";
import { useRef, useState, type PointerEvent, type RefObject } from "react";
import type { DiaryEntryView, ScanPageView, SourceView } from "../../../../shared/api.ts";
import { useCommand } from "../../../commands/index.ts";
import { announce, Magnifier, toCSSVars } from "../../../ui/index.ts";
import { formatPercent } from "../axis.ts";
import { TIMELINE_COMMANDS } from "../commands.ts";
import {
  getFileDiaryEntryFrameBox,
  getDiaryEntryFrameBoxBetween,
  getShownDiaryEntryFrameBox,
  isDiaryEntryFrameBoxLargeEnough,
  type DiaryEntryFrameBox,
  type DiaryEntryFrameEditMode,
} from "./diaryEntryFrameEdit.ts";
import {
  getDiaryEntryFrameKey,
  DIARY_ENTRY_FRAME_EDIT_ATTRIBUTE,
  DIARY_ENTRY_FRAME_KEY_ATTRIBUTE,
  DiaryEntryFrameOutline,
} from "./DiaryEntryFrameOutline.tsx";
import { getDiaryEntryFramesOnScanPage, type DiaryEntryFrameOnScanPage } from "./scanPages.ts";
import { ScanPagePicture } from "./ScanPagePicture.tsx";
import { SCAN_SPREAD_SIDES, type ScanSpreadSide } from "./scanSpreadSides.ts";
import { useDiaryEntryFrameEditing, type ScanPagePoint } from "./useDiaryEntryFrameEditing.ts";
import styles from "./ScanPageCanvas.module.css";

/** Width divided by height of a page whose picture is not measured yet: an upright sheet (1 : √2). */
const UNMEASURED_ASPECT_RATIO = 0.707;
/** How many device pixels wide a PDF page is drawn, and from which zoom on it is drawn twice as fine. */
const PDF_RESOLUTION_WIDTH_PX = 1800;
const FINE_RESOLUTION_ZOOM_FACTOR = 1.6;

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
 * does.
 */
// long-function: pointer handling of drawing and dragging reads as one piece with the page it acts on
export function ScanPageCanvas(props: ScanPageCanvasProps) {
  const { t } = useLingui();
  const { scan, scanPage, shownSide, zoomFactor, stageRef } = props;
  const { rotationDegrees } = scanPage;
  const [pictureAspectRatio, setPictureAspectRatio] = useState<number | null>(null);
  const fileAspectRatio = pictureAspectRatio ?? UNMEASURED_ASPECT_RATIO;
  const isTurnedSideways = rotationDegrees % 180 === 90;
  const shownAspectRatio = isTurnedSideways ? 1 / fileAspectRatio : fileAspectRatio;
  const frames = getDiaryEntryFramesOnScanPage(props.diaryEntries, scanPage);
  const findDiaryEntryFrame = (frameKey: string | null | undefined) =>
    frames.find((frame) => getDiaryEntryFrameKey(frame) === frameKey);
  const getSavedShownDiaryEntryFrameBox = (frame: DiaryEntryFrameOnScanPage) =>
    getShownDiaryEntryFrameBox(frame.frame, rotationDegrees);

  const editing = useDiaryEntryFrameEditing(async (frameKey, shownDiaryEntryFrameBox) => {
    const frame = findDiaryEntryFrame(frameKey);
    if (!frame) return;
    await props.onMoveDiaryEntryFrame(
      frame.diaryEntry.id,
      frame.frameIndex,
      getFileDiaryEntryFrameBox(shownDiaryEntryFrameBox, rotationDegrees),
    );
    const diaryEntryLabel = frame.diaryEntry.label;
    announce(
      t({
        comment:
          "Announced to screen readers after a frame on a scan was moved or resized; {diaryEntryLabel} is the entry's short label such as “T-02 · 2”",
        message: `Rahmen von ${diaryEntryLabel} geändert.`,
      }),
    );
  });
  /** The two corners of the frame being drawn with the pointer; `null` while none is. */
  const [drawnCorners, setDrawnCorners] = useState<{ start: ScanPagePoint; end: ScanPagePoint } | null>(null);
  const drawnBox = drawnCorners && getDiaryEntryFrameBoxBetween(drawnCorners.start, drawnCorners.end);
  const [focusedFrameKey, setFocusedFrameKey] = useState<string | null>(null);
  const focusedFrame = findDiaryEntryFrame(focusedFrameKey);
  const removeDiaryEntryFrame = (frame: DiaryEntryFrameOnScanPage) => {
    // The flag goes with its frame: the scrolling area takes the focus, so it does not fall to the start of the page.
    stageRef.current?.focus();
    props.onRemoveDiaryEntryFrame(frame.diaryEntry.id, frame.frameIndex);
  };
  useCommand(
    TIMELINE_COMMANDS.removeDiaryEntryFrame,
    () => focusedFrame && removeDiaryEntryFrame(focusedFrame),
    focusedFrame !== undefined,
  );

  const getScanPagePoint = (event: PointerEvent<HTMLElement>): ScanPagePoint => {
    const scanPageBounds = event.currentTarget.getBoundingClientRect();
    return {
      x: (event.clientX - scanPageBounds.left) / Math.max(1, scanPageBounds.width),
      y: (event.clientY - scanPageBounds.top) / Math.max(1, scanPageBounds.height),
    };
  };
  /** A click without dragging: selects the smallest frame under the pointer (of nested frames the inner one). */
  const selectDiaryEntryFrameAt = (point: ScanPagePoint) => {
    const hitFrame = frames
      .map((frame) => ({ frame, box: getSavedShownDiaryEntryFrameBox(frame) }))
      .filter(
        ({ box }) =>
          point.x >= box.x && point.x <= box.x + box.width && point.y >= box.y && point.y <= box.y + box.height,
      )
      .toSorted((a, b) => a.box.width * a.box.height - b.box.width * b.box.height)[0];
    if (hitFrame) props.onSelectDiaryEntry(hitFrame.frame.diaryEntry.id);
  };
  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    const point = getScanPagePoint(event);
    const editElement = (event.target as Element).closest(`[${DIARY_ENTRY_FRAME_EDIT_ATTRIBUTE}]`);
    const editedFrame = findDiaryEntryFrame(editElement?.getAttribute(DIARY_ENTRY_FRAME_KEY_ATTRIBUTE));
    event.currentTarget.setPointerCapture?.(event.pointerId);
    if (editElement && editedFrame) {
      // Grabbed at its flag or a handle: its entry is selected with that (the click itself goes to the page).
      props.onSelectDiaryEntry(editedFrame.diaryEntry.id);
      const editMode = editElement.getAttribute(DIARY_ENTRY_FRAME_EDIT_ATTRIBUTE) as DiaryEntryFrameEditMode;
      editing.startDrag(
        getDiaryEntryFrameKey(editedFrame),
        editMode,
        point,
        getSavedShownDiaryEntryFrameBox(editedFrame),
      );
      return;
    }
    setDrawnCorners({ start: point, end: point });
  };
  const onPointerUp = () => {
    if (editing.isDragging) return editing.endDrag();
    if (!drawnCorners || !drawnBox) return;
    if (isDiaryEntryFrameBoxLargeEnough(drawnBox))
      props.onDrawDiaryEntryFrame(getFileDiaryEntryFrameBox(drawnBox, rotationDegrees));
    else selectDiaryEntryFrameAt(drawnCorners.start);
    setDrawnCorners(null);
  };
  const sideNote = SCAN_SPREAD_SIDES[shownSide].note;
  const picture = useRef<HTMLDivElement>(null);
  const getMagnifiedElement = () =>
    picture.current?.querySelector<HTMLImageElement | HTMLCanvasElement>("img, canvas") ?? null;
  const magnifiedFrame = focusedFrame ?? frames.find((frame) => frame.diaryEntry.id === props.selectedDiaryEntryId);
  const magnifiedBox = magnifiedFrame && getSavedShownDiaryEntryFrameBox(magnifiedFrame);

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
        // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- a zoomed page scrolls and must be reachable
        // by keyboard (axe: scrollable-region-focusable); it also takes the focus of a removed frame
        tabIndex={0}
        style={toCSSVars({
          "shown-aspect-ratio": String(shownAspectRatio),
          "zoom-factor": String(zoomFactor),
        })}
      >
        <div className={styles.sideClip}>
          {/* eslint-disable-next-line jsx-a11y/no-static-element-interactions -- drawing a frame needs the pointer on the picture itself; everything it does is also offered by the keyboard on the frames' flags (`DiaryEntryFrameOutline`) */}
          <div
            className={styles.page}
            data-turned-sideways={isTurnedSideways || undefined}
            style={toCSSVars({ "page-rotation-angle": `${rotationDegrees}deg` })}
            onPointerDown={onPointerDown}
            onPointerMove={(event) => {
              if (editing.isDragging) editing.moveDrag(getScanPagePoint(event));
              else if (drawnCorners) setDrawnCorners({ ...drawnCorners, end: getScanPagePoint(event) });
            }}
            onPointerUp={onPointerUp}
            onPointerCancel={() => {
              editing.cancelDrag();
              setDrawnCorners(null);
            }}
            onFocus={(event) => setFocusedFrameKey(event.target.getAttribute(DIARY_ENTRY_FRAME_KEY_ATTRIBUTE))}
            onBlur={() => setFocusedFrameKey(null)}
          >
            <div ref={picture} className={styles.picture}>
              <ScanPagePicture
                scan={scan}
                scanPageIndex={scanPage.scanPageIndex}
                resolutionWidthPx={PDF_RESOLUTION_WIDTH_PX * (zoomFactor > FINE_RESOLUTION_ZOOM_FACTOR ? 2 : 1)}
                onMeasured={setPictureAspectRatio}
              />
            </div>
            {frames.map((frame) => {
              const frameKey = getDiaryEntryFrameKey(frame);
              const savedShownDiaryEntryFrameBox = getSavedShownDiaryEntryFrameBox(frame);
              return (
                <DiaryEntryFrameOutline
                  key={frameKey}
                  frameOnScanPage={frame}
                  shownDiaryEntryFrameBox={editing.getCurrentShownDiaryEntryFrameBox(
                    frameKey,
                    savedShownDiaryEntryFrameBox,
                  )}
                  isSelected={frame.diaryEntry.id === props.selectedDiaryEntryId}
                  onSelect={() => props.onSelectDiaryEntry(frame.diaryEntry.id)}
                  onNudge={(key, isResizing) => editing.nudge(frameKey, savedShownDiaryEntryFrameBox, key, isResizing)}
                  onNudgeEnd={() => editing.commitNudge(frameKey, savedShownDiaryEntryFrameBox)}
                  onRemove={() => removeDiaryEntryFrame(frame)}
                />
              );
            })}
            {props.isMagnifierOn && (
              <Magnifier
                getMagnifiedElement={getMagnifiedElement}
                restingPoint={
                  magnifiedBox
                    ? { x: magnifiedBox.x + magnifiedBox.width / 2, y: magnifiedBox.y + magnifiedBox.height / 2 }
                    : null
                }
                rotationDegrees={rotationDegrees}
              />
            )}
            {drawnBox && (
              <span
                className={styles.drawnFrame}
                style={toCSSVars({
                  "frame-left": formatPercent(drawnBox.x),
                  "frame-top": formatPercent(drawnBox.y),
                  "frame-width": formatPercent(drawnBox.width),
                  "frame-height": formatPercent(drawnBox.height),
                })}
              >
                {props.drawnFlagText !== null && <span className={styles.drawnFlag}>{props.drawnFlagText}</span>}
              </span>
            )}
          </div>
        </div>
      </div>
      {sideNote && <p className={styles.sideNote}>{t(sideNote)}</p>}
    </div>
  );
}
