/**
 * The part “Originaldateien” of “Projekt und Datensatz”: where the originals of every session lie and how they stand.
 * Feldspur only reads them; checking reads every file in full, searching recognises files by checksum, and only
 * relinking or taking a changed file as the new version changes the project (both can be undone).
 *
 * The values come from the main process (`apps/desktop/src/main/project-originals.ts`).
 */
import { Plural, Trans, useLingui } from "@lingui/react/macro";
import type { FileCheckRun, OriginalsSearch, ProjectOriginals } from "../../shared/api.ts";
import { ErrorNote, getMismatchText } from "../errors/index.ts";
import { formatDateTime } from "../i18n/index.ts";
import { Button, LinkButton, Note, Progress, Sheet } from "../ui/index.ts";
import { OriginalFolders } from "./OriginalFolders.tsx";
import { OriginalsAtRisk } from "./OriginalsAtRisk.tsx";
import { useProjectOriginals } from "./useProjectOriginals.ts";
import styles from "./Originals.module.css";

/**
 * The part “Originaldateien” of “Projekt und Datensatz”: a sheet with “Alle Prüfsummen prüfen” and “Originale
 * suchen…”, the originals that are changed or not found with their next steps, the folders as a table and when all
 * were last read in full; below it two boxes on moving to another disk and on handing the originals over. Takes no
 * props: it reads the originals itself.
 */
export function Originals() {
  const project = useProjectOriginals();
  const { originals, activeRun, isBusy } = project;
  const shownError = project.error ?? project.checkError ?? project.searchError;
  const hasNoOriginals = originals?.total === 0;
  // A section of the page without a name of its own: the sheet inside is the named region.
  return (
    <section className={styles.originals}>
      {shownError ? <ErrorNote error={shownError} /> : null}
      <Sheet
        heading={<Trans comment="Heading of the part on the original files of a project">Originaldateien</Trans>}
        description={<Trans>Feldspur merkt sich, wo die Originale liegen, und rührt sie nie an.</Trans>}
        actions={
          !hasNoOriginals && (
            <>
              <Button icon="shield" disabled={isBusy} onClick={project.startCheck}>
                <Trans comment="Button: reads every original of the project again and compares its checksum">
                  Alle Prüfsummen prüfen
                </Trans>
              </Button>
              <Button variant="primary" icon="folder" disabled={isBusy} onClick={() => project.startSearch()}>
                <Trans comment="Button: opens a folder dialog and looks there for originals Feldspur does not find">
                  Originale suchen…
                </Trans>
              </Button>
            </>
          )
        }
      >
        <div className={styles.content}>
          {/* The live region stays put and only its content changes, so screen readers announce it (AGENTS.md).
              No element fits: `<output>` would take the role, but holds phrasing content only. */}
          <div className={styles.runStatus} role="status">
            {activeRun && <RunProgress activeRun={activeRun} onCancel={project.cancelRun} />}
          </div>
          {project.searchResult && (
            <SearchResult result={project.searchResult} onDismiss={project.dismissSearchResult} />
          )}
          {originals && <Body originals={originals} actions={project} busy={isBusy} />}
        </div>
      </Sheet>
      <Hints hasNoOriginals={hasNoOriginals} />
    </section>
  );
}

/** The two boxes below the sheet: moving to another disk, handing the originals over. Beside the page's matter. */
function Hints(props: { hasNoOriginals: boolean }) {
  const { hasNoOriginals } = props;
  return (
    <aside className={styles.cards}>
      {/* Without originals there is nothing to search for yet. */}
      {!hasNoOriginals && (
        <Sheet
          quiet
          heading={<Trans comment="Heading of a box beside the originals">Umgezogen oder neue Festplatte?</Trans>}
        >
          <p>
            <Trans>
              „Originale suchen…“ durchsucht einen Ordner und erkennt jede Datei an ihrer Prüfsumme wieder, auch wenn
              sie anders heißt.
            </Trans>
          </p>
        </Sheet>
      )}
      <Sheet quiet heading={<Trans comment="Heading of a box beside the originals">Originale mitgeben</Trans>}>
        <p>
          <Trans>
            Fürs Archiv kopiert die Ausgabe die Originale und die Projektdatei mit in den Ordner. Das schaltest du beim
            Ausgeben ein.
          </Trans>
        </p>
      </Sheet>
    </aside>
  );
}

/** The sheet's content once the originals are known: files at risk, the folders, when all were read in full. */
function Body(props: { originals: ProjectOriginals; actions: ReturnType<typeof useProjectOriginals>; busy: boolean }) {
  const { i18n } = useLingui();
  const { originals, actions } = props;
  if (originals.total === 0) {
    return (
      <p className={styles.muted}>
        <Trans>
          Noch keine Originale. Feldspur merkt sich ihren Ort, sobald du im Raum „Material“ Dateien einsammelst.
        </Trans>
      </p>
    );
  }
  const { checkedAt } = originals;
  const checkedAtText = checkedAt && formatDateTime(checkedAt, i18n.locale);
  return (
    <>
      <OriginalsAtRisk
        originals={originals}
        onAcceptNewVersion={actions.acceptNewVersion}
        onRelink={actions.relink}
        busy={props.busy}
      />
      <OriginalFolders folders={originals.folders} onSearch={actions.startSearch} busy={props.busy} />
      <p className={styles.checked}>
        {checkedAt && checkedAtText ? (
          <Trans comment="Below the folders of originals; {checkedAtText}: date and time of the last full check">
            Zuletzt vollständig geprüft: <time dateTime={checkedAt}>{checkedAtText}</time>
          </Trans>
        ) : (
          <Trans comment="Below the folders of originals, before the first full check since Feldspur started">
            Seit dem Start von Feldspur noch nicht vollständig geprüft. Bis dahin vergleicht Feldspur nur die Größe.
          </Trans>
        )}{" "}
        {!checkedAtText && !props.busy && (
          <LinkButton onClick={actions.startCheck}>
            <Trans comment="Link after the sentence that the originals were not read in full yet">Jetzt prüfen</Trans>
          </LinkButton>
        )}
      </p>
    </>
  );
}

