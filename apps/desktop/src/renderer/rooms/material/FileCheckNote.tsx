/**
 * What the room “Material” says about the session's originals above the devices: the note while some are not at their
 * place or changed (words from issue #194: first what is safe, then the next step), and how the last check or search
 * ended. Both rest on values from the main process (`file` per row, `OriginalsSearch`); the sentences are here.
 */
import { plural } from "@lingui/core/macro";
import { Plural, Trans, useLingui } from "@lingui/react/macro";
import type { ReactNode } from "react";
import type { OriginalsSearch, SourceView } from "../../../shared/api.ts";
import { ErrorNote, getMismatchText } from "../../errors/index.ts";
import type { FileCheckOutcome } from "../../platform/index.ts";
import { CommandButton, Icon, LinkButton, Note } from "../../ui/index.ts";
import { MATERIAL_COMMANDS } from "./commands.ts";
import { FILTERS } from "./filter.ts";
import { material } from "./store.ts";
import styles from "./FileCheckNote.module.css";

/**
 * The note about the session's originals: while some are missing or changed, what that means and “Originale suchen…”;
 * after a check that found everything in order, that it did; after a search, what it linked, what it passed over and
 * why, and what is still open; after a failure, the error. Shows nothing when there is nothing to say.
 *
 * @param props.sources All files of the session; their `file` says how each original stands.
 * @param props.outcome How the last check or search ended; `null` when it was read or nothing ran.
 * @param props.onDismiss Takes the outcome away.
 * @param props.busy A check or search runs; the note then offers no second one.
 */
export function FileCheckNote(props: {
  sources: readonly SourceView[];
  outcome: FileCheckOutcome | null;
  onDismiss: () => void;
  busy: boolean;
}) {
  const { outcome } = props;
  const missingCount = props.sources.filter(FILTERS.originalMissing).length;
  const changedCount = props.sources.filter(FILTERS.originalChanged).length;
  const dismissLink = (
    <LinkButton onClick={props.onDismiss}>
      <Trans comment="Link in a note: takes the note away, nothing else changes">Ausblenden</Trans>
    </LinkButton>
  );
  if (outcome?.kind === "failed") {
    return (
      <div className={styles.fileCheckNote}>
        <ErrorNote error={outcome.error} />
        <p className={styles.dismiss}>{dismissLink}</p>
      </div>
    );
  }
  const searchResult = outcome?.kind === "searched" ? <SearchResult result={outcome.result} /> : null;
  if (missingCount + changedCount > 0) {
    return (
      <NotAtPlace
        missingCount={missingCount}
        changedCount={changedCount}
        searchResult={searchResult}
        busy={props.busy}
      />
    );
  }
  if (!outcome) return null;
  return (
    <Note
      tone="good"
      role="status"
      actions={dismissLink}
      title={
        outcome.kind === "checked" ? (
          <Trans comment="Note after checking every original again, when all are in order">
            Alle Originale sind da und unverändert.
          </Trans>
        ) : (
          <Trans comment="Note after a search for originals, when none is missing any more">
            Alle Originale sind wieder da.
          </Trans>
        )
      }
    >
      {searchResult}
    </Note>
  );
}

/** The note while originals are missing or changed: what that means, “Originale suchen…”, and a search's findings. */
function NotAtPlace(props: { missingCount: number; changedCount: number; searchResult: ReactNode; busy: boolean }) {
  const { missingCount, changedCount } = props;
  const showOnlyAffected = () =>
    material.send({ type: "setFilter", filter: missingCount ? "originalMissing" : "originalChanged" });
  return (
    <Note
      tone="warn"
      title={<Summary missingCount={missingCount} changedCount={changedCount} />}
      actions={!props.busy && <CommandButton command={MATERIAL_COMMANDS.searchOriginals} size="sm" variant="primary" />}
    >
      <p className={styles.text}>
        <Detail missingCount={missingCount} changedCount={changedCount} />{" "}
        <LinkButton onClick={showOnlyAffected}>
          {missingCount && changedCount ? (
            <Trans comment="Link in the note about originals: narrows the list to the files whose original is not found">
              Nur nicht gefundene zeigen
            </Trans>
          ) : (
            <Trans comment="Link in the note about originals: narrows the list to the files concerned">
              Nur diese zeigen
            </Trans>
          )}
        </LinkButton>
      </p>
      {props.searchResult}
    </Note>
  );
}

