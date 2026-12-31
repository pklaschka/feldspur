/**
 * The date of a session, the one way every view writes it: “14.09.2026” or, in a narrow place, “14.09.”. The date of a
 * session can follow its material (`FieldSession.isDateUnknown`); until a recording says what day it was,
 * there is none, and the view says so instead of naming the date the session was created on.
 */
import type { I18n } from "@lingui/core";
import { msg } from "@lingui/core/macro";
import { useLingui } from "@lingui/react/macro";
import { formatDate } from "../../i18n/index.ts";

/** What the UI needs to know of a session to write its date. */
export interface DatedSession {
  /** Calendar date, “2026-09-14”. */
  date: string;
  isDateUnknown: boolean;
}

/**
 * The date of a session in a place of its own, or “Datum aus dem Material” while the date is not known yet.
 *
 * @param props.isShort Leaves out the year, where it is clear or there is no room for it: “14.09.”.
 */
export function SessionDate(props: { session: DatedSession; isShort?: boolean; className?: string }) {
  const { i18n } = useLingui();
  const { session, className } = props;
  if (session.isDateUnknown)
    return (
      // plain: stands in the place of the date, and there is no day to mark up as a time
      <span className={className}>{formatSessionDate(session, i18n)}</span>
    );
  return (
    <time dateTime={session.date} className={className}>
      {formatDate(session.date, i18n.locale, { isShort: props.isShort })}
    </time>
  );
}

/**
 * A session named in a line by its date and title, “14.09. Wochenmarkt”; the title alone while the date is not known
 * yet.
 *
 * @param props.isShort Without the year, unless `false` is given.
 */
export function SessionDateAndTitle(props: { session: DatedSession & { title: string }; isShort?: boolean }) {
  const { session } = props;
  if (session.isDateUnknown) return session.title;
  return (
    <>
      <SessionDate session={session} isShort={props.isShort ?? true} /> {session.title}
    </>
  );
}

/** What `SessionDate` shows with the year, as text for a name read out. */
export function formatSessionDate(session: DatedSession, i18n: I18n): string {
  if (!session.isDateUnknown) return formatDate(session.date, i18n.locale);
  return i18n._(
    msg({
      comment:
        "In place of a session's date, in the bar, the header and lists: no date was typed, and none of the collected files has said yet what day it was",
      message: "Datum aus dem Material",
    }),
  );
}
