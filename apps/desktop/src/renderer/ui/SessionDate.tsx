/**
 * The day of a session, the one way every view writes it: “14.09.2026” or, in a narrow place, “14.09.”. The date of a
 * session can follow its material (`ProjectSession.isDateAwaitingMaterial`); until a recording says what day it was,
 * there is none, and the view says so instead of naming the day the session was created on.
 */
import type { I18n } from "@lingui/core";
import { msg } from "@lingui/core/macro";
import { useLingui } from "@lingui/react/macro";
import { formatDate, formatDay } from "../i18n/index.ts";

/** What the UI needs to know of a session to write its day. */
export interface SessionDay {
  /** Calendar day, “2026-09-14”. */
  date: string;
  isDateAwaitingMaterial: boolean;
}

/** How a session's day is written, each with its function. */
const DAY_FORMATS = {
  /** “14.09.2026”. */
  full: formatDate,
  /** “14.09.”, where the year is clear or there is no room for it. */
  short: formatDay,
} as const satisfies Record<string, (plainDateString: string, locale: string) => string>;

/** How a session's day is written: a key of `DAY_FORMATS`. */
type DayFormat = keyof typeof DAY_FORMATS;

/**
 * The day of a session in a place of its own, or “Datum aus dem Material” while it is not known yet.
 *
 * @param props.dayFormat With the year (`full`, unless given) or without (`short`).
 */
export function SessionDate(props: { session: SessionDay; dayFormat?: DayFormat; className?: string }) {
  const { i18n } = useLingui();
  const { session, className } = props;
  if (session.isDateAwaitingMaterial)
    return (
      // plain: stands in the place of the date, and there is no day to mark up as a time
      <span className={className}>{formatSessionDate(session, i18n)}</span>
    );
  return (
    <time dateTime={session.date} className={className}>
      {DAY_FORMATS[props.dayFormat ?? "full"](session.date, i18n.locale)}
    </time>
  );
}

/**
 * A session named in a line by its day and title, “14.09. Wochenmarkt”; the title alone while the day is not known yet.
 *
 * @param props.dayFormat Without the year (`short`, unless given) or with it (`full`).
 */
export function SessionDateAndTitle(props: { session: SessionDay & { title: string }; dayFormat?: DayFormat }) {
  const { session } = props;
  if (session.isDateAwaitingMaterial) return session.title;
  return (
    <>
      <SessionDate session={session} dayFormat={props.dayFormat ?? "short"} /> {session.title}
    </>
  );
}

/** What `SessionDate` shows with the year, as text for a name read out. */
export function formatSessionDate(session: SessionDay, i18n: I18n): string {
  if (!session.isDateAwaitingMaterial) return formatDate(session.date, i18n.locale);
  return i18n._(
    msg({
      comment:
        "In place of a session's date, in the bar, the header and lists: no date was typed, and none of the collected files has said yet what day it was",
      message: "Datum aus dem Material",
    }),
  );
}
