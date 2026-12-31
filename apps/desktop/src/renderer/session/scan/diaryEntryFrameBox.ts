/**
 * Where the frame (“Rahmen”) of a diary entry lies on its scan page, in the coordinates of the file and on the page as
 * shown, which may be turned. Everything in relative coordinates 0 … 1 of the page. Pure calculation, tested in
 * `apps/desktop/test/renderer/rooms/timeline/tasks/diary/diary-entry-frame-edit.test.ts`.
 */
import type { RotationDegrees } from "@feldspur/core/model";
import type { DiaryEntryFrame } from "../../../shared/api/index.ts";

/** Place and size of a frame on its page, without the page: each a fraction 0 … 1 of the page's width or height. */
export type DiaryEntryFrameBox = Pick<DiaryEntryFrame, "x" | "y" | "width" | "height">;

/** Per turn of a scan page: where a frame stored in the coordinates of the file lies on the page as shown. */
const SHOWN_DIARY_ENTRY_FRAME_BOX_BY_ROTATION_DEGREES = {
  0: ({ x, y, width, height }) => ({ x, y, width, height }),
  90: ({ x, y, width, height }) => ({ x: 1 - (y + height), y: x, width: height, height: width }),
  180: ({ x, y, width, height }) => ({ x: 1 - (x + width), y: 1 - (y + height), width, height }),
  270: ({ x, y, width, height }) => ({ x: y, y: 1 - (x + width), width: height, height: width }),
} as const satisfies Record<RotationDegrees, (fileDiaryEntryFrameBox: DiaryEntryFrameBox) => DiaryEntryFrameBox>;

/** Per turn: the turn that brings a page shown so back to the file (the same angle counterclockwise). */
const REVERSE_ROTATION_DEGREES = { 0: 0, 90: 270, 180: 180, 270: 90 } as const satisfies Record<
  RotationDegrees,
  RotationDegrees
>;

/**
 * The same frame on a page shown turned: frames are stored in the coordinates of the file, the canvas shows the page
 * turned clockwise by `rotationDegrees` (`ScanPageView.rotationDegrees`).
 *
 * @param rotationDegrees How far the page is shown turned clockwise: 0, 90, 180 or 270 degrees.
 * @returns The frame in the coordinates of the page as shown.
 */
export function getShownDiaryEntryFrameBox(
  fileDiaryEntryFrameBox: DiaryEntryFrameBox,
  rotationDegrees: RotationDegrees,
): DiaryEntryFrameBox {
  return SHOWN_DIARY_ENTRY_FRAME_BOX_BY_ROTATION_DEGREES[rotationDegrees](fileDiaryEntryFrameBox);
}

/** Whether a page turned by `rotationDegrees` lies sideways: its width and height swap places. */
export function isTurnedSideways(rotationDegrees: RotationDegrees) {
  return rotationDegrees % 180 === 90;
}

/**
 * The reverse of `getShownDiaryEntryFrameBox`: a frame drawn or moved on the page as shown, in the coordinates of the
 * file, as it is stored.
 *
 * @param rotationDegrees How far the page is shown turned clockwise: 0, 90, 180 or 270 degrees.
 */
export function getFileDiaryEntryFrameBox(
  shownDiaryEntryFrameBox: DiaryEntryFrameBox,
  rotationDegrees: RotationDegrees,
): DiaryEntryFrameBox {
  return getShownDiaryEntryFrameBox(shownDiaryEntryFrameBox, REVERSE_ROTATION_DEGREES[rotationDegrees]);
}
