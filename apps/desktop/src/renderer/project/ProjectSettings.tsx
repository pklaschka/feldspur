/**
 * “Projekt und Datensatz”: what belongs to the project as a whole, in parts that the address names (`?part=`): the
 * dataset details, the backups and the change log. Further parts of the design (researchers, defaults for the export,
 * original files) come with the stages in which their rooms are built.
 */
import type { MessageDescriptor } from "@lingui/core";
import { msg } from "@lingui/core/macro";
import { useLingui } from "@lingui/react/macro";
import { Link } from "@tanstack/react-router";
import { Backups } from "./Backups.tsx";
import { ChangeLog } from "./ChangeLog.tsx";
import { DatasetPart } from "./DatasetPage.tsx";

/** The parts of the page in the order of their tabs, each with its name. The source of `ProjectPart`. */
const PART_LABEL = {
  /** The details that describe the dataset; the part that opens without a name in the address. */
  dataset: msg({ comment: "Part of “Projekt und Datensatz”", message: "Angaben zum Datensatz" }),
  /** The backups of the project. */
  backups: msg({ comment: "Part of “Projekt und Datensatz”", message: "Sicherungen" }),
  /** The log of everything that was changed in the project. */
  log: msg({ comment: "Part of “Projekt und Datensatz”", message: "Änderungsprotokoll" }),
} as const satisfies Record<string, MessageDescriptor>;

/** A part of the page: the keys of `PART_LABEL`. */
export type ProjectPart = keyof typeof PART_LABEL;

/** The part that opens when the address names none. */
const FIRST_PART: ProjectPart = "dataset";

const PARTS = Object.keys(PART_LABEL) as ProjectPart[];

/** Reads the part out of the raw values after the `?`; anything else is the first part. */
export function readProjectPart(search: Record<string, unknown>): { part?: ProjectPart } {
  const part = PARTS.find((id) => id === search.part);
  return part && part !== FIRST_PART ? { part } : {};
}

const TAB =
  "rounded-lg px-3 py-1.5 text-ink-2 transition-colors duration-(--motion-fast) ease-(--ease-out) hover:bg-sunken " +
  "aria-[current=page]:bg-panel aria-[current=page]:font-semibold aria-[current=page]:text-ink " +
  "aria-[current=page]:shadow-xs";

/**
 * The content of the page “Projekt und Datensatz”: a row of tabs and, below it, the part that is open: the dataset
 * details (the default), the backups or the change log. The tabs are links, so each part has its own address
 * (`/project?part=backups`).
 *
 * @param props.part The part the address names; without one the dataset details.
 */
export function ProjectSettings(props: { part?: ProjectPart }) {
  const { t, i18n } = useLingui();
  const part = props.part ?? FIRST_PART;
  return (
    <div className="mx-auto grid max-w-[90rem] gap-4 px-6 py-5">
      <nav
        aria-label={t({ comment: "Name of the navigation between the parts of the page", message: "Teile der Seite" })}
        className="flex flex-wrap gap-1"
      >
        {PARTS.map((id) => (
          <Link
            key={id}
            to="/project"
            search={id === FIRST_PART ? {} : { part: id }}
            // The link marks itself (`aria-current`) when the address is exactly its own, part included.
            activeOptions={{ exact: true, includeSearch: true }}
            className={TAB}
          >
            {i18n._(PART_LABEL[id])}
          </Link>
        ))}
      </nav>
      {part === "dataset" && <DatasetPart />}
      {part === "backups" && <Backups />}
      {part === "log" && <ChangeLog />}
    </div>
  );
}
