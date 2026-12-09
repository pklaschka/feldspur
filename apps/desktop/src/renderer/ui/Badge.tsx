/**
 * Badge (= „Marke“, DESIGN.md “Chips”): a small round label for a count or a state (“3 zu prüfen”, “Referenzuhr”).
 * The tone colours it, the word says it: a state is never shown by colour alone.
 */
import type { ReactNode } from "react";
import styles from "./Badge.module.css";
import { cx } from "./cx.ts";
import { Icon, type IconName } from "./Icon.tsx";

/** The tones a badge can have; each has its colours in `Badge.module.css`. */
const TONES = [
  /** No judgement: a count, a kind. */
  "plain",
  /** Belongs to what is chosen or in focus. */
  "accent",
  /** Waits for a look or a decision. */
  "warn",
  /** Done, or as it should be. */
  "good",
  /** Failed or missing. */
  "bad",
  /** The dark mark of an anchor. */
  "strong",
] as const;

/** Tone of a badge: what kind of state it marks. `strong` is the dark mark of an anchor. */
export type BadgeTone = (typeof TONES)[number];

/** A small round label with a word or a count, optionally with an icon in front. */
export function Badge(props: { tone?: BadgeTone; icon?: IconName; className?: string; children: ReactNode }) {
  return (
    <span data-tone={props.tone ?? "plain"} className={cx(styles.badge, props.className)}>
      {props.icon && <Icon name={props.icon} />}
      {props.children}
    </span>
  );
}
