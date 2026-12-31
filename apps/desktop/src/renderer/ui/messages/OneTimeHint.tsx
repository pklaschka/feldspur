/**
 * One-time hint (= „einmaliger Hinweis“): a quiet line with a tip that shows up once the person has done something
 * the slow way a few times (“Schneller geht es mit der Tastatur …”), with “Verstanden”, after which it never comes
 * back. The block only draws; when it is shown and that it was dismissed, the caller remembers
 * (`useOneTimeHint` in `platform`, which `ui` does not know).
 */
import { Trans } from "@lingui/react/macro";
import type { ReactNode } from "react";
import { Button } from "../buttons/Button.tsx";
import { cx } from "../cx.ts";
import { Icon } from "../Icon.tsx";
import styles from "./OneTimeHint.module.css";

/** Properties of `OneTimeHint`. */
export interface OneTimeHintProps {
  /** Whether the hint stands; the region for it stays in the page either way. */
  shown: boolean;
  /** “Verstanden”: the caller remembers it, so the hint never shows again. */
  onDismiss: () => void;
  className?: string;
  /** The tip, one or two sentences; keys in `Kbd`. */
  children: ReactNode;
}

/**
 * A hint that appears once and leaves with “Verstanden”. Place it where it is to appear and keep it there: it is a
 * live region (`role="status"`) that is always drawn and empty while `shown` is false, so screen readers announce
 * the tip when it comes. Dismissing it with the keyboard leaves the focus to the caller (`onDismiss`), since the
 * button goes with the hint.
 */
export function OneTimeHint(props: OneTimeHintProps) {
  return (
    <div role="status" className={cx(styles.oneTimeHint, props.className)} data-shown={props.shown || undefined}>
      {props.shown && (
        <>
          <Icon name="info" />
          <p className={styles.text}>{props.children}</p>
          <Button size="sm" variant="ghost" onClick={props.onDismiss}>
            <Trans comment="Button on a hint that is shown once: the person has read it, it never shows again">
              Verstanden
            </Trans>
          </Button>
        </>
      )}
    </div>
  );
}
