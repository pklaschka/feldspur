/**
 * LinkButton: a button that reads as a link in running text. For an action that stands inside a sentence, such as
 * opening the handbook from a hint; whatever leads to another page of the app is a real link (`<a>`), and an action
 * that stands on its own is a `Button`.
 */
import type { ComponentProps } from "react";
import { cx } from "../cx.ts";
import styles from "./LinkButton.module.css";

/**
 * A button inside running text that looks like the links around it: terracotta and underlined. As a switch for a mode
 * (`aria-pressed`), it looks pressed while the mode is on, like the toggles of `Button`.
 *
 * @param props Everything a `<button>` takes, except its `type`, which is always `button`.
 */
export function LinkButton(props: Omit<ComponentProps<"button">, "type">) {
  const { className, ...rest } = props;
  return <button type="button" className={cx(styles.linkButton, className)} {...rest} />;
}
