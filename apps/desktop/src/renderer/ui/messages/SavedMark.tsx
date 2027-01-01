/**
 * The mark “Gespeichert” of a form that saves by itself (“Projekt und Datensatz”, the dialog “Einsatzdaten”, the card
 * of a diary entry). The same word is announced to screen readers after each save (`SAVED`), so what is seen and what
 * is heard agree.
 */
import { useRef } from "react";
import { msg } from "@lingui/core/macro";
import { useLingui } from "@lingui/react/macro";
import { cx } from "../cx.ts";
import { Icon } from "../Icon.tsx";
import { useSettle } from "./settle.ts";
import styles from "./SavedMark.module.css";

/** “Gespeichert”, after a form saved by itself; shown by `SavedMark` and announced. */
export const SAVED = msg({
  comment: "Status after a form saved by itself; shown next to it and announced",
  message: "Gespeichert",
});

/**
 * The word “Gespeichert” with a tick. It lights up with every save, even if it was there already, so that a second save
 * is seen like the first. Keep it mounted between saves: a mark that has just been mounted cannot tell a new save from
 * an old one.
 *
 * @param props.savedAt When the last save was sent (ms since 1970); changes with every save.
 * @param props.isShown Whether the last save has arrived.
 * @param props.className Where the mark sits in its form.
 */
export function SavedMark(props: { savedAt: number; isShown: boolean; className?: string }) {
  const { t } = useLingui();
  const savedMarkRef = useRef<HTMLSpanElement>(null);
  // `null` while there is nothing to say: only a save that arrived lights the word up.
  useSettle(savedMarkRef, props.isShown && props.savedAt > 0 ? props.savedAt : null);
  return (
    <span ref={savedMarkRef} className={cx(styles.savedMark, props.className)}>
      {props.isShown && (
        <>
          <Icon name="check" />
          {t(SAVED)}
        </>
      )}
    </span>
  );
}
