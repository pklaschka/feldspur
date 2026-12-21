/**
 * The scan page with the frames of its entries: the middle of the task “Tagebuch”. Frames (`Region`) are relative
 * coordinates 0 … 1 on the scan as the file holds it, independent of zoom, window size and how the page is turned; the
 * calculation is in `regionEdit.ts`.
 */
import { useLingui } from "@lingui/react/macro";
import { useRef, useState, type PointerEvent, type RefObject } from "react";
import type { DiaryEntryView, ScanPageView, SourceView } from "../../../../shared/api.ts";
import { useCommand } from "../../../commands/index.ts";
import { announce, Magnifier, toCSSVars } from "../../../ui/index.ts";
import { formatPercent } from "../axis.ts";
import { TIMELINE_COMMANDS } from "../commands.ts";
import {
  getFileRegionBox,
  getRegionBoxBetween,
  getShownRegionBox,
  isRegionBoxLargeEnough,
  type RegionBox,
  type RegionEditMode,
} from "./regionEdit.ts";
import { getRegionKey, REGION_EDIT_ATTRIBUTE, REGION_KEY_ATTRIBUTE, RegionFrame } from "./RegionFrame.tsx";
import { getRegionsOnScanPage, type RegionOnScanPage } from "./scanPages.ts";
import { ScanPagePicture } from "./ScanPagePicture.tsx";
import { SCAN_PAGE_SIDES, type ScanPageSide } from "./scanPageSides.ts";
import { useRegionEditing, type PagePoint } from "./useRegionEditing.ts";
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
  entries: readonly DiaryEntryView[];
  selectedEntryId: string | null;
  /** Which part of a double page is shown; `both` for a single page. */
  shownSide: ScanPageSide;
  /** How far the page is zoomed in: 1 = the whole page fits (`ScanPageZoom.zoomFactor`). */
  zoomFactor: number;
  /**
   * Whether the magnifier lies over the page: it follows the pointer, and otherwise stands on the frame whose flag has
   * the focus, or on the selected entry's frame.
   */
  isMagnifierOn: boolean;
  /** Goes on the scrolling element around the page, by which the zoom measures and scrolls (`ScanPageZoom.stageRef`). */
  stageRef: RefObject<HTMLDivElement | null>;
  onSelectEntry: (entryId: string) => void;
  /** A frame was drawn where none was: in the coordinates of the file. */
  onDrawRegion: (fileBox: RegionBox) => void;
  /**
   * The flag of the frame being drawn while it belongs to an entry that has a frame already (“Weiteren Rahmen
   * ziehen”): the entry's number, as its other frames carry it; `null` while the frame drawn will be a new entry.
   */
  drawnFlagText: string | null;
  /** A frame was moved or resized: in the coordinates of the file. The frame is drawn there until the promise settles. */
  onMoveRegion: (entryId: string, regionIndex: number, fileBox: RegionBox) => Promise<unknown>;
  onRemoveRegion: (entryId: string, regionIndex: number) => void;
}

/**
 * A scan page (image or PDF page, turned as its `pageRotationQuarterTurnsCW` say) with the frames of its entries.
 * Dragging on the
 * page draws a new frame; a click into a frame selects its entry (the innermost of nested ones). A frame is moved at
 * its flag and resized at the handles of the selected one, also with the keyboard (`RegionFrame`). The whole page fits
 * the space at zoom 1; zoomed in, or with one half of a double page in full width (`shownSide`), the area scrolls.
 * Backspace removes the frame whose flag has the focus (command `removeDiaryFrame`), as Delete does.
 */
