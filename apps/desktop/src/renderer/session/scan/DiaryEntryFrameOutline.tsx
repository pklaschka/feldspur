/**
 * One frame (“Rahmen”) of a diary entry on a scan page, as it is drawn over the picture. The flag at its
 * bottom right (`ContinuationFlag`) stays in this file: it exists only on a frame and takes its look from the frame's
 * variables.
 */
import { Trans, useLingui } from "@lingui/react/macro";
import { useId, type KeyboardEvent } from "react";
import { getTooltipProps, toCSSVars, Tooltip } from "../../ui/index.ts";
import { formatPercent } from "../axisRange.ts";
import type { DiaryEntryFrameBox } from "./diaryEntryFrameBox.ts";
import {
  DIARY_ENTRY_FRAME_EDIT_MODES,
  DIARY_ENTRY_FRAME_HANDLES,
  isDiaryEntryFrameNudgeKey,
  type DiaryEntryFrameNudgeKey,
} from "./diaryEntryFrameEditModes.ts";
import { getDiaryEntryFrameFlagText, type DiaryEntryFrameOnScanPage } from "./diaryEntryFramesOnScanPage.ts";
import styles from "./DiaryEntryFrameOutline.module.css";

/** What the keys on a frame's flag do, where the frame can be edited. */
export interface DiaryEntryFrameKeyEditing {
  /** An arrow key on the frame's flag: move it, or with Shift change its size. */
  onNudge: (key: DiaryEntryFrameNudgeKey, isResizing: boolean) => void;
  /** The arrow key was let go. */
  onNudgeEnd: () => void;
  /** Delete on the frame's flag. */
  onRemove: () => void;
}

/** Properties of `DiaryEntryFrameOutline`. */
export interface DiaryEntryFrameOutlineProps {
  frameOnScanPage: DiaryEntryFrameOnScanPage;
  /** Where the frame is drawn, on the page as shown (turned, and while it is dragged). */
  shownDiaryEntryFrameBox: DiaryEntryFrameBox;
  /** Whether its entry is the selected one: then it stands out and, where it can be edited, carries handles. */
  isSelected: boolean;
  onSelect: () => void;
  /** Left out where frames are only shown: then the flag selects the entry and nothing else. */
  editing?: DiaryEntryFrameKeyEditing;
}

/** Names the frame a handle or flag belongs to, for the pointer handling of the canvas: `<entry id>#<frame index>`. */
export const DIARY_ENTRY_FRAME_KEY_ATTRIBUTE = "data-frame-key";
/** Says how a pointer that goes down on this element edits the frame (`DiaryEntryFrameEditMode`). */
export const DIARY_ENTRY_FRAME_EDIT_ATTRIBUTE = "data-frame-edit";

/**
 * A frame around a diary entry on a scan page: a border at its place, with the entry's number as a flag at the top left
 * (“2”, for context “K 2” and a dashed border) and, where the entry goes on, a flag at the bottom right (“↪ S. 4?”
 * while that is asked, “↪ weiter auf S. 4” once it does). The flag is the frame's button: it selects the entry. With
 * `editing` it is also the grip that moves the frame and takes the keys (arrows move, with Shift they resize, Delete
 * removes), and the frame of the selected entry has handles at corners and edges. The area inside catches no pointer,
 * so further frames can be drawn in it; dragging itself is handled by the canvas, which finds flag and handles by their
 * attributes (`DIARY_ENTRY_FRAME_KEY_ATTRIBUTE`, `DIARY_ENTRY_FRAME_EDIT_ATTRIBUTE`).
 */
export function DiaryEntryFrameOutline(props: DiaryEntryFrameOutlineProps) {
  const { t } = useLingui();
  const { frameOnScanPage, shownDiaryEntryFrameBox, isSelected, editing } = props;
  const { diaryEntry, continuedOnDiaryPageLabel, isContinuationAsked } = frameOnScanPage;
  const frameKey = getDiaryEntryFrameKey(frameOnScanPage);
  const tooltipId = useId();
  const diaryEntryLabel = diaryEntry.label;
  return (
    <div
      className={styles.diaryEntryFrameOutline}
      data-selected={isSelected || undefined}
      data-entry-kind={diaryEntry.diaryEntryKind}
      data-continued={continuedOnDiaryPageLabel !== undefined || isContinuationAsked || undefined}
      style={toCSSVars({
        "frame-left": formatPercent(shownDiaryEntryFrameBox.x),
        "frame-top": formatPercent(shownDiaryEntryFrameBox.y),
        "frame-width": formatPercent(shownDiaryEntryFrameBox.width),
        "frame-height": formatPercent(shownDiaryEntryFrameBox.height),
      })}
    >
      <button
        type="button"
        className={styles.flag}
        {...{ [DIARY_ENTRY_FRAME_KEY_ATTRIBUTE]: frameKey, [DIARY_ENTRY_FRAME_EDIT_ATTRIBUTE]: editing && "move" }}
        aria-label={t({
          comment:
            "Name of the button on a frame drawn around a diary entry on a scan; {diaryEntryLabel} is the entry's short label such as “T-02 · 2” or “K 2”",
          message: `Rahmen von ${diaryEntryLabel}`,
        })}
        aria-pressed={isSelected}
        {...(editing && getTooltipProps(tooltipId, true))}
        onClick={props.onSelect}
        {...(editing && getFlagKeyHandlers(editing))}
      >
        {getDiaryEntryFrameFlagText(diaryEntry)}
      </button>
      {editing && (
        <Tooltip id={tooltipId} describes>
          <Trans comment="Tooltip of the flag on a frame around a diary entry: how the frame is moved, resized and removed">
            Am Fähnchen ziehen verschiebt den Rahmen, die Griffe ändern die Größe. Mit der Tastatur: Pfeiltasten
            verschieben, mit Umschalt ändern sie die Größe, Entf löscht.
          </Trans>
        </Tooltip>
      )}
      <ContinuationFlag frameOnScanPage={frameOnScanPage} />
      {editing &&
        isSelected &&
        DIARY_ENTRY_FRAME_HANDLES.map((handle) => (
          <span
            key={handle}
            aria-hidden
            className={styles.handle}
            data-handle={handle}
            {...{ [DIARY_ENTRY_FRAME_KEY_ATTRIBUTE]: frameKey, [DIARY_ENTRY_FRAME_EDIT_ATTRIBUTE]: handle }}
            style={toCSSVars({ "handle-cursor": DIARY_ENTRY_FRAME_EDIT_MODES[handle] })}
          />
        ))}
    </div>
  );
}

