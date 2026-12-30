import { useLingui } from "@lingui/react/macro";
import { toPlainTimeString } from "@feldspur/core/time";
import { memo } from "react";
import { getTooltipProps, toCSSVars } from "../../ui/index.ts";
import { formatPercent, hasOpenConflict, isPlacementUncertain } from "../../session/index.ts";
import { ConflictSign } from "./ConflictSign.tsx";
import type { Envelope } from "./envelope.ts";
import { EnvelopeCanvas } from "./EnvelopeCanvas.tsx";
import type { TimelineItem } from "./tracks.ts";
import { SPACE_PLAYS_ATTRIBUTE } from "./spaceKey.ts";
import styles from "./TimelineItemButton.module.css";

/** Properties of `TimelineItemButton`. */
export interface TimelineItemButtonProps {
  timelineItem: TimelineItem;
  /** The address points at this item: it is the selected one. */
  isSelected: boolean;
  /** Tab reaches this item; the arrow keys lead from it to the others. */
  isTabStop: boolean;
  onSelect: (item: TimelineItem) => void;
  /** Opens the item where one goes on working with it (double click). */
  onOpen: (item: TimelineItem) => void;
  /** How loud the recording is over its length, once its sound track is analysed. */
  envelope?: Envelope;
  /** Id of the card that says more about the item under the pointer or in focus. */
  hoverCardId: string;
  /**
   * Where the item lay before its device's clock was synced a moment ago, as a fraction of the axis: it moves from
   * there into its place, once. Not given for an item that did not just move.
   */
  previousStartAxisFraction?: number;
}

/** Marks an item's element with its id, so the arrow keys can find the element to focus. */
export const ITEM_ID_ATTRIBUTE = "data-item-id";

/**
 * Something on a track of the time axis, as a button at its fraction of the axis: a recording as a bar in the color
 * of its kind with its short label, a photo as a diamond, a diary entry as a stretch that fades in towards the
 * moment it was noted. What Feldspur only assumes the place of is drawn dashed (hollow for a photo). A recording whose
 * sound is analysed shows its envelope behind the label. A file whose clock was just synced moves into its place once.
 * A file whose time evidence contradicts itself and waits for a decision carries the round sign “≠” at its upper left
 * corner (`ConflictSign`), and its name says so.
 * A click selects it, a double click opens it where one goes on working with it. In `memo`,
 * so that selecting one item does not draw the hundreds of others anew.
 */
export const TimelineItemButton = memo(function TimelineItemButton(props: TimelineItemButtonProps) {
  const { timelineItem, envelope, previousStartAxisFraction } = props;
  const { accessibleName, visibleLabel } = useTimelineItemNames(timelineItem);
  const isDiaryEntry = timelineItem.kind === "diaryEntry";
  const sourceKind = isDiaryEntry ? "diary" : timelineItem.source.sourceKind;
  const isUncertain = !!timelineItem.source && isPlacementUncertain(timelineItem.source);
  const hasConflictSign = !isDiaryEntry && hasOpenConflict(timelineItem.source);
  const isMovingIntoPlace = previousStartAxisFraction !== undefined;
  const placeCSSVars = toCSSVars({
    "start-axis-fraction": formatPercent(timelineItem.startAxisFraction),
    "previous-start-axis-fraction": isMovingIntoPlace ? formatPercent(previousStartAxisFraction) : undefined,
  });
  // A moment has no length, and only the label of a diary entry shares its room with other entries.
  const lengthCSSVars = toCSSVars({
    "length-axis-fraction": timelineItem.kind === "moment" ? undefined : formatPercent(timelineItem.lengthAxisFraction),
    "label-room-width": isDiaryEntry ? formatPercent(getLabelRoomItemFraction(timelineItem)) : undefined,
  });
  return (
    <>
      <button
        type="button"
        className={styles.timelineItemButton}
        data-shape={timelineItem.kind}
        data-kind={sourceKind}
        data-uncertain={isUncertain || undefined}
        aria-label={accessibleName}
        data-moving-into-place={isMovingIntoPlace || undefined}
        aria-current={props.isSelected || undefined}
        tabIndex={props.isTabStop ? 0 : -1}
        style={{ ...placeCSSVars, ...lengthCSSVars }}
        onClick={() => props.onSelect(timelineItem)}
        onDoubleClick={() => props.onOpen(timelineItem)}
        {...getTooltipProps(props.hoverCardId, true)}
        {...{ [ITEM_ID_ATTRIBUTE]: timelineItem.id, [SPACE_PLAYS_ATTRIBUTE]: true }}
      >
        {envelope && <EnvelopeCanvas envelope={envelope} />}
        {visibleLabel && <span className={styles.label}>{visibleLabel}</span>}
      </button>
      {hasConflictSign && (
        // Beside the button, not in it: a photo's button is turned into a diamond, and the sign must stand upright.
        <span
          className={styles.conflictSignPlace}
          data-shape={timelineItem.kind}
          data-moving-with-file={isMovingIntoPlace || undefined}
          style={placeCSSVars}
        >
          <ConflictSign />
        </span>
      )}
    </>
  );
});

