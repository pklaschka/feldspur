/**
 * The originals of the project that are changed or not found, as two notes above the folders (page
 * “Originaldateien”): each changed file with its two ways out and the button that shows it in
 * the file manager, and how many Feldspur does not find, with the way to
 * them in the room “Material”. Both notes are parts of that page and exist nowhere else.
 */
import { plural } from "@lingui/core/macro";
import { Plural, Trans, useLingui } from "@lingui/react/macro";
import { Link } from "@tanstack/react-router";
import type { OriginalAtRisk, ProjectOriginals } from "../../../shared/api/index.ts";
import { getShowInFolderLabel } from "../../commands/index.ts";
import { toIntlLocale } from "../../i18n/index.ts";
import { Button, Note } from "../../ui/index.ts";
import { useProject } from "../useProject.ts";
import styles from "./OriginalsAtRisk.module.css";

/**
 * The notes on originals at risk: a warning with every changed file (“Neue Fassung übernehmen”, “Ursprüngliche Datei
 * suchen…”) and a red note with how many of all originals Feldspur does not find, in which sessions, and a link to
 * the first of them in the room “Material”. Shows nothing while every original is in order.
 *
 * @param props.originals The project's originals; only `atRisk` and `total` are read.
 * @param props.onAcceptNewVersion Takes the changed file as it is now as the original.
 * @param props.onRelink Opens the file dialog to choose the original for one file.
 * @param props.onShowInFolder Shows the changed file in the file manager, to look at what it is now.
 * @param props.isBusy A check or search runs; the buttons that change something wait for it.
 */
export function OriginalsAtRisk(props: {
  originals: ProjectOriginals;
  onAcceptNewVersion: (file: OriginalAtRisk) => void;
  onRelink: (file: OriginalAtRisk) => void;
  onShowInFolder: (file: OriginalAtRisk) => void;
  isBusy: boolean;
}) {
  const changedFiles = props.originals.atRisk.filter((file) => file.state === "changed");
  const missingFiles = props.originals.atRisk.filter((file) => file.state === "missing");
  const changedCount = changedFiles.length;
  if (changedCount + missingFiles.length === 0) return null;
  return (
    <div className={styles.originalsAtRisk}>
      {changedFiles.length > 0 && (
        <Note
          tone="warn"
          title={
            <Plural
              comment="Page “Originaldateien”: originals that are no longer the files that were collected"
              value={changedCount}
              one="Eine Originaldatei hat sich seit dem Einsammeln verändert."
              other="# Originaldateien haben sich seit dem Einsammeln verändert."
            />
          }
        >
          <ul className={styles.changedFiles}>
            {changedFiles.map((file) => (
              <ChangedFile key={file.sourceId} file={file} {...props} />
            ))}
          </ul>
        </Note>
      )}
      {missingFiles.length > 0 && <MissingFilesNote missingFiles={missingFiles} totalCount={props.originals.total} />}
    </div>
  );
}

/** One changed file: label and name, a sentence on what differs, then the way to the file and the two ways out. */
function ChangedFile(props: {
  file: OriginalAtRisk;
  onAcceptNewVersion: (file: OriginalAtRisk) => void;
  onRelink: (file: OriginalAtRisk) => void;
  onShowInFolder: (file: OriginalAtRisk) => void;
  isBusy: boolean;
}) {
  const { t } = useLingui();
  const { file } = props;
  const { label: fileLabel, fileName } = file;
  return (
    <li className={styles.changedFile}>
      <p>
        <Trans comment="Page “Originaldateien”, a changed file, followed by sentences on it; {fileLabel}: short label, {fileName}: the file's name">
          <strong>
            {fileLabel} · {fileName}
          </strong>
          :
        </Trans>{" "}
        <DifferenceSentence file={file} /> <Trans>Zeiten und Mitschrift bleiben, wie sie sind.</Trans>
      </p>
      <div className={styles.changedFileActions}>
        <ShowChangedFileInFolderButton file={file} onShowInFolder={props.onShowInFolder} />
        <Button
          size="sm"
          disabled={props.isBusy}
          onClick={() => props.onAcceptNewVersion(file)}
          aria-label={t({
            comment:
              "Name of the button “Neue Fassung übernehmen” for screen readers; {fileLabel}: the file's short label. Keep the button's text in it",
            message: `${fileLabel}: Neue Fassung übernehmen`,
          })}
        >
          <Trans comment="Button: takes the changed file as it is now as the original; can be undone">
            Neue Fassung übernehmen
          </Trans>
        </Button>
        <Button
          size="sm"
          disabled={props.isBusy}
          onClick={() => props.onRelink(file)}
          aria-label={t({
            comment:
              "Name of the button “Ursprüngliche Datei suchen…” for screen readers; {fileLabel}: the file's short label. Keep the button's text in it",
            message: `${fileLabel}: Ursprüngliche Datei suchen…`,
          })}
        >
          <Trans comment="Button: opens a file dialog to choose an unchanged copy of the original">
            Ursprüngliche Datei suchen…
          </Trans>
        </Button>
      </div>
    </li>
  );
}

