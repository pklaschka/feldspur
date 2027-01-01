/**
 * Moving the frame (“Rahmen”) of a diary entry, or resizing it at its edges and corners. Everything in relative
 * coordinates 0 … 1 of the page; the frame stays on the page and never gets smaller than `MIN_DIARY_ENTRY_FRAME_SIZE`.
 * Pure calculation for the canvas of a scan page (`ScanPageCanvas`, `ShownScanPage` and its hooks), taken over from
 * v0.5 and tested in `apps/desktop/test/renderer/rooms/timeline/tasks/diary/diary-entry-frame-edit.test.ts`.
 */
import type { RotationDegrees } from "@feldspur/core/model";
import {
  DIARY_ENTRY_FRAME_NUDGE_DIRECTIONS,
  type DiaryEntryFrameBox,
  type DiaryEntryFrameEditMode,
  type DiaryEntryFrameNudgeKey,
  getFileDiaryEntryFrameBox,
  getShownDiaryEntryFrameBox,
} from "../../../../model/index.ts";

/** A scan page as far as the frames on it need it: how it is turned and whether it shows a double page. */
interface ScanPageLayout {
  rotationDegrees: RotationDegrees;
  isScanSpread: boolean;
}

/** The smallest frame, also when one is drawn: 1 % of the page. */
export const MIN_DIARY_ENTRY_FRAME_SIZE = 0.01;

/** How far an arrow key moves or resizes a frame: half a percent of the page. */
const NUDGE_STEP = 0.005;

/** Below this difference two frames count as the same: rounding noise, a hundredth of a percent of the page. */
const SAME_BOX_TOLERANCE = 1e-4;

/** How high the frame is that continues an entry at the top of the next scan page: a quarter of the page as shown. */
const CONTINUATION_HEIGHT = 0.25;

/** Gap between a frame and a further frame put below it with the keyboard, as a fraction of the page's height. */
const EXTRA_DIARY_ENTRY_FRAME_GAP = 0.02;

/**
 * The frame after a movement in the way `mode`.
 *
 * @param deltaX How far the pointer went to the right, as a fraction of the page's width (negative: to the left).
 * @param deltaY How far the pointer went down, as a fraction of the page's height (negative: up).
 */
export function editDiaryEntryFrameBox(
  box: DiaryEntryFrameBox,
  mode: DiaryEntryFrameEditMode,
  deltaX: number,
  deltaY: number,
): DiaryEntryFrameBox {
  if (mode === "move") {
    return { ...box, x: clamp(box.x + deltaX, 0, 1 - box.width), y: clamp(box.y + deltaY, 0, 1 - box.height) };
  }
  let left = box.x;
  let top = box.y;
  let right = box.x + box.width;
  let bottom = box.y + box.height;
  if (mode.includes("w")) left = clamp(left + deltaX, 0, right - MIN_DIARY_ENTRY_FRAME_SIZE);
  if (mode.includes("e")) right = clamp(right + deltaX, left + MIN_DIARY_ENTRY_FRAME_SIZE, 1);
  if (mode.includes("n")) top = clamp(top + deltaY, 0, bottom - MIN_DIARY_ENTRY_FRAME_SIZE);
  if (mode.includes("s")) bottom = clamp(bottom + deltaY, top + MIN_DIARY_ENTRY_FRAME_SIZE, 1);
  return { x: left, y: top, width: right - left, height: bottom - top };
}

/**
 * The frame after an arrow key on it: without Shift it moves by half a percent of the page, with Shift its right or
 * bottom edge does (the frame changes its size).
 */
export function nudgeDiaryEntryFrameBox(
  box: DiaryEntryFrameBox,
  key: DiaryEntryFrameNudgeKey,
  isResizing: boolean,
): DiaryEntryFrameBox {
  const direction = DIARY_ENTRY_FRAME_NUDGE_DIRECTIONS[key];
  const [deltaX, deltaY] = [direction.x * NUDGE_STEP, direction.y * NUDGE_STEP];
  if (!isResizing) return editDiaryEntryFrameBox(box, "move", deltaX, deltaY);
  return editDiaryEntryFrameBox(box, direction.x !== 0 ? "e" : "s", deltaX, deltaY);
}

/** The frame two opposite corners span, as when one is drawn with the pointer; cut off at the page's edges. */
export function getDiaryEntryFrameBoxBetween(
  start: { x: number; y: number },
  end: { x: number; y: number },
): DiaryEntryFrameBox {
  const left = clamp(Math.min(start.x, end.x), 0, 1);
  const top = clamp(Math.min(start.y, end.y), 0, 1);
  const right = clamp(Math.max(start.x, end.x), 0, 1);
  const bottom = clamp(Math.max(start.y, end.y), 0, 1);
  return { x: left, y: top, width: right - left, height: bottom - top };
}

/** Whether a drawn frame is large enough to become one; smaller counts as a click. */
export function isDiaryEntryFrameBoxLargeEnough(box: DiaryEntryFrameBox): boolean {
  return box.width > MIN_DIARY_ENTRY_FRAME_SIZE && box.height > MIN_DIARY_ENTRY_FRAME_SIZE;
}

