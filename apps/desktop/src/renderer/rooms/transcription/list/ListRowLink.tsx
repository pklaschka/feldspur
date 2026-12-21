import { createLink } from "@tanstack/react-router";
import type { ComponentPropsWithRef } from "react";
import { cx } from "../../../ui/index.ts";
import styles from "./ListRowLink.module.css";

/** Marks every row of the list that the arrow keys step through (`TranscriptionList`). */
export const LIST_ROW_ATTRIBUTE = "data-list-row";

/** Properties of the anchor behind `ListRowLink`: those of an `<a>`, which the router fills in. */
interface ListRowAnchorProps extends ComponentPropsWithRef<"a"> {
  /** The row's subject is what the room shows: drawn raised, and `aria-current` says so. */
  isOpen: boolean;
}

/**
 * The plain `<a>` of a row. Whether it is the open one is said by `isOpen` alone: the router would mark every link
 * whose address the current one contains, a recording's row also at another point of it.
 */
function ListRowAnchor({ isOpen, className, children, ...anchorProps }: ListRowAnchorProps) {
  return (
    <a
      {...anchorProps}
      {...{ [LIST_ROW_ATTRIBUTE]: "" }}
      aria-current={isOpen ? "true" : undefined}
      className={cx(styles.listRowLink, className)}
    >
      {children}
    </a>
  );
}

/**
 * A row of the list on the left of the room “Transkription” as a link of the router to a subject of the room (so
 * “Zurück” leads to the subject before): mark, short label, name and state side by side, raised while its subject is
 * open (`isOpen`, read out as `aria-current`). Takes `to`, `params` and `search` like the router's `Link`.
 */
export const ListRowLink = createLink(ListRowAnchor);