/** “Im Finder zeigen” (named by the system) at a changed file, to look at what it is now before deciding. */
function ShowChangedFileInFolderButton(props: {
  file: OriginalAtRisk;
  onShowInFolder: (file: OriginalAtRisk) => void;
}) {
  const { i18n, t } = useLingui();
  const { label: fileLabel } = props.file;
  const showInFolderLabel = i18n._(getShowInFolderLabel());
  return (
    <Button
      size="sm"
      onClick={() => props.onShowInFolder(props.file)}
      aria-label={t({
        comment:
          "Name of the button “Im Finder zeigen” for screen readers; {fileLabel}: the file's short label, {showInFolderLabel}: the button's text, which differs by system",
        message: `${fileLabel}: ${showInFolderLabel}`,
      })}
    >
      {showInFolderLabel}
    </Button>
  );
}

/** One full sentence on what differs in a changed file, as far as known (“Prüfsumme weicht ab.”). */
function DifferenceSentence(props: { file: OriginalAtRisk }) {
  const mismatchKind = props.file.mismatch?.kind;
  if (mismatchKind === "checksum")
    return <Trans comment="Page “Originaldateien”: why a file counts as changed">Prüfsumme weicht ab.</Trans>;
  if (mismatchKind === "size")
    return <Trans comment="Page “Originaldateien”: why a file counts as changed">Größe weicht ab.</Trans>;
  return (
    <Trans comment="Page “Originaldateien”: a file counts as changed, the reason is not known">
      Sie ist nicht mehr die Datei vom Einsammeln.
    </Trans>
  );
}

/** The red note: how many originals Feldspur does not find, where they belong, and the way there. */
function MissingFilesNote(props: { missingFiles: OriginalAtRisk[]; totalCount: number }) {
  const { i18n, t } = useLingui();
  const { project } = useProject();
  const missingCount = props.missingFiles.length;
  const { totalCount } = props;
  const firstMissingFile = props.missingFiles[0];
  const sessionIds = new Set(props.missingFiles.map((missingFile) => missingFile.sessionId));
  const sessionTitles = (project?.sessions ?? [])
    .filter((session) => sessionIds.has(session.id))
    .map((session) => {
      const sessionTitle = session.title;
      return t({
        comment: "A session's title in quotation marks, within a list of titles",
        message: `„${sessionTitle}“`,
      });
    });
  const sessionsText = new Intl.ListFormat(toIntlLocale(i18n.locale), { type: "conjunction" }).format(sessionTitles);
  return (
    <Note
      tone="bad"
      title={t({
        comment:
          "Page “Originaldateien”: {missingCount} originals not found out of {totalCount}; “findet nicht” rather than “fehlt”",
        message: `${plural(totalCount, { one: "Die einzige Originaldatei", other: plural(missingCount, { one: `Eine von ${totalCount} Originaldateien`, other: `# von ${totalCount} Originaldateien` }) })} findet Feldspur nicht.`,
      })}
      actions={
        firstMissingFile && (
          <Link
            to="/session/$sessionId/$room"
            params={{ sessionId: firstMissingFile.sessionId, room: "material" }}
            search={{ source: firstMissingFile.sourceId }}
          >
            <Trans comment="Link from the page “Originaldateien” to the first file not found in the room “Material”">
              Im Material zeigen
            </Trans>
          </Link>
        )
      }
    >
      <p>
        {sessionIds.size === 1 ? (
          <Plural
            comment="Page “Originaldateien”: the session the files not found belong to; {sessionsText}: its title in quotes"
            value={missingCount}
            one={`Sie gehört zum Einsatz ${sessionsText}.`}
            _2={`Beide gehören zum Einsatz ${sessionsText}.`}
            other={`Sie gehören alle zum Einsatz ${sessionsText}.`}
          />
        ) : (
          <Trans comment="Page “Originaldateien”: the sessions the files not found belong to; {sessionsText}: their titles in quotes, joined with “und”">
            Sie gehören zu den Einsätzen {sessionsText}.
          </Trans>
        )}
      </p>
    </Note>
  );
}