// long-function: pointer handling of drawing and dragging reads as one piece with the page it acts on
export function ScanPageCanvas(props: ScanPageCanvasProps) {
  const { t } = useLingui();
  const { scan, scanPage, shownSide, zoomFactor, stageRef } = props;
  const { pageRotationQuarterTurnsCW } = scanPage;
  const [pictureAspectRatio, setPictureAspectRatio] = useState<number | null>(null);
  const fileAspectRatio = pictureAspectRatio ?? UNMEASURED_ASPECT_RATIO;
  const isTurnedSideways = pageRotationQuarterTurnsCW % 2 === 1;
  const shownAspectRatio = isTurnedSideways ? 1 / fileAspectRatio : fileAspectRatio;
  const regions = getRegionsOnScanPage(props.entries, scanPage);
  const findRegion = (regionKey: string | null | undefined) =>
    regions.find((region) => getRegionKey(region) === regionKey);
  const getSavedShownBox = (region: RegionOnScanPage) => getShownRegionBox(region.region, pageRotationQuarterTurnsCW);

  const editing = useRegionEditing(async (regionKey, shownBox) => {
    const region = findRegion(regionKey);
    if (!region) return;
    await props.onMoveRegion(
      region.diaryEntry.id,
      region.regionIndex,
      getFileRegionBox(shownBox, pageRotationQuarterTurnsCW),
    );
    const entryLabel = region.diaryEntry.label;
    announce(
      t({
        comment:
          "Announced to screen readers after a frame on a scan was moved or resized; {entryLabel} is the entry's short label such as “T-02 · 2”",
        message: `Rahmen von ${entryLabel} geändert.`,
      }),
    );
  });
  /** The two corners of the frame being drawn with the pointer; `null` while none is. */
  const [drawnCorners, setDrawnCorners] = useState<{ start: PagePoint; end: PagePoint } | null>(null);
  const drawnBox = drawnCorners && getRegionBoxBetween(drawnCorners.start, drawnCorners.end);
  const [focusedRegionKey, setFocusedRegionKey] = useState<string | null>(null);
  const focusedRegion = findRegion(focusedRegionKey);
  const removeRegion = (region: RegionOnScanPage) => {
    // The flag goes with its frame: the scrolling area takes the focus, so it does not fall to the start of the page.
    stageRef.current?.focus();
    props.onRemoveRegion(region.diaryEntry.id, region.regionIndex);
  };
  useCommand(
    TIMELINE_COMMANDS.removeDiaryFrame,
    () => focusedRegion && removeRegion(focusedRegion),
    focusedRegion !== undefined,
  );

  const getPagePoint = (event: PointerEvent<HTMLElement>): PagePoint => {
    const pageBounds = event.currentTarget.getBoundingClientRect();
    return {
      x: (event.clientX - pageBounds.left) / Math.max(1, pageBounds.width),
      y: (event.clientY - pageBounds.top) / Math.max(1, pageBounds.height),
    };
  };
  /** A click without dragging: selects the smallest frame under the pointer (of nested frames the inner one). */
  const selectRegionAt = (point: PagePoint) => {
    const hitRegion = regions
      .map((region) => ({ region, box: getSavedShownBox(region) }))
      .filter(
        ({ box }) =>
          point.x >= box.x && point.x <= box.x + box.width && point.y >= box.y && point.y <= box.y + box.height,
      )
      .toSorted((a, b) => a.box.width * a.box.height - b.box.width * b.box.height)[0];
    if (hitRegion) props.onSelectEntry(hitRegion.region.diaryEntry.id);
  };
  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    const point = getPagePoint(event);
    const editElement = (event.target as Element).closest(`[${REGION_EDIT_ATTRIBUTE}]`);
    const editedRegion = findRegion(editElement?.getAttribute(REGION_KEY_ATTRIBUTE));
    event.currentTarget.setPointerCapture?.(event.pointerId);
    if (editElement && editedRegion) {
      // Grabbed at its flag or a handle: its entry is selected with that (the click itself goes to the page).
      props.onSelectEntry(editedRegion.diaryEntry.id);
      const editMode = editElement.getAttribute(REGION_EDIT_ATTRIBUTE) as RegionEditMode;
      editing.startDrag(getRegionKey(editedRegion), editMode, point, getSavedShownBox(editedRegion));
      return;
    }
    setDrawnCorners({ start: point, end: point });
  };
  const onPointerUp = () => {
    if (editing.isDragging) return editing.endDrag();
    if (!drawnCorners || !drawnBox) return;
    if (isRegionBoxLargeEnough(drawnBox)) props.onDrawRegion(getFileRegionBox(drawnBox, pageRotationQuarterTurnsCW));
    else selectRegionAt(drawnCorners.start);
    setDrawnCorners(null);
  };
  const sideNote = SCAN_PAGE_SIDES[shownSide].note;
  const picture = useRef<HTMLDivElement>(null);
  const getMagnifiedElement = () =>
    picture.current?.querySelector<HTMLImageElement | HTMLCanvasElement>("img, canvas") ?? null;
  const magnifiedRegion = focusedRegion ?? regions.find((region) => region.diaryEntry.id === props.selectedEntryId);
  const magnifiedBox = magnifiedRegion && getSavedShownBox(magnifiedRegion);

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
          {/* eslint-disable-next-line jsx-a11y/no-static-element-interactions -- drawing a frame needs the pointer on the picture itself; everything it does is also offered by the keyboard on the frames' flags (`RegionFrame`) */}
          <div
            className={styles.page}
            data-turned-sideways={isTurnedSideways || undefined}
            style={toCSSVars({ "page-rotation-quarter-turns-cw": String(pageRotationQuarterTurnsCW) })}
            onPointerDown={onPointerDown}
            onPointerMove={(event) => {
              if (editing.isDragging) editing.moveDrag(getPagePoint(event));
              else if (drawnCorners) setDrawnCorners({ ...drawnCorners, end: getPagePoint(event) });
            }}
            onPointerUp={onPointerUp}
            onPointerCancel={() => {
              editing.cancelDrag();
              setDrawnCorners(null);
            }}
            onFocus={(event) => setFocusedRegionKey(event.target.getAttribute(REGION_KEY_ATTRIBUTE))}
            onBlur={() => setFocusedRegionKey(null)}
          >
            <div ref={picture} className={styles.picture}>
              <ScanPagePicture
                scan={scan}
                pageIndex={scanPage.pageIndex}
                resolutionWidthPx={PDF_RESOLUTION_WIDTH_PX * (zoomFactor > FINE_RESOLUTION_ZOOM_FACTOR ? 2 : 1)}
                onMeasured={setPictureAspectRatio}
              />
            </div>
            {regions.map((region) => {
              const regionKey = getRegionKey(region);
              const savedShownBox = getSavedShownBox(region);
              return (
                <RegionFrame
                  key={regionKey}
                  regionOnScanPage={region}
                  shownBox={editing.getShownBox(regionKey, savedShownBox)}
                  isSelected={region.diaryEntry.id === props.selectedEntryId}
                  onSelect={() => props.onSelectEntry(region.diaryEntry.id)}
                  onNudge={(key, isResizing) => editing.nudge(regionKey, savedShownBox, key, isResizing)}
                  onNudgeEnd={() => editing.commitNudge(regionKey, savedShownBox)}
                  onRemove={() => removeRegion(region)}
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
                rotationQuarterTurnsCW={pageRotationQuarterTurnsCW}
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
