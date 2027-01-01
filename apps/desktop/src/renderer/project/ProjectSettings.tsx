/**
 * “Projekt und Datensatz”: what belongs to the project as a whole, in parts with an address each (`/project/dataset`,
 * `/project/researchers`, `/project/export`, `/project/backups`, `/project/log`, `/project/originals`): the dataset
 * details, the researchers, the defaults for the export, the backups, the change log and the original files. The router
 * hangs the parts below `/project`; this file draws the navigation at the side and leaves the place beside it to the
 * part that is open.
 */
import type { MessageDescriptor } from "@lingui/core";
import { msg } from "@lingui/core/macro";
import { useLingui } from "@lingui/react/macro";
import { Link, Outlet } from "@tanstack/react-router";
import { Icon, type IconName } from "../ui/index.ts";
import styles from "./ProjectSettings.module.css";

/**
 * The parts of the page in the order of their navigation, each with its name. The keys are the last segment of the
 * part's address; the router has one route per key, and a key without one fails the type check of the entry's link.
 */
const PROJECT_PART_LABEL = {
  /** The details that describe the dataset; the part that `/project` itself leads to. */
  dataset: msg({ comment: "Part of “Projekt und Datensatz”", message: "Angaben zum Datensatz" }),
  /** Who was in the field and which devices they carried. */
  researchers: msg({ comment: "Part of “Projekt und Datensatz”", message: "Forschende" }),
  /** What every export writes, how and into which folder. */
  export: msg({ comment: "Part of “Projekt und Datensatz”", message: "Vorgaben für die Ausgabe" }),
  /** The backups of the project. */
  backups: msg({ comment: "Part of “Projekt und Datensatz”", message: "Sicherungen" }),
  /** The log of everything that was changed in the project. */
  log: msg({ comment: "Part of “Projekt und Datensatz”", message: "Änderungsprotokoll" }),
  /** Where the originals of every session are stored and what state they are in. */
  originals: msg({ comment: "Part of “Projekt und Datensatz”", message: "Originaldateien" }),
} as const satisfies Record<string, MessageDescriptor>;

/** A part of the page: the keys of `PROJECT_PART_LABEL`. */
export type ProjectPart = keyof typeof PROJECT_PART_LABEL;

/** The icon before the name of each part in the navigation, as in the design. */
const PROJECT_PART_ICON = {
  dataset: "box",
  researchers: "people",
  export: "video",
  backups: "disk",
  log: "history",
  originals: "folder",
} as const satisfies Record<ProjectPart, IconName>;

/** The parts in the order of their navigation. */
const PROJECT_PARTS = Object.keys(PROJECT_PART_LABEL) as ProjectPart[];

/**
 * The frame of the page “Projekt und Datensatz” (design screen `projekt`): the navigation between the parts in a column
 * at the side and, beside it, the part that is open (the child route of `/project`). The entries are links to the
 * parts' addresses, each with an icon before its name; the open one carries `aria-current`.
 */
export function ProjectSettings() {
  const { t, i18n } = useLingui();
  return (
    <div className={styles.projectSettings}>
      <nav
        aria-label={t({ comment: "Name of the navigation between the parts of the page", message: "Teile der Seite" })}
        className={styles.partNavigation}
      >
        {PROJECT_PARTS.map((projectPart) => (
          <Link key={projectPart} to={`/project/${projectPart}` as const} className={styles.partLink}>
            <Icon name={PROJECT_PART_ICON[projectPart]} />
            {i18n._(PROJECT_PART_LABEL[projectPart])}
          </Link>
        ))}
      </nav>
      <div className={styles.openPart}>
        <Outlet />
      </div>
    </div>
  );
}

/** Whether a segment of an address names a part of the page (such as `log` in `/project/log`). */
export function isProjectPart(segment: string): segment is ProjectPart {
  return Object.hasOwn(PROJECT_PART_LABEL, segment);
}

/** The name of a part of the page, such as “Sicherungen”, untranslated; `undefined` for a key that names no part. */
export function findProjectPartLabel(projectPart: string): MessageDescriptor | undefined {
  return isProjectPart(projectPart) ? PROJECT_PART_LABEL[projectPart] : undefined;
}
