import type { ReactNode } from "react";
import { I18nRoot } from "../../i18n/index.ts";
import { SharedTooltip } from "../../ui/index.ts";
import styles from "./Stage.module.css";

/**
 * The page for one building block in the gallery: a main area with the title as heading, and below it the block's
 * `StageRow`s of states. Sets up the language like the app's root, so a state needs nothing else around it.
 *
 * @param props.wide For whole pages and rooms, which need more width than a single building block.
 */
export function Stage(props: { title: string; wide?: boolean; children: ReactNode }) {
  return (
    <I18nRoot>
      <main className={styles.stage} data-wide={props.wide || undefined}>
        <h1 className={styles.title}>{props.title}</h1>
        {props.children}
      </main>
      <SharedTooltip />
    </I18nRoot>
  );
}
