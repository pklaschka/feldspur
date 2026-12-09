/**
 * Badge (= „Marke“, DESIGN.md “Chips”): a small round label for a count or a state (“3 zu prüfen”, “Referenzuhr”).
 * The tone colours it, the word says it: a state is never shown by colour alone.
 */
import type { ReactNode } from "react";
import styles from "./Badge.module.css";
import { cx } from "./cx.ts";
import { Icon, type IconName } from "./Icon.tsx";

/** Tone of a badge: what kind of state it marks. `strong` is the dark mark of an anchor. */
export type BadgeTone = "plain" | "accent" | "warn" | "good" | "bad" | "strong";

/** A small round label with a word or a count, optionally with an icon in front. */
export function Badge(props: { tone?: BadgeTone; icon?: IconName; className?: string; children: ReactNode }) {
  return (
    <span data-tone={props.tone ?? "plain"} className={cx(styles.badge, props.className)}>
      {props.icon && <Icon name={props.icon} />}
      {props.children}
    </span>
  );
}
