/**
 * Badge (= „Marke“, DESIGN.md “Chips”): a small round label for a count or a state (“3 zu prüfen”, “Referenzuhr”).
 * The tone colours it, the word says it: a state is never shown by colour alone.
 */
import type { ReactNode } from "react";
import { cx } from "./cx.ts";
import { Icon, type IconName } from "./Icon.tsx";

/** Tone of a badge: what kind of state it marks. `strong` is the dark mark of an anchor. */
export type BadgeTone = "plain" | "accent" | "warn" | "good" | "bad" | "strong";

const TONE: Record<BadgeTone, string> = {
  plain: "bg-sunken text-ink-2",
  accent: "bg-accent-soft text-accent",
  warn: "bg-warn-soft text-warn",
  good: "bg-good-soft text-good",
  bad: "bg-bad-soft text-bad",
  strong: "bg-ink font-semibold text-panel",
};

/** A small round label with a word or a count, optionally with an icon in front. */
export function Badge(props: { tone?: BadgeTone; icon?: IconName; className?: string; children: ReactNode }) {
  return (
    <span
      className={cx(
        "inline-flex flex-none items-center gap-[5px] rounded-full px-2 text-[0.8rem] leading-[1.25rem] whitespace-nowrap",
        TONE[props.tone ?? "plain"],
        props.className,
      )}
    >
      {props.icon && <Icon name={props.icon} className="size-3" />}
      {props.children}
    </span>
  );
}
