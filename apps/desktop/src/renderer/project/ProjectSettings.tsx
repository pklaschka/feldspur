/**
 * “Projekt und Datensatz”: what belongs to the project as a whole, in parts that the address names (`?part=`): the
 * dataset details, the backups and the change log. Further parts of the design (researchers, defaults for the export,
 * original files) come with the stages in which their rooms are built.
 */
import { useLingui } from "@lingui/react/macro";
import { Link } from "@tanstack/react-router";
import { Backups } from "./Backups.tsx";
import { ChangeLog } from "./ChangeLog.tsx";
import { DatasetPart } from "./DatasetPage.tsx";

/** The parts of the page; the first one needs no name in the address. */
export type ProjectPart = "dataset" | "backups" | "log";

/** Reads the part out of the raw values after the `?`; anything else is the first part. */
export function readProjectPart(search: Record<string, unknown>): { part?: ProjectPart } {
  return search.part === "backups" || search.part === "log" ? { part: search.part } : {};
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
  const { t } = useLingui();
  const part = props.part ?? "dataset";
  const parts: [ProjectPart, string][] = [
    ["dataset", t({ comment: "Part of “Projekt und Datensatz”", message: "Angaben zum Datensatz" })],
    ["backups", t({ comment: "Part of “Projekt und Datensatz”", message: "Sicherungen" })],
    ["log", t({ comment: "Part of “Projekt und Datensatz”", message: "Änderungsprotokoll" })],
  ];
  return (
    <div className="mx-auto grid max-w-[90rem] gap-4 px-6 py-5">
      <nav
        aria-label={t({ comment: "Name of the navigation between the parts of the page", message: "Teile der Seite" })}
        className="flex flex-wrap gap-1"
      >
        {parts.map(([id, label]) => (
          <Link
            key={id}
            to="/project"
            search={id === "dataset" ? {} : { part: id }}
            // The link marks itself (`aria-current`) when the address is exactly its own, part included.
            activeOptions={{ exact: true, includeSearch: true }}
            className={TAB}
          >
            {label}
          </Link>
        ))}
      </nav>
      {part === "dataset" && <DatasetPart />}
      {part === "backups" && <Backups />}
      {part === "log" && <ChangeLog />}
    </div>
  );
}