/** The key of a frame as `DIARY_ENTRY_FRAME_KEY_ATTRIBUTE` holds it. */
export function getDiaryEntryFrameKey(frameOnScanPage: Pick<DiaryEntryFrameOnScanPage, "diaryEntry" | "frameIndex">) {
  return `${frameOnScanPage.diaryEntry.id}#${frameOnScanPage.frameIndex}`;
}

/** The frame whose key (`getDiaryEntryFrameKey`) is given, among those on a scan page; `undefined` for none. */
export function findDiaryEntryFrameByKey(
  frames: readonly DiaryEntryFrameOnScanPage[],
  frameKey: string | null | undefined,
): DiaryEntryFrameOnScanPage | undefined {
  return frames.find((frame) => getDiaryEntryFrameKey(frame) === frameKey);
}

/**
 * The flag at the bottom right of a frame whose entry goes on, or may go on, on the next page; nothing for any other
 * frame. A part of `DiaryEntryFrameOutline`, which sets its look.
 */
function ContinuationFlag({ frameOnScanPage }: { frameOnScanPage: DiaryEntryFrameOnScanPage }) {
  const { diaryEntry, continuedOnDiaryPageLabel, isContinuationAsked: isAsked } = frameOnScanPage;
  if (continuedOnDiaryPageLabel === undefined && !isAsked) return null;
  const diaryPageLabel = isAsked
    ? (diaryEntry.continuation?.nextDiaryPageLabel ?? null)
    : (continuedOnDiaryPageLabel ?? null);
  return (
    <span className={styles.continuationFlag}>
      {diaryPageLabel === null ? (
        isAsked ? (
          <Trans comment="Flag at the bottom right of a frame on a scan: it is asked whether the entry goes on on the next scan page, which has no page label">
            ↪ weiter?
          </Trans>
        ) : (
          <Trans comment="Flag at the bottom right of a frame on a scan: the entry goes on on the next scan page, which has no page label">
            ↪ weiter
          </Trans>
        )
      ) : isAsked ? (
        <Trans comment="Flag at the bottom right of a frame on a scan: it is asked whether the entry goes on on that page of the notebook. “S.” is short for “Seite” (page); {diaryPageLabel} is its label such as “4” or “A1”">
          ↪ S. {diaryPageLabel}?
        </Trans>
      ) : (
        <Trans comment="Flag at the bottom right of a frame on a scan: the entry goes on on that page of the notebook. “S.” is short for “Seite” (page); {diaryPageLabel} is its label such as “4” or “A1”">
          ↪ weiter auf S. {diaryPageLabel}
        </Trans>
      )}
    </span>
  );
}

/**
 * The keys on a frame's flag: the arrows move the frame, with Shift they resize it, and letting go saves it; Delete
 * removes it. They stop there, so neither the page nor a command of the room scrolls or acts on them.
 */
function getFlagKeyHandlers(editing: DiaryEntryFrameKeyEditing) {
  return {
    onKeyDown: (event: KeyboardEvent<HTMLButtonElement>) => {
      if (isDiaryEntryFrameNudgeKey(event.key)) {
        event.preventDefault();
        event.stopPropagation();
        editing.onNudge(event.key, event.shiftKey);
      } else if (event.key === "Delete") {
        // Backspace does the same as the command “Rahmen löschen” (`useFocusedDiaryEntryFrame`); Delete is taken by
        // another command of the room and is handled here.
        event.preventDefault();
        event.stopPropagation();
        editing.onRemove();
      }
    },
    onKeyUp: (event: KeyboardEvent<HTMLButtonElement>) => {
      if (isDiaryEntryFrameNudgeKey(event.key)) editing.onNudgeEnd();
    },
  };
}
