import type { MessageDescriptor } from "@lingui/core";
import { msg } from "@lingui/core/macro";
import { useLingui } from "@lingui/react/macro";
import { Icon } from "../../ui/index.ts";
import type { ExportFileProgressMark } from "./exportFileListRows.ts";
import styles from "./ExportFileProgressMarkSign.module.css";

/** What each mark says, in its tooltip and to screen readers. */
export const EXPORT_FILE_PROGRESS_MARK_TEXT = {
  // lingui-set comment="Room “Ausgabe”, list of files: how far a file of the running or ended export is"
  inFolder: msg`liegt im Ordner`,
  beingWritten: msg`wird gerade geschrieben`,
  notYetWritten: msg`noch nicht geschrieben`,
  failedToWrite: msg`nicht geschrieben`,
  // lingui-reset
} as const satisfies Record<ExportFileProgressMark, MessageDescriptor>;

/**
 * The mark in front of a row of the list of files while an export runs or after it ended: a tick (in the folder), a
 * filled dot (being written), a ring (not written yet) or a cross (not written). What it means is read out and shows
 * over it as the browser's own tooltip (`title`): the tooltips from `ui` only attach to buttons and links, and a mark
 * is neither.
 */
export function ExportFileProgressMarkSign(props: {
  exportFileProgressMark: ExportFileProgressMark;
  /** What the mark says where it does not stand for a file (the check of the originals); otherwise its usual text. */
  label?: string;
}) {
  const { t } = useLingui();
  const { exportFileProgressMark } = props;
  const label = props.label ?? t(EXPORT_FILE_PROGRESS_MARK_TEXT[exportFileProgressMark]);
  return (
    <span
      role="img"
      aria-label={label}
      title={label}
      data-mark={exportFileProgressMark}
      className={styles.exportFileProgressMarkSign}
    >
      {exportFileProgressMark === "inFolder" && <Icon iconName="check" />}
      {exportFileProgressMark === "failedToWrite" && <Icon iconName="close" />}
    </span>
  );
}
