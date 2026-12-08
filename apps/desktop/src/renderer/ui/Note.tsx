/**
 * Note (= „Hinweis“ in place): a line or box inside the page that says what is the case here and, where it helps,
 * offers the next step. It stays until its reason is gone. For a message that follows an action and offers
 * “Rückgängig” (undo), see `Toast`.
 *
 * The tone colours it, icon and words say it. The note itself announces nothing: whoever shows it after an action passes
 * `role="status"` (or `alert` for an error), so a note that was there from the start is not read out of turn.
 */
import type { ReactNode } from "react";
import { cx } from "./cx.ts";
import { Icon, type IconName } from "./Icon.tsx";

/** Tone of a note: `info` explains, `warn` wants a look, `bad` says something failed, `good` says something stands. */
type NoteTone = "info" | "warn" | "bad" | "good";

const TONE: Record<NoteTone, { box: string; icon: IconName; iconColor: string }> = {
  info: { box: "border-accent/25 bg-accent-soft", icon: "info", iconColor: "text-accent" },
  warn: { box: "border-warn/40 bg-warn-soft", icon: "warning", iconColor: "text-warn" },
  bad: { box: "border-bad/35 bg-bad-soft", icon: "warning", iconColor: "text-bad" },
  good: { box: "border-good/35 bg-good-soft", icon: "check", iconColor: "text-good" },
};

/** Properties of `Note`. */
export interface NoteProps {
  tone?: NoteTone;
  /** The sentence that says what is the case, set in semibold. */
  title?: ReactNode;
  /** Buttons or links on the right: the next step. */
  actions?: ReactNode;
  /** `status` when the note appears after an action, `alert` when it reports an error. */
  role?: "status" | "alert";
  className?: string;
  children?: ReactNode;
}

/** A note inside the page with icon, text and optional next step. */
export function Note(props: NoteProps) {
  const tone = TONE[props.tone ?? "info"];
  return (
    <div
      role={props.role}
      className={cx("flex items-start gap-2.5 rounded-lg border px-3.5 py-2 text-ink", tone.box, props.className)}
    >
      <Icon name={tone.icon} className={cx("mt-[3px]", tone.iconColor)} />
      <div className="min-w-0 flex-1">
        {props.title && <p className="font-semibold">{props.title}</p>}
        {props.children}
      </div>
      {props.actions && <div className="flex flex-none items-center gap-2 self-center">{props.actions}</div>}
    </div>
  );
}
