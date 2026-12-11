import { fromWire } from "@feldspur/core/errors";
import { Plural, Trans, useLingui } from "@lingui/react/macro";
import { ErrorNote } from "../../errors/index.ts";
import type { OtherDay } from "../../../shared/api.ts";
import type { Collected as Outcome } from "../../platform/index.ts";
import { LinkButton, Note } from "../../ui/index.ts";
import { WARNING_TEXT } from "./collectText.ts";
import { OtherDays } from "./OtherDays.tsx";
import styles from "./Collected.module.css";

/**
 * What still needs a look after collecting, in the room “Material” above the devices: files that could not be read
 * and were skipped (each with its reason), files that were taken over although something about them stayed unknown
 * (no time of day, no length), files of another day than the session's (with the question whether they belong into a
 * session of their own), that collecting was cancelled, or that it failed as a whole. A collecting run that went
 * through without remarks shows nothing here; its message appears at the lower edge. Stays until closed or until
 * the next collecting run starts.
 *
 * @param props.sessionDate The session's calendar day, “2026-09-14”.
 * @param props.presentIds Ids of the files in the session now: files of another day that are gone are not asked about.
 * @param props.onClose Takes the note away.
 * @param props.onMoveDay Called with the other day whose files are to go into a session of their own.
 * @param props.onKeepDay Called with the other day whose files stay.
 */
export function Collected(props: {
  collected: Outcome;
  sessionDate: string;
  presentIds: ReadonlySet<string>;
  onClose: () => void;
  onMoveDay: (day: OtherDay) => void;
  onKeepDay: (day: OtherDay) => void;
}) {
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
  const otherDays = stillPresent(collected.otherDays, props.presentIds);
  const hasRemarks = collected.skipped !== null || collected.warnings.length > 0;
  if (!hasRemarks && otherDays.length === 0) return null;
  return (
    <div className={styles.collected}>
      {collected.skipped && <ErrorNote error={fromWire(collected.skipped)} />}
      {collected.warnings.length > 0 && <Warnings warnings={collected.warnings} />}
      <OtherDays
        days={otherDays}
        sessionDate={props.sessionDate}
        onMoveDay={props.onMoveDay}
        onKeepDay={props.onKeepDay}
      />
      {/* The question about a day is answered with its own buttons; only remarks are simply put away. */}
      {hasRemarks && <p className={styles.close}>{close}</p>}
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

/** The other days with only the files that are still in the session; days without any drop out. */
function stillPresent(otherDays: readonly OtherDay[], presentIds: ReadonlySet<string>): OtherDay[] {
  return otherDays
    .map((day) => ({ ...day, sourceIds: day.sourceIds.filter((id) => presentIds.has(id)) }))
    .filter((day) => day.sourceIds.length > 0);
}
