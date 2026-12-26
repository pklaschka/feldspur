/**
 * A grid of tiles (`Tiles` with its `Tile`s). Both live in one file: a `Tile` exists only inside `Tiles`, and the two
 * share one stylesheet.
 */
import type { ReactNode } from "react";
import styles from "./Tiles.module.css";

/** A grid of small `Tile`s, six to a line: for a set of things to compare by eye, such as all icons. */
export function Tiles(props: { children: ReactNode }) {
  return <ul className={styles.tiles}>{props.children}</ul>;
}

/** One tile of `Tiles`: the thing shown (an icon), and its name below it. */
export function Tile(props: { label: string; children: ReactNode }) {
  return (
    <li className={styles.tile}>
      {props.children}
      <span className={styles.name}>{props.label}</span>
    </li>
  );
}
