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
  as?: "main" | "section" | "div";
  /** Heading of the message, set in the serif. */
  title?: ReactNode;
  /** Level of the heading: `h2` inside the frame, whose header already carries the `h1`. */
  heading?: "h1" | "h2";
  children: ReactNode;
}

/** A message that stands alone in the main area, with an optional heading. */
export function MessagePage(props: MessagePageProps) {
  const Element = props.as ?? "div";
  const Heading = props.heading ?? "h1";
  return (
    <Element className={styles.messagePage}>
      {props.title && <Heading className={styles.title}>{props.title}</Heading>}
      {props.children}
    </Element>
  );
}
