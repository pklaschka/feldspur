import type { SourceKind } from "@feldspur/core";
import { KIND_ICON } from "../../../platform/index.ts";
import { Icon } from "../../../ui/index.ts";
import styles from "./KindMark.module.css";

/**
 * The round mark in front of a row of the list on the left of the room “Transkription”: the icon of a kind of file
 * (video, sound, diary, photo, other) on the soft tone of its colour, as in the design. Decorative: the row's short
 * label says the kind in words.
 */
export function KindMark(props: { sourceKind: SourceKind }) {
  return (
    <span className={styles.kindMark} data-kind={props.sourceKind} aria-hidden="true">
      <Icon iconName={KIND_ICON[props.sourceKind]} />
    </span>
  );
}
