/**
 * Message page: what stands alone in the main area instead of a view, such as an error, an address that leads
 * nowhere, or a part that is not built yet. A narrow column with air around it, so it reads as a message and not as
 * a broken page.
 */
import type { ReactNode } from "react";
import styles from "./MessagePage.module.css";

/** Properties of `MessagePage`. */
export interface MessagePageProps {
  /** The element: `main` where no frame is around the message, otherwise a `section` or plain box. */
  as?: keyof typeof MESSAGE_PAGE_ELEMENTS;
  /** Heading of the message, set in the serif. */
  title?: ReactNode;
  /** Level of the heading: `h2` inside the frame, whose header already carries the `h1`. */
  heading?: keyof typeof MESSAGE_PAGE_HEADINGS;
  children: ReactNode;
}

/** Where a message page can be, each with the element it is rendered as. */
const MESSAGE_PAGE_ELEMENTS = {
  /** No frame is around the message: it is the main content of the window. */
  main: "main",
  /** Inside the frame, as a part of a page. */
  section: "section",
  /** Inside something that already says what it is: a plain box. */
  div: "div",
} as const satisfies Record<string, string>;

/** The levels the heading of a message page can take, each with its element. */
const MESSAGE_PAGE_HEADINGS = {
  /** Without a frame around the message, its heading is the page's own. */
  h1: "h1",
  /** Inside the frame, whose header already carries the `h1`. */
  h2: "h2",
} as const satisfies Record<string, string>;

/** A message that stands alone in the main area, with an optional heading. */
export function MessagePage(props: MessagePageProps) {
  const Element = MESSAGE_PAGE_ELEMENTS[props.as ?? "div"];
  const Heading = MESSAGE_PAGE_HEADINGS[props.heading ?? "h1"];
  return (
    <Element className={styles.messagePage}>
      {props.title && <Heading className={styles.title}>{props.title}</Heading>}
      {props.children}
    </Element>
  );
}
