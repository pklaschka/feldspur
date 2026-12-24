/** What became of one session in “Alle Einsätze ausgeben” (`ProjectExportOutcomeDialog.tsx`). */
import { restoreFromWire } from "@feldspur/core/errors";
import type { MessageDescriptor } from "@lingui/core";
import { msg } from "@lingui/core/macro";
import { Plural, Trans, useLingui } from "@lingui/react/macro";
import { Link } from "@tanstack/react-router";
import type {
  ProjectExportSession,
  ProjectExportSessionOutcome,
  ProjectExportSessionResult,
} from "../../shared/api.ts";
import { formatErrorLine } from "../errors/index.ts";
import { formatDay } from "../i18n/index.ts";
import { Icon, LinkButton, type IconName } from "../ui/index.ts";
import { NOTHING_TO_EXPORT_TEXT } from "./projectExportTexts.ts";
import styles from "./ProjectExportOutcomeRow.module.css";

/** How a session can end, each with its sign. */
const OUTCOME_SIGN = {
  written: "check",
  unchanged: "check",
  empty: "info",
  held: "warning",
  failed: "warning",
  cancelled: "close",
  pending: "info",
} as const satisfies Record<ProjectExportSessionOutcome, IconName>;

/** The ends that come with nothing but their name. */
type PlainOutcome = Exclude<
  ProjectExportSessionResult,
  { error: unknown } | { blockingOriginalCount: number } | { nothingToExportReason: unknown }
>["outcome"];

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
  session: ProjectExportSession;
  isExportRunning: boolean;
  onExportAnyway: () => void;
}) {
  const { i18n } = useLingui();
  const { session } = props;
  return (
    <li className={styles.projectExportOutcomeRow} data-outcome={session.outcome}>
      <Icon name={OUTCOME_SIGN[session.outcome]} />
      <p className={styles.sentence}>
        <strong>
          {formatDay(session.plainDateString, i18n.locale)} {session.title}
        </strong>{" "}
        <span className={styles.outcome}>
          <OutcomeText session={session} />
        </span>
        {session.outcome === "held" && session.blockingOriginalCount === 0 && (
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
function OutcomeText(props: { session: ProjectExportSession }) {
  const { i18n } = useLingui();
  const { session } = props;
  if (session.outcome === "held") {
    const affectedCount = session.blockingOriginalCount + session.warningOriginalCount;
    return (
      <>
        <Plural
          comment="Result of exporting all sessions: the check of the originals stopped this one before writing"
          value={affectedCount}
          one="hält an: # Original fehlt oder ist geändert"
          other="hält an: # Originale fehlen oder sind geändert"
        />{" "}
        <SessionLink sessionId={session.sessionId} />
      </>
    );
  }
  if (session.outcome === "failed") {
    const errorText = formatErrorLine(restoreFromWire(session.error), i18n);
    return (
      <>
        <Trans comment="Result of exporting all sessions; {errorText}: one or two sentences on what went wrong">
          nicht fertig geworden: {errorText}
        </Trans>{" "}
        <SessionLink sessionId={session.sessionId} />
      </>
    );
  }
  if (session.outcome === "empty") return i18n._(NOTHING_TO_EXPORT_TEXT[session.nothingToExportReason]);
  return i18n._(OUTCOME_TEXT[session.outcome]);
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
