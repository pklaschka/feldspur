/**
 * The folders in which the originals of the project lie, as a table on the page “Originaldateien”: per folder the
 * sessions whose files lie there, how many files, and how they stand. A folder with files Feldspur does not find
 * offers to search for them.
 */
import { Fragment } from "react";
import { Plural, Trans, useLingui } from "@lingui/react/macro";
import type { OriginalsFolder } from "../../shared/api.ts";
import { formatDay } from "../i18n/index.ts";
import { Badge, Icon, LinkButton, Table } from "../ui/index.ts";
import { useProject } from "./useProject.ts";
import styles from "./OriginalFolders.module.css";

/**
 * The folders of the project's originals as a table (Ordner, Einsatz, Dateien, Zustand). A folder with files Feldspur
 * does not find carries “Ordner suchen…”, which opens the folder dialog for just these files.
 *
 * @param props.folders The folders, sorted by path.
 * @param props.onSearch Searches for the originals that belong to the given folder.
 * @param props.busy A check or search runs; no second search starts.
 */
export function OriginalFolders(props: { folders: OriginalsFolder[]; onSearch: (dir: string) => void; busy: boolean }) {
  const { t } = useLingui();
  return (
    <Table
      className={styles.originalFolders}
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
          <th>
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
        </tr>
      </thead>
      <tbody>
        {props.folders.map((folder) => (
          <Folder key={folder.dir} folder={folder} onSearch={() => props.onSearch(folder.dir)} busy={props.busy} />
        ))}
      </tbody>
    </Table>
  );
}

/** One folder as a row; the path is the row's header. */
function Folder(props: { folder: OriginalsFolder; onSearch: () => void; busy: boolean }) {
  const { folder } = props;
  const foundCount = folder.fileCount - folder.missingCount;
  const { fileCount } = folder;
  return (
    <tr>
      <th scope="row" className={styles.dir}>
        <span className={styles.folder}>
          <Icon name="folder" />
          <span className={styles.path}>{folder.dir}</span>
        </span>
      </th>
      <td>
        <Sessions ids={folder.sessionIds} />
      </td>
      <td data-align="end" className={styles.count}>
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
    </tr>
  );
}

/** The sessions whose files lie in a folder: one with its day and title, all of them, or the days. */
function Sessions(props: { ids: string[] }) {
  const { i18n } = useLingui();
  const { project } = useProject();
  const allSessions = project?.sessions ?? [];
  const sessions = allSessions.filter((session) => props.ids.includes(session.id));
  if (sessions.length > 1 && sessions.length === allSessions.length) {
    return (
      <Trans comment="Table of folders with originals: the folder holds files of every session">alle Einsätze</Trans>
    );
  }
  const formatDayElement = (date: string) => <time dateTime={date}>{formatDay(date, i18n.locale)}</time>;
  const onlySession = sessions.length === 1 ? sessions[0] : undefined;
  if (onlySession) {
    return (
      <>
        {formatDayElement(onlySession.date)} {onlySession.title}
      </>
    );
  }
  return sessions.map((session, sessionIndex) => (
    <Fragment key={session.id}>
      {sessionIndex > 0 && ", "}
      {formatDayElement(session.date)}
    </Fragment>
  ));
}

/** How the files of a folder stand: not found (with “Ordner suchen…”), changed, unchanged, or only the size known. */
function FolderState(props: { folder: OriginalsFolder; onSearch: () => void; busy: boolean }) {
  const { t } = useLingui();
  const { missingCount, changedCount, uncheckedCount, dir: folderPath } = props.folder;
  if (missingCount + changedCount > 0) {
    return (
      <span className={styles.state}>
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
        {missingCount > 0 && !props.busy && (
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
      <span className={styles.muted}>
        <Trans comment="Table of folders: the size of every file is right, the checksums were not compared yet">
          Größe stimmt
        </Trans>
      </span>
    );
  }
  return (
    <span className={styles.good}>
      <Icon name="check" />
      <Trans comment="Table of folders: every file is the one that was collected">unverändert</Trans>
    </span>
  );
}