/** The first sentence: how many originals Feldspur does not find and how many changed. */
function Summary(props: { missingCount: number; changedCount: number }) {
  const { t } = useLingui();
  const { missingCount, changedCount } = props;
  if (missingCount && changedCount) {
    return t({
      comment: "Note in the room “Material”: some originals are not at their place, others changed",
      message: `Feldspur findet ${plural(missingCount, { one: "# Originaldatei", other: "# Originaldateien" })} nicht, ${plural(changedCount, { one: "# ist verändert", other: "# sind verändert" })}.`,
    });
  }
  if (missingCount) {
    return (
      <Plural
        comment="Note in the room “Material”: originals not at their place; “findet nicht” rather than “fehlt”, usually only the disk is not attached"
        value={missingCount}
        one="Feldspur findet # Originaldatei nicht."
        other="Feldspur findet # Originaldateien nicht."
      />
    );
  }
  return (
    <Plural
      comment="Note in the room “Material”: originals that are no longer the files that were collected"
      value={changedCount}
      one="# Originaldatei ist verändert."
      other="# Originaldateien sind verändert."
    />
  );
}

/** What that means for the project, and what helps. */
function Detail(props: { missingCount: number; changedCount: number }) {
  const { missingCount, changedCount } = props;
  if (missingCount && changedCount) {
    return (
      <Trans>
        Im Projekt ist nichts verloren: Zeiten, Mitschrift, Notizen und Tagebuchtexte sind vollständig. Veränderte
        Dateien sind nicht mehr die vom Einsammeln.
      </Trans>
    );
  }
  if (missingCount) {
    return (
      <Trans>
        Im Projekt ist nichts verloren: Zeiten, Mitschrift, Notizen und Tagebuchtexte sind vollständig. Oft ist nur die
        Festplatte nicht angeschlossen oder ein Ordner umbenannt. Für Vorschau, Tonanalyse und Ausgabe braucht Feldspur
        die Originale.
      </Trans>
    );
  }
  return (
    <Plural
      comment="Note about changed originals, after the first sentence that counts them"
      value={changedCount}
      one="Sie ist nicht mehr die Datei vom Einsammeln: Größe oder Prüfsumme sind anders. Zeiten und Mitschrift bleiben, wie sie sind, und beziehen sich auf die Datei vom Einsammeln. Eine unveränderte Kopie lässt sich neu verknüpfen."
      other="Sie sind nicht mehr die Dateien vom Einsammeln: Größe oder Prüfsumme sind anders. Zeiten und Mitschrift bleiben, wie sie sind, und beziehen sich auf die Dateien vom Einsammeln. Unveränderte Kopien lassen sich neu verknüpfen."
    />
  );
}

/** What a search in a folder came to: linked, passed over (with the reason), stopped early. */
function SearchResult(props: { result: OriginalsSearch }) {
  const { relinked, rejected, truncated } = props.result;
  const relinkedCount = relinked.length;
  const relinkedLabelsText = relinked.map((relinkedFile) => relinkedFile.label).join(", ");
  const scannedCount = props.result.scannedCount;
  return (
    <div className={styles.searched}>
      <p className={relinkedCount > 0 ? styles.found : undefined}>
        {relinkedCount > 0 && <Icon name="check" />}
        {relinkedCount > 0 ? (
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
        )}{" "}
        {truncated && (
          <Trans comment="After a search for originals that stopped early; {scannedCount}: count of files looked at">
            Die Suche hat nach {scannedCount} Dateien aufgehört. Wähl einen engeren Ordner.
          </Trans>
        )}
      </p>
      {rejected.length > 0 && (
        <ul className={styles.rejected}>
          {rejected.map((file) => (
            <RejectedFile key={`${file.label} ${file.path}`} file={file} />
          ))}
        </ul>
      )}
    </div>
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
