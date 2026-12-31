import type { I18n } from "@lingui/core";
import { msg } from "@lingui/core/macro";
import { Trans, useLingui } from "@lingui/react/macro";
import type { ReactNode } from "react";
import type {
  ProjectExportDefaults,
  ExportFileKind,
  MontagePosition,
  SessionExportOverview,
} from "../../../../shared/api/index.ts";
import { formatBytes } from "../../../i18n/index.ts";
import { Caption, Checkbox, Icon, Sheet } from "../../../ui/index.ts";
import type { ExportFileListRow } from "./exportFileListRows.ts";
import { EXPORT_FILE_PROGRESS_MARK_TEXT, ExportFileProgressMarkSign } from "./ExportFileProgressMarkSign.tsx";
import { MontageVideoPurpose, SessionTranscriptPurpose, ViewerNeedsVideoNote } from "./ExportFilePurpose.tsx";
import { ExportFileRow } from "./ExportFileRow.tsx";
import { EXPORT_FILE_GROUPS, EXPORT_FILE_ROWS, type ExportFileGroup } from "./exportFileRows.ts";
import styles from "./ExportFileList.module.css";

/** What the list needs to know besides its rows. */
export interface ExportFileListProps {
  exportFileListRows: readonly ExportFileListRow[];
  sessionExportOverview: SessionExportOverview;
  projectExportDefaults: ProjectExportDefaults;
  /** The cut this session gets: real time without episodes, whatever the default says. */
  isRealtime: boolean;
  /** Where the rendering of the montage video is; `null` while it does not run. */
  montagePosition: MontagePosition | null;
  /** Behind “nicht geschrieben”, in a few words why (“1,2 GB Platz fehlen”); `null`: nothing to add. */
  failureReason: string | null;
  /** The boxes cannot be changed: nothing to export, or an export is being started. */
  isChoiceDisabled: boolean;
  onChangeProjectExportDefaults: (patch: Partial<ProjectExportDefaults>) => void;
  /** The first row, “Originale geprüft”, during and directly after an export. */
  originalsCheckedRow?: ReactNode;
  /** The video settings, below the row of the montage video. */
  montageVideoSettings?: ReactNode;
}

/** What the right column says the next export does with a file. */
const NEXT_ACTION_TEXT = {
  // lingui-set comment="Room “Ausgabe”, list of files, right column: what the next export does with the file"
  write: msg`wird neu geschrieben`,
  keep: msg`bleibt liegen`,
  remove: msg`wird aus dem Ordner gelöscht`,
  // lingui-reset
} as const;

/**
 * The list of files in the room “Ausgabe”, one sheet: the row “Originale geprüft” (during and after an export), then
 * the three groups “Immer dabei” (with a lock: cannot be left out), “Montagevideo” and “Nachweise”. Each row has a
 * checkbox, and a tick saves at once into the project's defaults; only while an export runs a mark stands there and says
 * how far each file is. After an export that stopped the mark stands behind the name, with what became of the file. A
 * group without rows is left out.
 */
export function ExportFileList(props: ExportFileListProps) {
  const { t } = useLingui();
  const groups = Object.keys(EXPORT_FILE_GROUPS) as ExportFileGroup[];
  return (
    <Sheet flush className={styles.exportFileList}>
      {props.originalsCheckedRow && <ul className={styles.rows}>{props.originalsCheckedRow}</ul>}
      {groups.map((group) => {
        const rowsOfGroup = props.exportFileListRows.filter(
          (row) => EXPORT_FILE_ROWS[row.exportFileKind].group === group,
        );
        if (rowsOfGroup.length === 0) return null;
        return (
          <section key={group} className={styles.group}>
            <header className={styles.groupHeader}>
              <Caption as="h3">{t(EXPORT_FILE_GROUPS[group])}</Caption>
              {group === "always" && (
                <p className={styles.lockNote}>
                  <Icon name="lock" />
                  <Trans comment="Room “Ausgabe”, behind the heading “Immer dabei” of the list of files">
                    lässt sich nicht abwählen
                  </Trans>
                </p>
              )}
            </header>
            <ul className={styles.rows}>
              {rowsOfGroup.map((exportFileListRow) => (
                <ExportFileListRowItem
                  key={exportFileListRow.exportFileKind}
                  {...props}
                  exportFileListRow={exportFileListRow}
                />
              ))}
            </ul>
          </section>
        );
      })}
    </Sheet>
  );
}