/** What is read out for an item and what is written on it: the file's label, or the diary entry's label. */
function useTimelineItemNames(item: TimelineItem): { accessibleName: string; visibleLabel: string | null } {
  const { t } = useLingui();
  if (item.kind === "diaryEntry") {
    // An entry lies on the axis only with a noted-at time, so it is there.
    const notedAtPlainTimeString = item.diaryEntry.notedAtPlainTimeString ?? "";
    const diaryEntryLabel = item.diaryEntry.label;
    return {
      visibleLabel: diaryEntryLabel,
      // The name starts with what is written on the item, so that speech control finds it by what one reads.
      accessibleName: t({
        comment:
          "Read out for a diary entry on the time axis; {diaryEntryLabel}: page label and entry number as written on it, like “T-02 · 2”; {notedAtPlainTimeString}: time, hh:mm",
        message: `${diaryEntryLabel}, Tagebucheintrag, notiert um ${notedAtPlainTimeString} Uhr`,
      }),
    };
  }
  const { source } = item;
  const startPlainTimeString = toPlainTimeString(source.startPlainDateTimeMs ?? 0);
  const endPlainTimeString = toPlainTimeString(source.endPlainDateTimeMs ?? source.startPlainDateTimeMs ?? 0);
  const fileLabel = source.label;
  const fileName = source.fileName;
  const fileItemName =
    item.kind === "recording"
      ? t({
          comment:
            "Read out for a recording on the time axis; {fileLabel}: short label like V-01; {startPlainTimeString}, {endPlainTimeString}: times, hh:mm:ss",
          message: `${fileLabel}, ${fileName}, ${startPlainTimeString} bis ${endPlainTimeString}`,
        })
      : t({
          comment:
            "Read out for a photo on the time axis; {fileLabel}: short label like F-01; {startPlainTimeString}: time, hh:mm:ss",
          message: `${fileLabel}, ${fileName}, ${startPlainTimeString}`,
        });
  return {
    visibleLabel: item.kind === "recording" ? fileLabel : null,
    accessibleName: hasOpenConflict(source)
      ? t({
          comment:
            "Read out for a file on the time axis that carries the sign “≠”: its pieces of time evidence contradict each other and wait for a decision; {fileItemName}: the file's name as read out otherwise, like “V-03, PXL_1024.mp4, 10:24:12 bis 10:31:40” (label, file name, times)",
          message: `${fileItemName}, Widerspruch zwischen Zeitbelegen`,
        })
      : fileItemName,
  };
}

/**
 * How much of a diary entry's length its label may take, counted from its noted-at line: all of it (1), or what lies
 * behind the noted-at line of the entry noted before it. So the labels of overlapping entries do not run into each
 * other.
 */
function getLabelRoomItemFraction(item: Extract<TimelineItem, { kind: "diaryEntry" }>): number {
  if (item.lengthAxisFraction <= 0) return 1;
  const endAxisFraction = item.startAxisFraction + item.lengthAxisFraction;
  return (endAxisFraction - item.labelStartAxisFraction) / item.lengthAxisFraction;
}
