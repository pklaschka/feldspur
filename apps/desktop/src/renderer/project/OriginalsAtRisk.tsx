/**
 * The originals of the project that are changed or not found, as two notes above the folders (page
 * “Originaldateien”): each changed file with its two ways out, and how many Feldspur does not find, with the way to
 * them in the room “Material”. Both notes are parts of that page and exist nowhere else.
 */
import { plural } from "@lingui/core/macro";
import { Plural, Trans, useLingui } from "@lingui/react/macro";
import { Link } from "@tanstack/react-router";
import type { OriginalAtRisk, ProjectOriginals } from "../../shared/api.ts";
import { intlLocale } from "../i18n/index.ts";
import { Button, Note } from "../ui/index.ts";
import { useProject } from "./useProject.ts";
import styles from "./OriginalsAtRisk.module.css";

/**
 * The notes on originals at risk: a warning with every changed file (“Neue Fassung übernehmen”, “Ursprüngliche Datei
 * suchen…”) and a red note with how many of all originals Feldspur does not find, in which sessions, and a link to
 * the first of them in the room “Material”. Shows nothing while every original is in order.
 *
 * @param props.originals The project's originals; only `atRisk` and `total` are read.
 * @param props.onAccept Takes the changed file as it is now as the original.
 * @param props.onRelink Opens the file dialog to choose the original for one file.
 * @param props.busy A check or search runs; the buttons wait for it.
 */
export function OriginalsAtRisk(props: {
  originals: ProjectOriginals;
  onAccept: (file: OriginalAtRisk) => void;
  onRelink: (file: OriginalAtRisk) => void;
  busy: boolean;
}) {
  const changed = props.originals.atRisk.filter((file) => file.state === "changed");
  const missing = props.originals.atRisk.filter((file) => file.state === "missing");
  const count = changed.length;
  if (changed.length + missing.length === 0) return null;
  return (
    <div className={styles.originalsAtRisk}>
      {changed.length > 0 && (
        <Note
          tone="warn"
          title={
            <Plural
              comment="Page “Originaldateien”: originals that are no longer the files that were collected"
              value={count}
              one="# Originaldatei hat sich seit dem Einsammeln verändert."
              other="# Originaldateien haben sich seit dem Einsammeln verändert."
            />
          }
        >
          <ul className={styles.changed}>
            {changed.map((file) => (
              <Changed key={file.sourceId} file={file} {...props} />
            ))}
          </ul>
        </Note>
      )}
      {missing.length > 0 && <Missing missing={missing} total={props.originals.total} />}
    </div>
  );
}

/** One changed file: label, name and what differs, then the two ways out. */
function Changed(props: {
  file: OriginalAtRisk;
  onAccept: (file: OriginalAtRisk) => void;
  onRelink: (file: OriginalAtRisk) => void;
  busy: boolean;
}) {
  const { t } = useLingui();
  const { file } = props;
  const { label, fileName } = file;
  return (
    <li className={styles.file}>
      <p>
        <Trans comment="Page “Originaldateien”, a changed file; {label}: short label, {fileName}: the file's name">
          {label} · {fileName}
        </Trans>
        , <Difference file={file} /> <Trans>Zeiten und Mitschrift bleiben, wie sie sind.</Trans>
      </p>
      <div className={styles.actions}>
        <Button
          size="sm"
          disabled={props.busy}
          onClick={() => props.onAccept(file)}
          aria-label={t({
            comment:
              "Name of the button “Neue Fassung übernehmen” for screen readers; {label}: the file's short label. Keep the button's text in it",
            message: `${label}: Neue Fassung übernehmen`,
          })}
        >
          <Trans comment="Button: takes the changed file as it is now as the original; can be undone">
            Neue Fassung übernehmen
          </Trans>
        </Button>
        <Button
          size="sm"
          disabled={props.busy}
          onClick={() => props.onRelink(file)}
          aria-label={t({
            comment:
              "Name of the button “Ursprüngliche Datei suchen…” for screen readers; {label}: the file's short label. Keep the button's text in it",
            message: `${label}: Ursprüngliche Datei suchen…`,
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

/** What differs in a changed file, as far as known. */
function Difference(props: { file: OriginalAtRisk }) {
  const kind = props.file.mismatch?.kind;
  if (kind === "checksum")
    return <Trans comment="Page “Originaldateien”: why a file counts as changed">Prüfsumme weicht ab.</Trans>;
  if (kind === "size")
    return <Trans comment="Page “Originaldateien”: why a file counts as changed">Größe weicht ab.</Trans>;
  return (
    <Trans comment="Page “Originaldateien”: a file counts as changed, the reason is not known">
      nicht mehr die Datei vom Einsammeln.
    </Trans>
  );
}

/** The red note: how many originals Feldspur does not find, where they belong, and the way there. */
function Missing(props: { missing: OriginalAtRisk[]; total: number }) {
  const { i18n, t } = useLingui();
  const { project } = useProject();
  const count = props.missing.length;
  const total = props.total;
  const first = props.missing[0];
  const sessionIds = new Set(props.missing.map((file) => file.sessionId));
  const titles = (project?.sessions ?? [])
    .filter((session) => sessionIds.has(session.id))
    .map((session) => `„${session.title}“`);
  const sessions = new Intl.ListFormat(intlLocale(i18n.locale), { type: "conjunction" }).format(titles);
  return (
    <Note
      tone="bad"
      title={t({
        comment:
          "Page “Originaldateien”: {count} originals not found out of {total}; “findet nicht” rather than “fehlt”",
        message: `${plural(total, { one: `${count} von # Originaldatei`, other: `${count} von # Originaldateien` })} findet Feldspur nicht.`,
      })}
      actions={
        first && (
          <Link
            to="/session/$sessionId/$room"
            params={{ sessionId: first.sessionId, room: "material" }}
            search={{ source: first.sourceId }}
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
            comment="Page “Originaldateien”: the session the files not found belong to; {sessions}: its title in quotes"
            value={count}
            one={`Sie gehört zum Einsatz ${sessions}.`}
            _2={`Beide gehören zum Einsatz ${sessions}.`}
            other={`Sie gehören alle zum Einsatz ${sessions}.`}
          />
        ) : (
          <Trans comment="Page “Originaldateien”: the sessions the files not found belong to; {sessions}: their titles in quotes, joined with “und”">
            Sie gehören zu den Einsätzen {sessions}.
          </Trans>
        )}
      </p>
    </Note>
  );
}
