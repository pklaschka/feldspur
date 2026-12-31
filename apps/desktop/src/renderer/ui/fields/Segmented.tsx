/**
 * Segmented choice (DESIGN.md, “Auswahl”): a connected row of buttons, of which one is chosen, such as the
 * resolution of the montage video. For screen readers and the keyboard it is a group of radio buttons: one tab stop,
 * arrow keys change the choice. While something else stands in the place of all choices (`value` `null`), none is
 * chosen; Tab then reaches the first choice that can be chosen, and Space chooses it.
 *
 * The same row also leads to places, such as the tasks of the timeline, each with its own address: `SegmentedNav` with
 * one `SegmentedLink` per place. Then it is navigation, not a choice and not an ARIA tab list (Modern Web Guidance,
 * “tabs”: no tab pattern for page navigation): links in a `<nav>`, the current one marked by `aria-current="page"`.
 * Both stand in this file because they are two kinds of one look and share its stylesheet.
 */
import { useId, type ComponentPropsWithRef, type ReactNode } from "react";
import { cx } from "../cx.ts";
import styles from "./Segmented.module.css";

/** Properties of `Segmented`. */
export interface SegmentedProps<T extends string> {
  /** Name of the group for screen readers: what is being chosen. */
  label: string;
  /** The chosen option; `null` while none is chosen (something else takes the place of all of them). */
  value: T | null;
  onChange: (value: T) => void;
  choices: readonly SegmentedOption<T>[];
  size?: keyof typeof SIZES;
  /** Stretches the row to the full width, all choices equally wide. */
  fill?: boolean;
  className?: string;
}

/** Properties of `SegmentedNav`. */
export interface SegmentedNavProps {
  /** Name of the navigation for screen readers: where its links lead (“Aufgabe”). */
  label: string;
  /** The links, each a `SegmentedLink`; a tooltip may stand right after its link. */
  children: ReactNode;
  size?: keyof typeof SIZES;
  className?: string;
}

/** Properties of `SegmentedLink`: those of an `<a>`, which a router fills in (`href`, `aria-current`, `onClick`). */
export interface SegmentedLinkProps extends Omit<ComponentPropsWithRef<"a">, "children"> {
  /** The link's text. */
  label: string;
  /** Small count behind the label: how much waits there (“Tagebuch 3”); none is drawn without it. */
  count?: number;
  /**
   * Whether the link is drawn as the place shown. By default as `aria-current` says, which the router sets; `false`
   * while something else stands in the place of all of them (then no link is marked, also for screen readers).
   */
  isCurrent?: boolean;
}

/** One choice of a `Segmented` row. */
interface SegmentedOption<T extends string> {
  value: T;
  label: string;
  /** Small count behind the label: how much waits there (“Tagebuch 3”). */
  count?: number;
  disabled?: boolean;
}

/** The heights of a segmented row, each with its class in `Segmented.module.css`; the usual one needs none. */
const SIZES = {
  /** As tall as a button: the height of `.segmented` itself. */
  md: undefined,
  /** As tall as a small button, inside rows and bars. */
  sm: styles.small,
} as const satisfies Record<string, string | undefined>;

/** A connected row of choices of which one is chosen, or none while something else stands in their place. */
export function Segmented<T extends string>(props: SegmentedProps<T>) {
  const name = useId();
  return (
    <div
      role="radiogroup"
      aria-label={props.label}
      data-fill={props.fill || undefined}
      className={cx(styles.segmented, SIZES[props.size ?? "md"], props.className)}
    >
      {props.choices.map((option) => (
        <label key={option.value} className={styles.segment}>
          <input
            type="radio"
            data-visually-hidden
            name={name}
            checked={option.value === props.value}
            disabled={option.disabled}
            onChange={() => props.onChange(option.value)}
          />
          <span className={styles.label} data-text={option.label}>
            {option.label}
          </span>
          {option.count !== undefined && <small className={styles.count}>{option.count}</small>}
        </label>
      ))}
    </div>
  );
}

/**
 * A connected row of links to places with their own address, looking like a segmented choice: a `<nav>` around one
 * `SegmentedLink` per place. The link of the place shown is marked by the router (`aria-current="page"`).
 */
export function SegmentedNav(props: SegmentedNavProps) {
  return (
    <nav aria-label={props.label} className={cx(styles.segmented, SIZES[props.size ?? "md"], props.className)}>
      {props.children}
    </nav>
  );
}

/**
 * One link of a `SegmentedNav`: label and count, drawn like a segment of a segmented choice and marked as chosen while
 * its place is shown (`aria-current="page"`). It renders a plain `<a>`; wrap it with the router's `createLink` to lead
 * to an address of the app.
 */
export function SegmentedLink({ label, count, isCurrent, className, ...anchorProps }: SegmentedLinkProps) {
  const ariaCurrent = isCurrent === false ? undefined : anchorProps["aria-current"];
  return (
    <a {...anchorProps} aria-current={ariaCurrent} className={cx(styles.segment, className)}>
      <span className={styles.label} data-text={label}>
        {label}
      </span>
      {count !== undefined && <small className={styles.count}>{count}</small>}
    </a>
  );
}