/**
 * A check or search while it runs: what Feldspur does, the file in hand, a bar; a check can be stopped (what was read
 * so far counts).
 */
function RunProgress(props: { activeRun: FileCheckRun; onCancel: () => void }) {
  const { t } = useLingui();
  const { task, progress, cancelling } = props.activeRun;
  const doneCount = progress?.done ?? 0;
  const fileCount = progress?.total ?? 0;
  const checkedFraction = task === "checking" && fileCount > 0 ? doneCount / fileCount : undefined;
  return (
    <div className={styles.running}>
      <div className={styles.runningLine}>
        <p>
          <strong>
            <Headline activeRun={props.activeRun} />
          </strong>{" "}
          {progress?.fileName && <span className={styles.file}>{progress.fileName}</span>}
        </p>
        {task === "checking" &&
          (cancelling ? (
            <p className={styles.muted}>
              <Trans comment="While a check of the originals is being stopped">Bricht ab…</Trans>
            </p>
          ) : (
            <Button size="sm" onClick={props.onCancel}>
              <Trans comment="Button: stops the check of all originals; what was read so far counts">Abbrechen</Trans>
            </Button>
          ))}
      </div>
      <Progress
        label={t({ comment: "Name of the bar while the originals are checked or searched", message: "Originale" })}
        value={checkedFraction}
      />
    </div>
  );
}

/** The sentence that says what Feldspur is doing right now. */
function Headline(props: { activeRun: FileCheckRun }) {
  const { task, progress } = props.activeRun;
  const doneCount = progress?.done ?? 0;
  const fileCount = progress?.total ?? 0;
  const currentNumber = Math.min(doneCount + 1, fileCount);
  if (task === "checking") {
    return fileCount > 0 ? (
      <Trans comment="While every original is read again; {currentNumber}: the file in hand, {fileCount}: count of files">
        Feldspur prüft die Originale: {currentNumber} von {fileCount}.
      </Trans>
    ) : (
      <Trans comment="While every original is read again, before the first report">Feldspur prüft die Originale.</Trans>
    );
  }
  if (progress?.phase === "checking") {
    return (
      <Trans comment="While searching a folder, second step: files of the right size are compared by checksum">
        Feldspur vergleicht Prüfsummen.
      </Trans>
    );
  }
  return (
    <Plural
      comment="While searching a folder for originals, first step; the count of files looked at grows"
      value={doneCount}
      one="Feldspur durchsucht den Ordner: # Datei angesehen."
      other="Feldspur durchsucht den Ordner: # Dateien angesehen."
    />
  );
}

/** What the last search came to: linked again, passed over with the reason, stopped early. */
function SearchResult(props: { result: OriginalsSearch; onDismiss: () => void }) {
  const { relinked, rejected, truncated } = props.result;
  const relinkedCount = relinked.length;
  const scannedCount = props.result.scannedCount;
  const relinkedLabelsText = relinked.map((relinkedFile) => relinkedFile.label).join(", ");
  return (
    <Note
      // A file passed over is no good news, even next to one that was found.
      tone={relinkedCount > 0 && rejected.length === 0 ? "good" : "info"}
      role="status"
      actions={
        <LinkButton onClick={props.onDismiss}>
          <Trans comment="Link in a note: takes the note away, nothing else changes">Ausblenden</Trans>
        </LinkButton>
      }
      title={
        relinkedCount > 0 ? (
          <Plural
            comment="After a search for originals; {relinkedLabelsText}: the short labels of the files linked again, e.g. “V-04, V-05”"
            value={relinkedCount}
            one={`# Original wieder verknüpft: ${relinkedLabelsText}.`}
            other={`# Originale wieder verknüpft: ${relinkedLabelsText}.`}
          />
        ) : (
          <Trans comment="After a search for originals that found none">
            In diesem Ordner lag keins der gesuchten Originale.
          </Trans>
        )
      }
    >
      {truncated && (
        <p>
          <Trans comment="After a search for originals that stopped early; {scannedCount}: count of files looked at">
            Die Suche hat nach {scannedCount} Dateien aufgehört. Wähl einen engeren Ordner.
          </Trans>
        </p>
      )}
      {rejected.length > 0 && (
        <ul className={styles.rejected}>
          {rejected.map((file) => (
            <RejectedFile key={`${file.label} ${file.path}`} file={file} />
          ))}
        </ul>
      )}
    </Note>
  );
}

/** A file of the same name that a search passed over, with the reason. */
function RejectedFile(props: { file: OriginalsSearch["rejected"][number] }) {
  const { i18n } = useLingui();
  const { label: fileLabel, path: filePath, reason } = props.file;
  return (
    <li>
      <Trans comment="After a search: a file of the same name that was not taken; {fileLabel}: short label, {filePath}: the file's path">
        {fileLabel}: <span className={styles.path}>{filePath}</span> nicht übernommen.
      </Trans>{" "}
      {i18n._(getMismatchText(reason))}
    </li>
  );
}
