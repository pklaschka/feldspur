/**
 * One group of the page “Vorgaben für die Ausgabe”: its heading in small capitals and what belongs to it, and what the
 * fields of every group get.
 */
import { useId, type ReactNode } from "react";
import type { ProjectExportDefaults } from "../../../../shared/api/index.ts";
import { Caption, cx } from "../../../ui/index.ts";
import styles from "./ProjectExportDefaultsGroup.module.css";

/** What the fields of a group get: the defaults and the call that changes some of them. */
export interface ProjectExportDefaultsFieldsProps {
  projectExportDefaults: ProjectExportDefaults;
  onChange: (patch: Partial<ProjectExportDefaults>) => void;
}

/**
 * A named group of settings.
 *
 * @param props.heading Its name, such as “Montagevideo”.
 * @param props.className Class of the group, for what is laid out in it.
 * @param props.children The fields of the group, one below the other.
 */
export function ProjectExportDefaultsGroup(props: { heading: ReactNode; className?: string; children: ReactNode }) {
  const headingId = useId();
  return (
    <section aria-labelledby={headingId} className={cx(styles.projectExportDefaultsGroup, props.className)}>
      <Caption as="h3" id={headingId}>
        {props.heading}
      </Caption>
      {props.children}
    </section>
  );
}
