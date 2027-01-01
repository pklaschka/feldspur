import { useLingui } from "@lingui/react/macro";
import type { ReactNode } from "react";
import { Icon, type IconName } from "../../../ui/index.ts";
import styles from "./ExportFileRow.module.css";

/**
 * One row of the list of files in the room “Ausgabe”, as a list item: in front a checkbox or a mark (`lead`), then
 * the icon, the name in bold with the file's ending in monospace and what the file is for, and at the right its size
 * or what the next export does with it. `children` are shown below the text, as wide as text and right column together
 * (the video settings).
 */
export function ExportFileRow(props: {
  lead: ReactNode;
  icon: IconName;
  rowTitle: string;
  /** The ending, the fixed name or the format of the file, in monospace; `null`: none. */
  fileEnding: string | null;
  purpose: ReactNode;
  /** What is shown at the right; without it the column is empty. */
  aside?: ReactNode;
  /** The file is not part of the export: the row steps back. */
  isNotChosen?: boolean;
  children?: ReactNode;
}) {
  return (
    <li className={styles.exportFileRow} data-not-chosen={props.isNotChosen || undefined}>
      {props.lead}
      <Icon name={props.icon} className={styles.icon} />
      <p className={styles.text}>
        <strong className={styles.name}>{props.rowTitle}</strong>
        {props.fileEnding && (
          <>
            {" "}
            <FileEndingAnnouncement fileEnding={props.fileEnding} />
            <code className={styles.fileEnding}>{props.fileEnding}</code>
          </>
        )}{" "}
        <small className={styles.purpose}>{props.purpose}</small>
      </p>
      {props.aside && <p className={styles.aside}>{props.aside}</p>}
      {props.children && <div className={styles.below}>{props.children}</div>}
    </li>
  );
}

/** What screen readers say before the ending: “Endung .docx”, “Datei manifest-sha256.txt”; nothing before a format. */
function FileEndingAnnouncement(props: { fileEnding: string }) {
  const { t } = useLingui();
  if (!props.fileEnding.includes(".")) return null;
  return (
    <span data-visually-hidden>
      {props.fileEnding.startsWith(".")
        ? t({ comment: "Read out before a file's ending, like “Endung .docx”", message: "Endung" })
        : t({
            comment: "Read out before a file's fixed name, like “Datei manifest-sha256.txt”",
            message: "Datei",
          })}{" "}
    </span>
  );
}