/** One row of the list with its checkbox or mark. */
function ExportFileListRowItem(props: ExportFileListProps & { exportFileListRow: ExportFileListRow }) {
  const { i18n, t } = useLingui();
  const { exportFileListRow } = props;
  const { exportFileKind, exportFileProgressMark, isChosen, isChoosable } = exportFileListRow;
  const rowText = EXPORT_FILE_ROWS[exportFileKind];
  const name = t(rowText.name);
  const showsSettings = exportFileKind === "montageVideo" && isChosen && isChoosable;
  return (
    <ExportFileRow
      lead={
        !isChoosable ? (
          <ExportFileProgressMarkSign exportFileProgressMark={exportFileProgressMark ?? "notYetWritten"} />
        ) : (
          <Checkbox
            labelHidden
            checked={isChosen}
            locked={rowText.defaultsKey === null}
            disabled={props.isChoiceDisabled}
            onChange={(isChecked) => props.onChangeProjectExportDefaults(getChoicePatch(exportFileKind, isChecked))}
          >
            {name}
          </Checkbox>
        )
      }
      icon={rowText.icon}
      rowTitle={name}
      fileEnding={rowText.fileEnding}
      purpose={<ExportFilePurposeOfRow {...props} />}
      aside={getExportFileAside(exportFileListRow, i18n)}
      isNotChosen={!isChosen}
    >
      {showsSettings ? props.montageVideoSettings : undefined}
    </ExportFileRow>
  );
}

/** What stands behind the name of a row: the outcome of a stopped export, or what the file is for. */
function ExportFilePurposeOfRow(props: ExportFileListProps & { exportFileListRow: ExportFileListRow }) {
  const { t } = useLingui();
  const { exportFileListRow, sessionExportOverview, projectExportDefaults } = props;
  const { exportFileKind } = exportFileListRow;
  if (exportFileListRow.describesOutcome)
    return <ExportFileOutcome exportFileListRow={exportFileListRow} failureReason={props.failureReason} />;
  if (exportFileKind === "sessionTranscript")
    return <SessionTranscriptPurpose sessionTranscriptLineCount={sessionExportOverview.sessionTranscriptLineCount} />;
  if (exportFileKind === "montageVideo")
    return (
      <MontageVideoPurpose
        sessionExportOverview={sessionExportOverview}
        exportSettings={projectExportDefaults}
        isChosen={exportFileListRow.isChosen}
        isRealtime={props.isRealtime}
        montagePosition={exportFileListRow.exportFileProgressMark === "beingWritten" ? props.montagePosition : null}
        isInFolder={exportFileListRow.exportFileProgressMark === "inFolder"}
      />
    );
  if (exportFileKind === "viewer" && !projectExportDefaults.video && exportFileListRow.isChoosable)
    return (
      <ViewerNeedsVideoNote
        isDisabled={props.isChoiceDisabled}
        onChooseBoth={() => props.onChangeProjectExportDefaults(getChoicePatch("viewer", true))}
      />
    );
  const { purpose } = EXPORT_FILE_ROWS[exportFileKind];
  return purpose ? t(purpose) : null;
}

/** What stands behind the name of a row whose export stopped: what became of the file, with its mark. */
function ExportFileOutcome(props: { exportFileListRow: ExportFileListRow; failureReason: string | null }) {
  const { t } = useLingui();
  const exportFileProgressMark = props.exportFileListRow.exportFileProgressMark ?? "notYetWritten";
  if (exportFileProgressMark === "notYetWritten") return t(EXPORT_FILE_PROGRESS_MARK_TEXT.notYetWritten);
  if (exportFileProgressMark !== "failedToWrite")
    return (
      <>
        <Icon name="check" className={styles.writtenIcon} />
        {t(EXPORT_FILE_PROGRESS_MARK_TEXT[exportFileProgressMark])}
      </>
    );
  return (
    <>
      <strong className={styles.failedToWrite}>{t(EXPORT_FILE_PROGRESS_MARK_TEXT.failedToWrite)}</strong>
      {props.failureReason && ` · ${props.failureReason}`}
    </>
  );
}

/** The change of the defaults behind a tick: the viewer brings the montage video along, the video takes the viewer with it. */
function getChoicePatch(exportFileKind: ExportFileKind, isChosen: boolean): Partial<ProjectExportDefaults> {
  if (exportFileKind === "viewer" && isChosen) return { video: true, viewer: true };
  if (exportFileKind === "montageVideo" && !isChosen) return { video: false, viewer: false };
  const { defaultsKey } = EXPORT_FILE_ROWS[exportFileKind];
  return defaultsKey ? { [defaultsKey]: isChosen } : {};
}

/** The right column of a row: what the next export does with the file, or its size; `null`: neither is known. */
function getExportFileAside(exportFileListRow: ExportFileListRow, i18n: I18n): ReactNode {
  const { announcedNextAction, sizeBytes } = exportFileListRow;
  if (announcedNextAction === "keep") return i18n._(NEXT_ACTION_TEXT.keep);
  if (announcedNextAction)
    return (
      <strong className={styles.nextAction} data-next-action={announcedNextAction}>
        {i18n._(NEXT_ACTION_TEXT[announcedNextAction])}
      </strong>
    );
  return sizeBytes === null ? null : formatBytes(sizeBytes, i18n.locale);
}
