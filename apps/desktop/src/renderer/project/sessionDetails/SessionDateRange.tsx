/**
 * The one line that places a project: how many sessions it has and the range of their days. The overview shows it next
 * to the project's name in the header.
 */
import { Plural, Trans, useLingui } from "@lingui/react/macro";
import type { ProjectInfo } from "../../../shared/api/index.ts";
import { formatDate } from "../../i18n/index.ts";

/**
 * “3 Einsätze · 14.09.2026 bis 21.09.2026”; a single day is named once. A session whose date still waits for the
 * material counts, but names no day; without any known day the count stands alone.
 *
 * @param props.sessions The project's sessions, in any order.
 * @returns The line, or `null` for a project without sessions.
 */
export function SessionDateRange(props: { sessions: ProjectInfo["sessions"] }) {
  const sessionCount = props.sessions.length;
  if (sessionCount === 0) return null;
  const plainDateStrings = props.sessions
    .filter((session) => !session.isDateUnknown)
    .map((session) => session.date)
    .toSorted();
  const [firstPlainDateString] = plainDateStrings;
  const lastPlainDateString = plainDateStrings.at(-1);
  return (
    <>
      <Plural
        comment="Header of the overview, before the range of days: how many sessions the project has"
        value={sessionCount}
        one="# Einsatz"
        other="# Einsätze"
      />
      {firstPlainDateString && lastPlainDateString && (
        <>
          {" · "}
          <DateRangeText firstPlainDateString={firstPlainDateString} lastPlainDateString={lastPlainDateString} />
        </>
      )}
    </>
  );
}

/** The first and the last day, or the one day they both are. */
function DateRangeText({
  firstPlainDateString,
  lastPlainDateString,
}: {
  firstPlainDateString: string;
  lastPlainDateString: string;
}) {
  const { i18n } = useLingui();
  const firstDateText = formatDate(firstPlainDateString, i18n.locale);
  const lastDateText = formatDate(lastPlainDateString, i18n.locale);
  if (firstPlainDateString === lastPlainDateString) return <time dateTime={firstPlainDateString}>{firstDateText}</time>;
  return (
    <Trans comment="Range of the project's sessions, first to last day: 07.09.2026 bis 19.09.2026">
      <time dateTime={firstPlainDateString}>{firstDateText}</time> bis{" "}
      <time dateTime={lastPlainDateString}>{lastDateText}</time>
    </Trans>
  );
}
