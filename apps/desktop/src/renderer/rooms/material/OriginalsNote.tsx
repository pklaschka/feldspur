/**
 * What the room “Material” says about the session's originals above the devices: the note while some are not at their
 * place or changed (words from issue #194: first what is safe, then the next step), and how the last check or search
 * ended. Both rest on values from the main process (`file` per row, `OriginalsSearch`); the sentences are here.
 */
import { plural } from "@lingui/core/macro";
import { Plural, Trans, useLingui } from "@lingui/react/macro";
import type { ReactNode } from "react";
import type { OriginalsSearch, SourceRow } from "../../../shared/api.ts";
import { ErrorNote, mismatchText } from "../../errors/index.ts";
import type { OriginalsOutcome } from "../../platform/index.ts";
import { CommandButton, Icon, LinkButton, Note } from "../../ui/index.ts";
import { MATERIAL_COMMANDS } from "./commands.ts";
import { FILTERS } from "./filter.ts";
import { material } from "./store.ts";
import styles from "./OriginalsNote.module.css";

/**
 * The note about the session's originals: while some are missing or changed, what that means and “Originale suchen…”;
 * after a check that found everything in order, that it did; after a search, what it linked, what it passed over and
 * why, and what is still open; after a failure, the error. Shows nothing when there is nothing to say.
 *
 * @param props.rows All files of the session; their `file` says how each original stands.
 * @param props.outcome How the last check or search ended; `null` when it was read or nothing ran.
 * @param props.onDismiss Takes the outcome away.
 * @param props.busy A check or search runs; the note then offers no second one.
 */
export function OriginalsNote(props: {
  rows: readonly SourceRow[];
  outcome: OriginalsOutcome | null;
  onDismiss: () => void;
  busy: boolean;
}) {
  const { outcome } = props;
  const missing = props.rows.filter(FILTERS.originalMissing).length;
  const changed = props.rows.filter(FILTERS.originalChanged).length;
  const dismiss = (
    <LinkButton onClick={props.onDismiss}>
      <Trans comment="Link in a note: takes the note away, nothing else changes">Ausblenden</Trans>
    </LinkButton>
  );
  if (outcome?.kind === "failed") {
    return (
      <div className={styles.originalsNote}>
        <ErrorNote error={outcome.error} />
        <p className={styles.dismiss}>{dismiss}</p>
      </div>
    );
  }
  const searched = outcome?.kind === "searched" ? <Searched result={outcome.result} /> : null;
  if (missing + changed > 0) {
    return <NotAtPlace missing={missing} changed={changed} searched={searched} busy={props.busy} />;
  }
  if (!outcome) return null;
  return (
    <Note
      tone="good"
      role="status"
      actions={dismiss}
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
      {searched}
    </Note>
  );
}

/** The note while originals are missing or changed: what that means, “Originale suchen…”, and a search's findings. */
function NotAtPlace(props: { missing: number; changed: number; searched: ReactNode; busy: boolean }) {
  const { missing, changed } = props;
  const showOnlyAffected = () =>
    material.send({ type: "setFilter", filter: missing ? "originalMissing" : "originalChanged" });
  return (
    <Note
      tone="warn"
      title={<Summary missing={missing} changed={changed} />}
      actions={!props.busy && <CommandButton command={MATERIAL_COMMANDS.searchOriginals} size="sm" variant="primary" />}
    >
      <p className={styles.text}>
        <Detail missing={missing} changed={changed} />{" "}
        <LinkButton onClick={showOnlyAffected}>
          {missing && changed ? (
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
      {props.searched}
    </Note>
  );
}

/** The first sentence: how many originals Feldspur does not find and how many changed. */
function Summary(props: { missing: number; changed: number }) {
  const { t } = useLingui();
  const { missing, changed } = props;
  if (missing && changed) {
    return t({
      comment: "Note in the room “Material”: some originals are not at their place, others changed",
      message: `Feldspur findet ${plural(missing, { one: "# Originaldatei", other: "# Originaldateien" })} nicht, ${plural(changed, { one: "# ist verändert", other: "# sind verändert" })}.`,
    });
  }
  if (missing) {
    return (
      <Plural
        comment="Note in the room “Material”: originals not at their place; “findet nicht” rather than “fehlt”, usually only the disk is not attached"
        value={missing}
        one="Feldspur findet # Originaldatei nicht."
        other="Feldspur findet # Originaldateien nicht."
      />
    );
  }
  return (
    <Plural
      comment="Note in the room “Material”: originals that are no longer the files that were collected"
      value={changed}
      one="# Originaldatei ist verändert."
      other="# Originaldateien sind verändert."
    />
  );
}

/** What that means for the project, and what helps. */
function Detail(props: { missing: number; changed: number }) {
  const { missing, changed } = props;
  if (missing && changed) {
    return (
      <Trans>
        Im Projekt ist nichts verloren: Zeiten, Mitschrift, Notizen und Tagebuchtexte sind vollständig. Veränderte
        Dateien sind nicht mehr die vom Einsammeln.
      </Trans>
    );
  }
  if (missing) {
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
      value={changed}
      one="Sie ist nicht mehr die Datei vom Einsammeln: Größe oder Prüfsumme sind anders. Zeiten und Mitschrift bleiben, wie sie sind, und beziehen sich auf die Datei vom Einsammeln. Eine unveränderte Kopie lässt sich neu verknüpfen."
      other="Sie sind nicht mehr die Dateien vom Einsammeln: Größe oder Prüfsumme sind anders. Zeiten und Mitschrift bleiben, wie sie sind, und beziehen sich auf die Dateien vom Einsammeln. Unveränderte Kopien lassen sich neu verknüpfen."
    />
  );
}

/** What a search in a folder came to: linked, passed over (with the reason), stopped early. */
function Searched(props: { result: OriginalsSearch }) {
  const { relinked, rejected, truncated } = props.result;
  const count = relinked.length;
  const labels = relinked.map((found) => found.label).join(", ");
  const scanned = props.result.scanned;
  return (
    <div className={styles.searched}>
      <p className={count > 0 ? styles.found : undefined}>
        {count > 0 && <Icon name="check" />}
        {count > 0 ? (
          <Plural
            comment="After a search for originals; {labels}: the short labels of the files linked again, e.g. “V-04, V-05”"
            value={count}
            one={`# Original wieder verknüpft: ${labels}.`}
            other={`# Originale wieder verknüpft: ${labels}.`}
          />
        ) : (
          <Trans comment="After a search for originals that found none">
            In diesem Ordner lag keins der gesuchten Originale.
          </Trans>
        )}{" "}
        {truncated && (
          <Trans comment="After a search for originals that stopped early; {scanned}: count of files looked at">
            Die Suche hat nach {scanned} Dateien aufgehört. Wähl einen engeren Ordner.
          </Trans>
        )}
      </p>
      {rejected.length > 0 && (
        <ul className={styles.rejected}>
          {rejected.map((file) => (
            <Rejected key={`${file.label} ${file.path}`} file={file} />
          ))}
        </ul>
      )}
    </div>
  );
}

/** A file of the same name that a search passed over, with the reason. */
function Rejected(props: { file: OriginalsSearch["rejected"][number] }) {
  const { i18n } = useLingui();
  const { label, path, reason } = props.file;
  return (
    <li>
      <Trans comment="After a search: a file of the same name that was not taken; {label}: short label, {path}: the file's path">
        {label}: <span className={styles.path}>{path}</span> nicht übernommen.
      </Trans>{" "}
      {i18n._(mismatchText(reason))}
    </li>
  );
}
