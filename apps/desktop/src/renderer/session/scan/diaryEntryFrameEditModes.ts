/**
 * The ways the frame (“Rahmen”) of a diary entry can be edited, as far as the drawn frame (`DiaryEntryFrameOutline`)
 * offers them: its handles and the arrow keys on its flag. What an edit does to the frame is worked out where frames
 * are edited, in the task “Tagebuch” of the room “Zeitachse” (`diaryEntryFrameEdit.ts` there).
 */

/**
 * The ways a frame is edited, each with the pointer's cursor over its handle: `move` shifts the whole frame, the
 * compass points drag an edge or a corner (north is the top of the page as shown).
 */
export const DIARY_ENTRY_FRAME_EDIT_MODES = {
  /** Shifts the whole frame; size stays. */
  move: "move",
  /** Top edge. */
  n: "ns-resize",
  /** Bottom edge. */
  s: "ns-resize",
  /** Right edge. */
  e: "ew-resize",
  /** Left edge. */
  w: "ew-resize",
  /** Top right corner. */
  ne: "nesw-resize",
  /** Top left corner. */
  nw: "nwse-resize",
  /** Bottom right corner. */
  se: "nwse-resize",
  /** Bottom left corner. */
  sw: "nesw-resize",
} as const satisfies Record<string, string>;

/** A way to edit a frame: a key of `DIARY_ENTRY_FRAME_EDIT_MODES`. */
export type DiaryEntryFrameEditMode = keyof typeof DIARY_ENTRY_FRAME_EDIT_MODES;

/** The eight handles of a selected frame, clockwise from the top left. */
export const DIARY_ENTRY_FRAME_HANDLES = [
  "nw",
  "n",
  "ne",
  "e",
  "se",
  "s",
  "sw",
  "w",
] as const satisfies readonly DiaryEntryFrameEditMode[];

/** The arrow keys, each with the direction it points in: to the right and down count up. */
export const DIARY_ENTRY_FRAME_NUDGE_DIRECTIONS = {
  ArrowLeft: { x: -1, y: 0 },
  ArrowRight: { x: 1, y: 0 },
  ArrowUp: { x: 0, y: -1 },
  ArrowDown: { x: 0, y: 1 },
} as const satisfies Record<string, { x: number; y: number }>;

/** A key that moves or resizes a focused frame: an arrow key. */
export type DiaryEntryFrameNudgeKey = keyof typeof DIARY_ENTRY_FRAME_NUDGE_DIRECTIONS;

/** Whether a pressed key (`KeyboardEvent.key`) moves or resizes a focused frame. */
export function isDiaryEntryFrameNudgeKey(key: string): key is DiaryEntryFrameNudgeKey {
  return Object.hasOwn(DIARY_ENTRY_FRAME_NUDGE_DIRECTIONS, key);
}
