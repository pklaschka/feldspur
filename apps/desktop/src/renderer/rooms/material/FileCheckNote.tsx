/**
 * What the room “Material” says about the session's originals above the devices: the note while some are not at their
 * place or changed (words from issue #194: first what is safe, then the next step), and how the last check or search
 * ended. Both rest on values from the main process (`file` per row, `OriginalsSearchResult`); the sentences are here.
 */
import { plural } from "@lingui/core/macro";
import { Plural, Trans, useLingui } from "@lingui/react/macro";
import type { ReactNode } from "react";
import type { OriginalsSearchResult, SourceView } from "../../../shared/api.ts";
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
 * @param props.isBusy A check or search runs; the note then offers no second one.
 */
export function FileCheckNote(props: {
  sources: readonly SourceView[];
  outcome: FileCheckOutcome | null;
  onDismiss: () => void;
  isBusy: boolean;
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
        <p className={styles.dismissLine}>{dismissLink}</p>
      </div>
    );
  }
  const searchFindings =
    outcome?.kind === "searched" ? (
      <OriginalsSearchFindings originalsSearchResult={outcome.originalsSearchResult} />
    ) : null;
  if (missingCount + changedCount > 0) {
    return (
      <NotAtPlaceNote
        missingCount={missingCount}
        changedCount={changedCount}
        searchFindings={searchFindings}
        isBusy={props.isBusy}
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
      {searchFindings}
    </Note>
  );
}

/** The note while originals are missing or changed: what that means, “Originale suchen…”, and a search's findings. */
function NotAtPlaceNote(props: {
  missingCount: number;
  changedCount: number;
  searchFindings: ReactNode;
  isBusy: boolean;
}) {
  const { missingCount, changedCount } = props;
  const showOnlyAffected = () =>
    material.send({ type: "setFilter", filter: missingCount ? "originalMissing" : "originalChanged" });
  return (
    <Note
      tone="warn"
      title={<NotAtPlaceSummary missingCount={missingCount} changedCount={changedCount} />}
      actions={
        !props.isBusy && <CommandButton command={MATERIAL_COMMANDS.searchOriginals} size="sm" variant="primary" />
      }
    >
      <p className={styles.notAtPlaceText}>
        <NotAtPlaceDetail missingCount={missingCount} changedCount={changedCount} />{" "}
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
      {props.searchFindings}
    </Note>
  );
}

/** The first sentence: how many originals Feldspur does not find and how many changed. */
function NotAtPlaceSummary(props: { missingCount: number; changedCount: number }) {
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
function NotAtPlaceDetail(props: { missingCount: number; changedCount: number }) {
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
function OriginalsSearchFindings(props: { originalsSearchResult: OriginalsSearchResult }) {
  const { relinked, rejected, truncated } = props.originalsSearchResult;
  const relinkedCount = relinked.length;
  const relinkedLabelsText = relinked.map((relinkedFile) => relinkedFile.label).join(", ");
  const scannedCount = props.originalsSearchResult.scannedCount;
  return (
    <div className={styles.searchFindings}>
      <p className={relinkedCount > 0 ? styles.relinkedLine : undefined}>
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
        <ul className={styles.rejectedFiles}>
          {rejected.map((rejectedFile) => (
            <RejectedFile key={`${rejectedFile.label} ${rejectedFile.path}`} file={rejectedFile} />
          ))}
        </ul>
      )}
    </div>
  );
}

/** A file of the same name that a search passed over, with the reason. */
function RejectedFile(props: { file: OriginalsSearchResult["rejected"][number] }) {
  const { i18n } = useLingui();
  const { label: fileLabel, path: filePath, reason } = props.file;
  return (
    <li>
      <Trans comment="After a search: a file of the same name that was not taken; {fileLabel}: short label, {filePath}: the file's path">
        {fileLabel}: <code className={styles.rejectedFilePath}>{filePath}</code> nicht übernommen.
      </Trans>{" "}
      {i18n._(getMismatchText(reason))}
    </li>
  );
}
