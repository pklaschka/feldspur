/** What became of one session in “Alle Einsätze ausgeben” (`ProjectExportOutcomeDialog.tsx`). */
import { restoreFromWire } from "@feldspur/core/errors";
import type { MessageDescriptor } from "@lingui/core";
import { msg } from "@lingui/core/macro";
import { Plural, Trans, useLingui } from "@lingui/react/macro";
import { Link } from "@tanstack/react-router";
import type {
  SessionInProjectExportOutcome,
  ProjectExportSessionOutcomeKind,
  ProjectExportSessionOutcome,
} from "../../../shared/api/index.ts";
import { formatErrorLine } from "../../errors/index.ts";
import { formatDate } from "../../i18n/index.ts";
import { Icon, LinkButton, type IconName } from "../../ui/index.ts";
import { NOTHING_TO_EXPORT_TEXT } from "./projectExportTexts.ts";
import styles from "./ProjectExportOutcomeRow.module.css";

/** The ends that come with nothing but their name. */
type PlainOutcome = Exclude<
  ProjectExportSessionOutcome,
  { error: unknown } | { blockingOriginalCount: number } | { nothingToExportReason: unknown }
>["outcomeKind"];

/** How a session can end, each with its icon. */
const OUTCOME_ICON = {
  written: "check",
  unchanged: "check",
  empty: "info",
  held: "warning",
  failed: "warning",
  cancelled: "close",
  pending: "info",
} as const satisfies Record<ProjectExportSessionOutcomeKind, IconName>;

/** The words for every end that has nothing more to say. */
const OUTCOME_TEXT = {
  // lingui-set comment="Result of exporting all sessions, after a session's name: what became of it"
  written: msg`neu geschrieben`,
  unchanged: msg`bleibt liegen`,
  cancelled: msg`abgebrochen`,
  pending: msg`nicht mehr begonnen`,
  // lingui-reset
} as const satisfies Record<PlainOutcome, MessageDescriptor>;

/**
 * The row of a session: its day and name, and what became of it.
 *
 * @param props.isExportRunning Whether an export runs already: “Trotzdem ausgeben” is off.
 * @param props.onExportAnyway “Trotzdem ausgeben”: exports although originals are missing or changed.
 */
export function ProjectExportOutcomeRow(props: {
  session: SessionInProjectExportOutcome;
  isExportRunning: boolean;
  onExportAnyway: () => void;
}) {
  const { i18n } = useLingui();
  const { session } = props;
  const { outcome } = session;
  return (
    <li className={styles.projectExportOutcomeRow} data-outcome={outcome.outcomeKind}>
      <Icon name={OUTCOME_ICON[outcome.outcomeKind]} />
      <p className={styles.sentence}>
        <strong>
          {session.plainDateString !== null && (
            <>
              <time dateTime={session.plainDateString}>
                {formatDate(session.plainDateString, i18n.locale, { isShort: true })}
              </time>{" "}
            </>
          )}
          {session.title}
        </strong>{" "}
        <span className={styles.outcome}>
          <OutcomeText session={session} />
        </span>
        {outcome.outcomeKind === "held" && outcome.blockingOriginalCount === 0 && (
          <>
            {/* The dot stays at the link before it where the line breaks. */}
            {"\u00a0· "}
            <LinkButton disabled={props.isExportRunning} onClick={props.onExportAnyway}>
              <Trans comment="Result of exporting all sessions, at one the check of the originals stopped: exports it although originals are missing or changed">
                Trotzdem ausgeben
              </Trans>
            </LinkButton>
          </>
        )}
      </p>
    </li>
  );
}

/** What became of the session; where the person has to decide or repair something, with the way there. */
function OutcomeText(props: { session: SessionInProjectExportOutcome }) {
  const { i18n } = useLingui();
  const { sessionId, outcome } = props.session;
  if (outcome.outcomeKind === "held") {
    const affectedCount = outcome.blockingOriginalCount + outcome.warningOriginalCount;
    return (
      <>
        <Plural
          comment="Result of exporting all sessions: the check of the originals stopped this one before writing"
          value={affectedCount}
          one="hält an: ein Original fehlt oder ist geändert"
          other="hält an: # Originale fehlen oder sind geändert"
        />{" "}
        <SessionLink sessionId={sessionId} />
      </>
    );
  }
  if (outcome.outcomeKind === "failed") {
    const errorText = formatErrorLine(restoreFromWire(outcome.error), i18n);
    return (
      <>
        <Trans comment="Result of exporting all sessions; {errorText}: one or two sentences on what went wrong">
          nicht fertig geworden: {errorText}
        </Trans>{" "}
        <SessionLink sessionId={sessionId} />
      </>
    );
  }
  if (outcome.outcomeKind === "empty") return i18n._(NOTHING_TO_EXPORT_TEXT[outcome.nothingToExportReason]);
  return i18n._(OUTCOME_TEXT[outcome.outcomeKind]);
}

/** “Zum Einsatz”: the room “Ausgabe” of the session, which says what can be done. */
function SessionLink(props: { sessionId: string }) {
  return (
    <Link to="/session/$sessionId/$room" params={{ sessionId: props.sessionId, room: "export" }}>
      <Trans comment="Link in the result of exporting all sessions: leads to the session's room “Ausgabe”">
        Zum Einsatz
      </Trans>
    </Link>
  );
}
