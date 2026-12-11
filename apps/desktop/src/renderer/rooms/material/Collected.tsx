import { fromWire } from "@feldspur/core/errors";
import { Plural, Trans, useLingui } from "@lingui/react/macro";
import { ErrorNote } from "../../errors/index.ts";
import type { Collected as Outcome } from "../../platform/index.ts";
import { LinkButton, Note } from "../../ui/index.ts";
import { WARNING_TEXT } from "./collectText.ts";
import styles from "./Collected.module.css";

/**
 * What still needs a look after collecting, in the room “Material” above the devices: files that could not be read
 * and were skipped (each with its reason), files that were taken over although something about them stayed unknown
 * (no time of day, no length), that collecting was cancelled, or that it failed as a whole. A collecting run that
 * went through without remarks shows nothing here; its message appears at the lower edge. Stays until closed or
 * until the next collecting run starts.
 *
 * @param props.onClose Takes the note away.
 */
export function Collected(props: { collected: Outcome; onClose: () => void }) {
  const { collected } = props;
  const close = (
    <LinkButton onClick={props.onClose}>
      <Trans comment="Link in a note: takes the note away, nothing else changes">Ausblenden</Trans>
    </LinkButton>
  );
  if (collected.kind === "failed") {
    return (
      <div className={styles.collected}>
        <ErrorNote error={collected.error} />
        <p className={styles.close}>{close}</p>
      </div>
    );
  }
  if (collected.kind === "cancelled") {
    const { read, total } = collected;
    return (
      <Note
        role="status"
        actions={close}
        title={
          <Trans comment="Note after a cancelled collecting run">Einsammeln abgebrochen, nichts übernommen.</Trans>
        }
      >
        {total > 0 && (
          <p>
            <Trans comment="Note after a cancelled collecting run; {read}, {total}: counts of files">
              {read} von {total} Dateien waren gelesen. Beim nächsten Versuch liest Feldspur sie nicht noch einmal.
            </Trans>
          </p>
        )}
      </Note>
    );
  }
  return (
    <div className={styles.collected}>
      {collected.skipped && <ErrorNote error={fromWire(collected.skipped)} />}
      {collected.warnings.length > 0 && <Warnings warnings={collected.warnings} />}
      <p className={styles.close}>{close}</p>
    </div>
  );
}

/** The files that were taken over although reading could not find out everything, each with what is missing. */
function Warnings(props: { warnings: Extract<Outcome, { kind: "done" }>["warnings"] }) {
  const { i18n } = useLingui();
  const count = new Set(props.warnings.map((warning) => warning.fileName)).size;
  return (
    <Note
      tone="warn"
      role="status"
      title={
        <Plural
          comment="Note after collecting, above a list of files with what could not be read about each"
          value={count}
          one="Bei # Datei fehlt noch etwas."
          other="Bei # Dateien fehlt noch etwas."
        />
      }
    >
      <ul className={styles.files}>
        {props.warnings.map((warning) => (
          <li key={`${warning.fileName} ${warning.kind}`}>
            <strong>{warning.fileName}</strong> {i18n._(WARNING_TEXT[warning.kind])}
          </li>
        ))}
      </ul>
    </Note>
  );
}
