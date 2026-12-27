/**
 * Note (= „Hinweis“ in place): a line or box inside the page that says what is the case here and, where it helps,
 * offers the next step. It stays until its reason is gone. For a message that follows an action and offers
 * “Rückgängig” (undo), see `Toast`.
 *
 * The tone colours it, icon and words say it. The note itself announces nothing: whoever shows it after an action
 * passes `role="status"` (or `alert` for an error), so a note that was there from the start is not read out of turn.
 */
import type { ReactNode } from "react";
import { cx } from "./cx.ts";
import { Icon, type IconName } from "./Icon.tsx";
import styles from "./Note.module.css";

/** Properties of `Note`. */
export interface NoteProps {
  tone?: NoteTone;
  /** The sentence that says what is the case, set in semibold. */
  title?: ReactNode;
  /** Buttons or links on the right: the next step. */
  actions?: ReactNode;
  /** `status` when the note appears after an action, `alert` when it reports an error. */
  role?: NoteRole;
  className?: string;
  children?: ReactNode;
}

/**
 * The tones of a note, each with the icon that says it (so a tone is never told by colour alone) and its class in
 * `Note.module.css`, set beside `.note`.
 */
const TONES = {
  /** Explains; the colours of `.note` itself. */
  info: { icon: "info", look: undefined },
  /** Wants a look. */
  warn: { icon: "warning", look: styles.warn },
  /** Something failed. */
  bad: { icon: "warning", look: styles.bad },
  /** Something stands. */
  good: { icon: "check", look: styles.good },
} as const satisfies Record<string, { icon: IconName; look: string | undefined }>;

type NoteTone = keyof typeof TONES;

/** How a note that appears later is announced, each with the value of the attribute `role` it sets. */
const NOTE_ROLES = {
  /** It appears after an action: read out when the screen reader is done with what it reads. */
  status: "status",
  /** It reports an error: read out at once. */
  alert: "alert",
} as const satisfies Record<string, string>;

/** How a note that appears later is announced. */
type NoteRole = keyof typeof NOTE_ROLES;

/** A note inside the page with icon, text and optional next step. */
export function Note(props: NoteProps) {
  const tone = TONES[props.tone ?? "info"];
  return (
    <div role={props.role && NOTE_ROLES[props.role]} className={cx(styles.note, tone.look, props.className)}>
      {/* plain: a line high like the text beside it, so the icon stands in the middle of the first line */}
      <span className={styles.icon}>
        <Icon name={tone.icon} />
      </span>
      <div className={styles.text}>
        {props.title && <p className={styles.title}>{props.title}</p>}
        {props.children}
      </div>
      {props.actions && <div className={styles.actions}>{props.actions}</div>}
    </div>
  );
}
