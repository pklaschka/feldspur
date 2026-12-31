import { useLingui } from "@lingui/react/macro";
import type { MouseEventHandler } from "react";
import type { Command } from "../commands/index.ts";
import { CommandIconButton, IconButton } from "./Button.tsx";
import { cx } from "./cx.ts";
import styles from "./EnlargeButton.module.css";

/** Properties of `EnlargeButton`: how it looks, and one of two ways to say what it does. */
export type EnlargeButtonProps = EnlargeButtonSharedProps & (EnlargeButtonWithCommand | EnlargeButtonWithHandler);

/** What both ways of using the button share: what the place it stands in needs of it. */
interface EnlargeButtonSharedProps {
  /** For a place that keeps the focus where it is while the button is pressed. */
  onMouseDown?: MouseEventHandler<HTMLButtonElement>;
  /** Another corner, or a button that always shows, where a place needs it. */
  className?: string;
}

/** The button of a place where showing large has a key (F). */
interface EnlargeButtonWithCommand {
  /**
   * The room's command that opens it in the lightbox: the button runs it, takes its name and names the key in its tooltip. The
   * caller attaches what it does (`useCommand`).
   */
  command: Command;
  onClick?: undefined;
}

/** The button of a place where showing large has no key. */
interface EnlargeButtonWithHandler {
  command?: undefined;
  /** Opens the picture or video in the lightbox, in a `Lightbox`. */
  onClick: () => void;
}

/**
 * “Groß ansehen” in the upper right corner of a picture or video, the way to its `Lightbox` for the keyboard and for
 * whoever looks for it. Place it directly in the positioned element that holds the picture: it appears while the
 * pointer is over that element, or with the focus, so the picture itself stays free to look at. With a `command` its
 * tooltip names the key as well (“Groß ansehen F”).
 */
export function EnlargeButton(props: EnlargeButtonProps) {
  const { t } = useLingui();
  if (props.command)
    return (
      <CommandIconButton
        command={props.command}
        icon="enlarge"
        size="sm"
        className={cx(styles.enlargeButton, props.className)}
        aria-haspopup="dialog"
        onMouseDown={props.onMouseDown}
      />
    );
  return (
    <IconButton
      icon="enlarge"
      size="sm"
      className={cx(styles.enlargeButton, props.className)}
      label={t({
        comment: "Button in the corner of a picture or video (a photo, a scan, a recording): shows it large",
        message: "Groß ansehen",
      })}
      aria-haspopup="dialog"
      onMouseDown={props.onMouseDown}
      onClick={props.onClick}
    />
  );
}
