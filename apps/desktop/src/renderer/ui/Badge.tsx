/**
 * Badge (= „Marke“, DESIGN.md “Chips”): a small round label for a count or a state (“3 zu prüfen”, “Referenzuhr”).
 * The tone colours it, the word says it: a state is never shown by colour alone.
 */
import type { ReactNode } from "react";
import styles from "./Badge.module.css";
import { joinClassNames } from "./cx.ts";
import { Icon, type IconName } from "./Icon.tsx";

/** The tones a badge can have, each with its class in `Badge.module.css`, set beside `.badge`. */
const TONES = {
  /** No judgement: a count, a kind. */
  plain: styles.plain,
  /** Belongs to what is chosen or in focus. */
  accent: styles.accent,
  /** Waits for a look or a decision. */
  warn: styles.warn,
  /** Done, or as it should be. */
  good: styles.good,
  /** Failed or missing. */
  bad: styles.bad,
  /** The dark mark of an anchor. */
  strong: styles.strong,
} as const satisfies Record<string, string>;

/** Tone of a badge: what kind of state it marks. `strong` is the dark mark of an anchor. */
export type BadgeTone = keyof typeof TONES;

/** A small round label with a word or a count, optionally with an icon in front. */
export function Badge(props: { tone?: BadgeTone; icon?: IconName; className?: string; children: ReactNode }) {
  return (
    <span className={joinClassNames(styles.badge, TONES[props.tone ?? "plain"], props.className)}>
      {props.icon && <Icon name={props.icon} />}
      {props.children}
    </span>
  );
}
