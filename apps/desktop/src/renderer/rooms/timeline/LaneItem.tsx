import { useLingui } from "@lingui/react/macro";
import { toPlainTimeString } from "@feldspur/core/time";
import { memo } from "react";
import { toCSSVars } from "../../ui/index.ts";
import { toPercent } from "./axis.ts";
import type { LaneItem as Item } from "./tracks.ts";
import styles from "./LaneItem.module.css";

/** Marks an item's element with its id, so the arrow keys can find the element to focus. */
export const ITEM_ID_ATTRIBUTE = "data-item-id";

/** Properties of `LaneItem`. */
export interface LaneItemProps {
  item: Item;
  /** The address points at this item: it is the selected one. */
  isSelected: boolean;
  /** Tab reaches this item; the arrow keys lead from it to the others. */
  isTabStop: boolean;
  onSelect: (item: Item) => void;
}

/**
 * Something on a track of the time axis, as a button at its share of the axis: a recording as a bar in the colour
 * of its kind with its short label, a photo as a diamond, a diary entry as a stretch that fades in towards the
 * moment it was noted. What still needs a look is drawn dashed (hollow for a photo). A click selects it. In `memo`,
 * so that selecting one item does not draw the hundreds of others anew.
 */
export const LaneItem = memo(function LaneItem(props: LaneItemProps) {
  const { t } = useLingui();
  const { item } = props;
  const { row } = item;
  const startTime = toPlainTimeString(row.startPlainDateTimeMs ?? 0);
  const endTime = toPlainTimeString(row.endPlainDateTimeMs ?? row.startPlainDateTimeMs ?? 0);
  const label = row.label;
  const fileName = row.fileName;
  let name: string;
  let text: string | null = label;
  if (item.kind === "recording") {
    name = t({
      comment:
        "Read out for a recording on the time axis; {label}: short label like V-01, {startTime}, {endTime}: times",
      message: `${label}, ${fileName}, ${startTime} bis ${endTime}`,
    });
  } else if (item.kind === "moment") {
    text = null;
    name = t({
      comment: "Read out for a photo on the time axis; {label}: short label like F-01, {startTime}: time of day",
      message: `${label}, ${fileName}, ${startTime}`,
    });
  } else {
    const notedAt = item.entry.notedAt ?? "";
    const shown = `${label} · ${item.entry.number}`;
    text = shown;
    // The name starts with what is written on the item, so that speech control finds it by what one reads.
    name = t({
      comment:
        "Read out for a diary entry on the time axis; {shown}: page label and entry number as written on it, like “T-02 · 2”; {notedAt}: time, hh:mm",
      message: `${shown}, Tagebucheintrag, notiert um ${notedAt}`,
    });
  }
  return (
    <button
      type="button"
      className={styles.laneItem}
      data-shape={item.kind}
      data-kind={row.kind}
      data-check={row.status === "check" || undefined}
      aria-label={name}
      aria-current={props.isSelected || undefined}
      tabIndex={props.isTabStop ? 0 : -1}
      style={toCSSVars({
        start: toPercent(item.startShare),
        length: item.kind === "moment" ? undefined : toPercent(item.lengthShare),
      })}
      onClick={() => props.onSelect(item)}
      {...{ [ITEM_ID_ATTRIBUTE]: item.id }}
    >
      {text && <span className={styles.label}>{text}</span>}
    </button>
  );
});
