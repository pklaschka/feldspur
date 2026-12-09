/**
 * Placeholder for an area that does not exist yet: title and one sentence on what is being built here. Only for the
 * time of the rebuild (#251); the building block disappears with stage 10.
 */
import type { ReactNode } from "react";
import styles from "./Placeholder.module.css";

/** Title and one sentence for an area that does not exist yet. */
export function Placeholder(props: { title: string; heading?: "h1" | "h2"; children: ReactNode }) {
  // Inside the frame the header already carries the page's `h1`; the placeholder then steps down a level.
  const Heading = props.heading ?? "h1";
  return (
    <section className={styles.placeholder}>
      <Heading className={styles.title}>{props.title}</Heading>
      <p className={styles.text}>{props.children}</p>
    </section>
  );
}
