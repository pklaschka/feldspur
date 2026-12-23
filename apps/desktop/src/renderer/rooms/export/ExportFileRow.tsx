import { useLingui } from "@lingui/react/macro";
import type { ReactNode } from "react";
import { Icon, type IconName } from "../../ui/index.ts";
import styles from "./ExportFileRow.module.css";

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

/**
 * One row of the list of files in the room “Ausgabe”, as a list item: in front a checkbox or a mark (`lead`), then
 * the icon, the name in bold with the file's ending in monospace and what the file is for, and at the right its size
 * or what the next export does with it. `children` stand below the text, as wide as text and right column together
 * (the video settings).
 */
export function ExportFileRow(props: {
  lead: ReactNode;
  icon: IconName;
  name: string;
  /** The ending, the fixed name or the format of the file, in monospace; `null`: none. */
  fileEnding: string | null;
  purpose: ReactNode;
  /** What stands at the right; nothing leaves the column empty. */
  aside?: ReactNode;
  /** The file is not part of the export: the row steps back. */
  isNotChosen?: boolean;
  children?: ReactNode;
}) {
  return (
    <li className={styles.exportFileRow} data-not-chosen={props.isNotChosen || undefined}>
      <span className={styles.lead}>{props.lead}</span>
      <span className={styles.icon}>
        <Icon name={props.icon} />
      </span>
      <p className={styles.text}>
        <strong className={styles.name}>{props.name}</strong>
        {props.fileEnding && (
          <>
            {" "}
            <span className={styles.fileEnding}>
              <FileEndingAnnouncement fileEnding={props.fileEnding} />
              {props.fileEnding}
            </span>
          </>
        )}{" "}
        <span className={styles.purpose}>{props.purpose}</span>
      </p>
      <span className={styles.aside}>{props.aside}</span>
      {props.children && <div className={styles.below}>{props.children}</div>}
    </li>
  );
}
