import type { ReactNode } from "react";
import { Caption } from "../../../../ui/index.ts";
import styles from "./ListSectionHeader.module.css";

/**
 * The heading of a section of the list on the left of the room “Transkription” (“Aufnahmen”, “Tagebuch”, “Kontext”,
 * “Fotos”), small and in capitals as in the design, with room at the right end for the section's own action (“2 noch
 * ohne Zeilen”, “Nach Seite ordnen”).
 *
 * @param props.id Id of the heading, so the section can name itself by it (`aria-labelledby`).
 * @param props.children The action at the right end; nothing for none.
 */
export function ListSectionHeader(props: { id: string; title: string; children?: ReactNode }) {
  return (
    <div className={styles.listSectionHeader}>
      <Caption as="h3" id={props.id}>
        {props.title}
      </Caption>
      {props.children}
    </div>
  );
}
