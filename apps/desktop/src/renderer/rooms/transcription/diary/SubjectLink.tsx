/**
 * A link inside the diary transcription sheet that opens another subject of the room: the next entries after “Danach:”,
 * the context items an entry refers to, the entries a context item is mentioned in.
 */
import { createLink } from "@tanstack/react-router";
import type { ComponentPropsWithRef } from "react";
import { cx } from "../../../ui/index.ts";
import styles from "./SubjectLink.module.css";

/** The plain `<a>` behind `SubjectLink`, which the router fills in. */
function SubjectAnchor({ className, children, ...anchorProps }: ComponentPropsWithRef<"a">) {
  return (
    <a {...anchorProps} className={cx(styles.subjectLink, className)}>
      {children}
    </a>
  );
}

/**
 * A quiet link of the router to a subject of the room “Transkription” (so “Zurück” leads back to the entry one came
 * from): it reads like the text around it and is underlined under the pointer and with the focus. Takes `to`,
 * `params` and `search` like the router's `Link`. What is typed in the sheet is saved as the sheet is left.
 */
export const SubjectLink = createLink(SubjectAnchor);
