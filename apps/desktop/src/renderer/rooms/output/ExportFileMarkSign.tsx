import type { MessageDescriptor } from "@lingui/core";
import { msg } from "@lingui/core/macro";
import { useLingui } from "@lingui/react/macro";
import { Icon } from "../../ui/index.ts";
import type { ExportFileMark } from "./exportFileListRows.ts";
import styles from "./ExportFileMarkSign.module.css";

/** What each mark says, in its tooltip and to screen readers. */
export const EXPORT_FILE_MARK_TEXT = {
  // lingui-set comment="Room “Ausgabe”, list of files: how far a file of the running or ended export is"
  inFolder: msg`liegt im Ordner`,
  beingWritten: msg`wird gerade geschrieben`,
  notYetWritten: msg`noch nicht geschrieben`,
  notWritten: msg`nicht geschrieben`,
  // lingui-reset
} as const satisfies Record<ExportFileMark, MessageDescriptor>;

/**
 * The mark in front of a row of the list of files while an export runs or after it ended: a tick (in the folder), a
 * filled dot (being written), a ring (not written yet) or a cross (not written). What it means is read out and shows
 * over it as the browser's own tooltip (`title`): the tooltips from `ui` only attach to buttons and links, and a mark
 * is neither.
 */
export function ExportFileMarkSign(props: {
  exportFileMark: ExportFileMark;
  /** What the mark says where it does not stand for a file (the check of the originals); otherwise its usual text. */
  label?: string;
}) {
  const { t } = useLingui();
  const { exportFileMark } = props;
  const label = props.label ?? t(EXPORT_FILE_MARK_TEXT[exportFileMark]);
  return (
    <span role="img" aria-label={label} title={label} data-mark={exportFileMark} className={styles.exportFileMarkSign}>
      {exportFileMark === "inFolder" && <Icon name="check" />}
      {exportFileMark === "notWritten" && <Icon name="close" />}
    </span>
  );
}
