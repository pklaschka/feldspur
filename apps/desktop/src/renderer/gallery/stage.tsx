/**
 * Frame for a building block on its own in the state gallery: a page with a main area and a heading as in the app, and
 * rows that name what they show. Besides, the few pieces of scaffolding the states need around a building block (a
 * column of a given width, a box split in two, a tile). Developer page; its texts are not in the catalog.
 */
import type { ReactNode, Ref } from "react";
import { I18nRoot } from "../i18n/index.ts";
import { Caption } from "../ui/index.ts";
import styles from "./stage.module.css";

/** A page for one building block: title and its rows of states. */
export function Stage(props: { title: string; wide?: boolean; children: ReactNode }) {
  return (
    <I18nRoot>
      <main className={styles.stage} data-wide={props.wide ? "" : undefined}>
        <h1 className={styles.title}>{props.title}</h1>
        {props.children}
      </main>
    </I18nRoot>
  );
}

/** A page for one message on its own, without a visible heading. */
export function Lone(props: { children: ReactNode }) {
  return (
    <I18nRoot>
      <main className={styles.lone}>
        <h1 data-visually-hidden>Meldung</h1>
        {props.children}
      </main>
    </I18nRoot>
  );
}

/** A named row of states of one building block. */
export function Row(props: { label: string; column?: boolean; children: ReactNode }) {
  return (
    <section className={styles.row}>
      <Caption as="h2">{props.label}</Caption>
      <div className={styles.states} data-column={props.column ? "" : undefined}>
        {props.children}
      </div>
    </section>
  );
}

/** Widths a column of the gallery may have at most, as CSS lengths. */
const COLUMN_WIDTH = {
  /** A menu or a small control on its own. */
  small: "20rem",
  /** A dialog or a form. */
  narrow: "36rem",
  /** A sheet with text. */
  medium: "42rem",
  /** No limit: takes what its place offers. */
  full: "none",
} as const satisfies Record<string, string>;

/**
 * Things below one another, as a form sets its fields.
 *
 * @param props.width How wide the column may get at most; `full` by default.
 * @param props.end Sets the content to the right edge instead, for what lines up with the end of its control.
 */
export function Column(props: { width?: keyof typeof COLUMN_WIDTH; end?: boolean; children: ReactNode }) {
  return (
    <div
      className={styles.column}
      data-end={props.end ? "" : undefined}
      style={{ maxInlineSize: COLUMN_WIDTH[props.width ?? "full"] }}
    >
      {props.children}
    </div>
  );
}

/** Empty room of the given height in pixels, so a state further down has space to open into. */
export function Spacer(props: { height: number }) {
  return <div style={{ blockSize: props.height }} />;
}

/** A box split into panes side by side, with a `Resizer` between them: stands for a page with a side panel. */
export function Split(props: { children: ReactNode }) {
  return <div className={styles.split}>{props.children}</div>;
}

/**
 * One pane of a `Split`.
 *
 * @param props.width Fixed width in pixels; without it the pane takes the rest.
 */
export function Pane(props: { width?: number; children: ReactNode }) {
  return (
    <div
      className={styles.pane}
      data-rest={props.width === undefined ? "" : undefined}
      style={{ inlineSize: props.width }}
    >
      {props.children}
    </div>
  );
}

/**
 * A line of text with a margin of its own, for a place that changes its colour for a moment (“settles”).
 *
 * @param props.ref The element, for the hook that lets it settle.
 */
export function Place({ ref, children }: { ref: Ref<HTMLParagraphElement>; children: ReactNode }) {
  return (
    <p ref={ref} className={styles.place}>
      {children}
    </p>
  );
}

/** A grid of small tiles, each showing one thing with its name below it. */
export function Tiles(props: { children: ReactNode }) {
  return <ul className={styles.tiles}>{props.children}</ul>;
}

/** One tile of `Tiles`: the thing shown, and its name. */
export function Tile(props: { name: string; children: ReactNode }) {
  return (
    <li className={styles.tile}>
      {props.children}
      <span>{props.name}</span>
    </li>
  );
}
