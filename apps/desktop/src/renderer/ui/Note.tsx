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
import styles from "./Note.module.css";

/**
 * The tones of a note, each with the icon that says it, so a tone is never told by colour alone: `info` explains,
 * `warn` wants a look, `bad` says something failed, `good` says something stands.
 */
const ICON = { info: "info", warn: "warning", bad: "warning", good: "check" } as const satisfies Record<
  string,
  IconName
>;

type NoteTone = keyof typeof ICON;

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
  return (
    <div role={props.role} data-tone={props.tone ?? "info"} className={cx(styles.note, props.className)}>
      <Icon name={ICON[props.tone ?? "info"]} />
      <div className={styles.text}>
        {props.title && <p className={styles.title}>{props.title}</p>}
        {props.children}
      </div>
      {props.actions && <div className={styles.actions}>{props.actions}</div>}
    </div>
  );
}
