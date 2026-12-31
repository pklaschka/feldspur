import type { ReactNode } from "react";
import { I18nRoot } from "../../../i18n/index.ts";
import { SharedTooltip } from "../../../ui/index.ts";
import styles from "./Lone.module.css";

/**
 * The page for one message on its own (not found, an error), placed as the app places it. Its heading is only there
 * for screen readers; the message brings its own visible one.
 */
export function Lone(props: { children: ReactNode }) {
  return (
    <I18nRoot>
      <main className={styles.lone}>
        <h1 data-visually-hidden>Meldung</h1>
        {props.children}
      </main>
      <SharedTooltip />
    </I18nRoot>
  );
}
