/** One group of the page “Vorgaben für die Ausgabe”: its heading in small capitals and what belongs to it. */
import { useId, type ReactNode } from "react";
import { Caption } from "../ui/index.ts";
import styles from "./OutputDefaultsGroup.module.css";

/**
 * A named group of settings.
 *
 * @param props.heading Its name, such as “Montagevideo”.
 * @param props.children The fields of the group, one below the other.
 */
export function OutputDefaultsGroup(props: { heading: ReactNode; children: ReactNode }) {
  const headingId = useId();
  return (
    <section aria-labelledby={headingId} className={styles.outputDefaultsGroup}>
      <Caption as="h3" id={headingId}>
        {props.heading}
      </Caption>
      {props.children}
    </section>
  );
}