/** Whether two frames are the same, rounding noise aside. */
export function isSameDiaryEntryFrameBox(firstBox: DiaryEntryFrameBox, secondBox: DiaryEntryFrameBox): boolean {
  return (
    Math.abs(firstBox.x - secondBox.x) < SAME_BOX_TOLERANCE &&
    Math.abs(firstBox.y - secondBox.y) < SAME_BOX_TOLERANCE &&
    Math.abs(firstBox.width - secondBox.width) < SAME_BOX_TOLERANCE &&
    Math.abs(firstBox.height - secondBox.height) < SAME_BOX_TOLERANCE
  );
}

/**
 * The frame with which an entry goes on at the top of the next scan page (“Ja, Rahmen auf S. 4 fortsetzen”): as wide
 * as the entry's last frame and in the same column, a quarter of the page high. On a double page it starts on the
 * left page, where reading goes on; the person then drags it into shape.
 *
 * @param lastFileDiaryEntryFrameBox The entry's last frame, in the coordinates of its file.
 * @param lastScanPage The scan page that frame is on.
 * @param nextScanPage The scan page the entry continues on.
 * @returns The new frame in the coordinates of the next page's file, as it is stored.
 */
export function getContinuationDiaryEntryFrameBox(
  lastFileDiaryEntryFrameBox: DiaryEntryFrameBox,
  lastScanPage: ScanPageLayout,
  nextScanPage: ScanPageLayout,
): DiaryEntryFrameBox {
  const lastShownDiaryEntryFrameBox = getShownDiaryEntryFrameBox(
    lastFileDiaryEntryFrameBox,
    lastScanPage.rotationDegrees,
  );
  // Column and width within one page of the notebook, 0 … 1: half of a double page counts as a whole page.
  const isOnRightDiaryPage = lastScanPage.isScanSpread && lastShownDiaryEntryFrameBox.x >= 0.5;
  const columnLeft = lastScanPage.isScanSpread
    ? (lastShownDiaryEntryFrameBox.x - (isOnRightDiaryPage ? 0.5 : 0)) * 2
    : lastShownDiaryEntryFrameBox.x;
  const columnWidth = clamp(
    lastScanPage.isScanSpread ? lastShownDiaryEntryFrameBox.width * 2 : lastShownDiaryEntryFrameBox.width,
    MIN_DIARY_ENTRY_FRAME_SIZE,
    1,
  );
  const left = clamp(columnLeft, 0, 1 - columnWidth);
  const scanSpreadSideScale = nextScanPage.isScanSpread ? 0.5 : 1;
  return getFileDiaryEntryFrameBox(
    { x: left * scanSpreadSideScale, y: 0, width: columnWidth * scanSpreadSideScale, height: CONTINUATION_HEIGHT },
    nextScanPage.rotationDegrees,
  );
}

/**
 * Where a further frame of an entry goes on the same scan page when it is put there with the keyboard (“Rahmen
 * einsetzen” while “Weiteren Rahmen ziehen” is on): as large as the entry's last frame there; on a double page in the
 * same place of the other half (left → right, right → left), on a single page below it, or at the top when there is no
 * room below. It is meant to be adjusted afterwards, with the arrow keys at its flag.
 *
 * @param lastFileDiaryEntryFrameBox The entry's last frame on this scan page, in the coordinates of the file.
 * @param page Whether the scan page shows a double page, and how it is turned.
 * @returns The new frame in the coordinates of the file.
 */
export function getExtraDiaryEntryFrameBox(
  lastFileDiaryEntryFrameBox: DiaryEntryFrameBox,
  page: ScanPageLayout,
): DiaryEntryFrameBox {
  const lastShownDiaryEntryFrameBox = getShownDiaryEntryFrameBox(lastFileDiaryEntryFrameBox, page.rotationDegrees);
  const { width, height } = lastShownDiaryEntryFrameBox;
  if (page.isScanSpread) {
    const isOnRightDiaryPage = lastShownDiaryEntryFrameBox.x + width / 2 >= 0.5;
    const otherHalfLeft = clamp(lastShownDiaryEntryFrameBox.x + (isOnRightDiaryPage ? -0.5 : 0.5), 0, 1 - width);
    return getFileDiaryEntryFrameBox({ ...lastShownDiaryEntryFrameBox, x: otherHalfLeft }, page.rotationDegrees);
  }
  const belowTop = lastShownDiaryEntryFrameBox.y + height + EXTRA_DIARY_ENTRY_FRAME_GAP;
  const fittedHeight = Math.min(height, 1 - EXTRA_DIARY_ENTRY_FRAME_GAP);
  const top = belowTop + fittedHeight <= 1 ? belowTop : EXTRA_DIARY_ENTRY_FRAME_GAP;
  return getFileDiaryEntryFrameBox(
    { ...lastShownDiaryEntryFrameBox, y: top, height: Math.min(fittedHeight, 1 - top) },
    page.rotationDegrees,
  );
}

/** The middle of a frame, where the magnifier is shown while the keyboard is on the frame's flag. */
export function getCenter(box: DiaryEntryFrameBox) {
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}
