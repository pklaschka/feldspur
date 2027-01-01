/**
 * The folders in which the originals of the project are stored, as a table on the page “Originaldateien”: per folder
 * the sessions whose files are there, how many files, and what state they are in. A folder with files Feldspur does not
 * find offers to search for them.
 */
import { Fragment } from "react";
import { Plural, Trans, useLingui } from "@lingui/react/macro";
import type { OriginalsFolder } from "../../../shared/api/index.ts";
import { Badge, Icon, LinkButton, PathText, SessionDate, SessionDateAndTitle, Table } from "../../ui/index.ts";
import { ShowPathInFolderButton } from "../ShowPathInFolderButton.tsx";
import { useProject } from "../useProject.ts";
import styles from "./OriginalFolders.module.css";

/**
 * The folders of the project's originals as a table (Ordner, Einsatz, Dateien, Zustand). A folder with files Feldspur
 * does not find carries “Ordner suchen…”, which opens the folder dialog for just these files. At the end of a row is
 * the button that shows its folder in the file manager.
 *
 * @param props.folders The folders, sorted by path.
 * @param props.onSearch Searches for the originals that belong to the given folder.
 * @param props.onShowInFolderFailed A folder could not be shown, so it is probably gone: reads the originals again.
 * @param props.isBusy A check or search runs; no second search starts.
 */
export function OriginalFolders(props: {
  folders: OriginalsFolder[];
  onSearch: (folderPath: string) => void;
  onShowInFolderFailed: () => void;
  isBusy: boolean;
}) {
  const { t } = useLingui();
  return (
    <Table
      className={styles.originalFolders}
      stacksWhereNarrow
      captionHidden
      caption={t({
        comment: "Page “Originaldateien”: name of the table of folders for screen readers",
        message: "Ordner mit Originalen",
      })}
    >
      <thead>
        <tr>
          <th>
            <Trans comment="Table of folders with originals: column with the folder's path">Ordner</Trans>
          </th>
          <th className={styles.sessionColumnHeading}>
            <Trans comment="Table of folders with originals: column with the sessions whose files lie there">
              Einsatz
            </Trans>
          </th>
          <th data-align="end">
            <Trans comment="Table of folders with originals: column with the count of files">Dateien</Trans>
          </th>
          <th>
            <Trans comment="Table of folders with originals: column with how the files stand">Zustand</Trans>
          </th>
          <th>
            <span data-visually-hidden>
              <Trans comment="Table of folders with originals: column with the button that shows the folder in the file manager, for screen readers">
                Zeigen
              </Trans>
            </span>
          </th>
        </tr>
      </thead>
      <tbody>
        {props.folders.map((folder) => (
          <OriginalFolderRow
            key={folder.path}
            folder={folder}
            onSearch={() => props.onSearch(folder.path)}
            onShowInFolderFailed={props.onShowInFolderFailed}
            isBusy={props.isBusy}
          />
        ))}
      </tbody>
    </Table>
  );
}

/**
 * One folder as a row; the path is the row's header. The button at the end shows the folder in the file manager; a
 * folder none of whose files is there has none.
 */
function OriginalFolderRow(props: {
  folder: OriginalsFolder;
  onSearch: () => void;
  onShowInFolderFailed: () => void;
  isBusy: boolean;
}) {
  const { t } = useLingui();
  const { folder } = props;
  const foundCount = folder.fileCount - folder.missingCount;
  const { fileCount } = folder;
  const hasFoundFiles = foundCount > 0;
  return (
    <tr>
      <th scope="row" data-stacked="line" className={styles.folderCell}>
        <span className={styles.folderLabel}>
          <Icon name="folder" />
          <PathText path={folder.path} />
        </span>
      </th>
      <td className={styles.folderSessions}>
        <FolderSessions sessionIds={folder.sessionIds} />
      </td>
      <td
        data-align="end"
        className={styles.fileCount}
        data-column-label={t({
          comment:
            "Table of folders with originals: in front of the count of files where the list is narrow and has no column heads",
          message: "Dateien",
        })}
      >
        {folder.missingCount > 0 ? (
          <Trans comment="Table of folders with originals: {foundCount} of {fileCount} files are found">
            {foundCount} von {fileCount}
          </Trans>
        ) : (
          fileCount
        )}
      </td>
      <td>
        <FolderState {...props} />
      </td>
      <td data-align="end">
        {hasFoundFiles && (
          <ShowPathInFolderButton path={folder.path} shownName={folder.path} onFailed={props.onShowInFolderFailed} />
        )}
      </td>
    </tr>
  );
}

/** The sessions whose files are in a folder: one with its day and title, all of them, or the days. */
function FolderSessions(props: { sessionIds: string[] }) {
  const { project } = useProject();
  const allSessions = project?.sessions ?? [];
  const folderSessions = allSessions.filter((session) => props.sessionIds.includes(session.id));
  if (folderSessions.length > 1 && folderSessions.length === allSessions.length) {
    return (
      <Trans comment="Table of folders with originals: the folder holds files of every session">alle Einsätze</Trans>
    );
  }
  const onlySession = folderSessions.length === 1 ? folderSessions[0] : undefined;
  if (onlySession) return <SessionDateAndTitle session={onlySession} />;
  return folderSessions.map((session, sessionIndex) => (
    <Fragment key={session.id}>
      {sessionIndex > 0 && ", "}
      {/* Without a day only the name tells which session it is. */}
      {session.isDateUnknown ? session.title : <SessionDate session={session} isShort />}
    </Fragment>
  ));
}

/**
 * The state of the files in a folder: not found (with “Ordner suchen…”), changed, unchanged, or only the size known.
 */
function FolderState(props: { folder: OriginalsFolder; onSearch: () => void; isBusy: boolean }) {
  const { t } = useLingui();
  const { missingCount, changedCount, uncheckedCount, path: folderPath } = props.folder;
  if (missingCount + changedCount > 0) {
    return (
      <span className={styles.folderState}>
        {missingCount > 0 && (
          <Badge tone="bad">
            <Plural
              comment="Table of folders: files Feldspur does not find"
              value={missingCount}
              one="# fehlt"
              other="# fehlen"
            />
          </Badge>
        )}
        {changedCount > 0 && (
          <Badge tone="warn">
            <Plural
              comment="Table of folders: files that changed"
              value={changedCount}
              one="# verändert"
              other="# verändert"
            />
          </Badge>
        )}
        {missingCount > 0 && !props.isBusy && (
          <LinkButton
            onClick={props.onSearch}
            aria-label={t({
              comment:
                "Name of the link “Ordner suchen…” for screen readers; {folderPath}: the folder's old path. Keep the link's text in it",
              message: `${folderPath}: Ordner suchen…`,
            })}
          >
            <Trans comment="Table of folders: link that opens a folder dialog to find the files of this folder">
              Ordner suchen…
            </Trans>
          </LinkButton>
        )}
      </span>
    );
  }
  if (uncheckedCount > 0) {
    return (
      <p className={styles.sizeOnlyState}>
        <Trans comment="Table of folders: the size of every file is right, the checksums were not compared yet">
          Größe stimmt
        </Trans>
      </p>
    );
  }
  return (
    <p className={styles.unchangedState}>
      <Icon name="check" />
      <Trans comment="Table of folders: every file is the one that was collected">unverändert</Trans>
    </p>
  );
}
