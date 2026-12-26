/**
 * The one line that places a project: how many sessions it has and the range of their days. The overview shows it next
 * to the project's name in the header.
 */
import { Plural, Trans, useLingui } from "@lingui/react/macro";
import type { ProjectInfo } from "../../shared/api.ts";
import { formatDate } from "../i18n/index.ts";

/**
 * “3 Einsätze · 14.09.2026 bis 21.09.2026”; a single day is named once.
 *
 * @param props.sessions The project's sessions, in any order.
 * @returns The line, or `null` for a project without sessions.
 */
export function SessionDateRange(props: { sessions: ProjectInfo["sessions"] }) {
  const { i18n } = useLingui();
  const plainDateStrings = props.sessions.map((session) => session.date).toSorted();
  const sessionCount = plainDateStrings.length;
  if (sessionCount === 0) return null;
  const firstPlainDateString = plainDateStrings[0]!;
  const lastPlainDateString = plainDateStrings.at(-1)!;
  const firstDayText = formatDate(firstPlainDateString, i18n.locale);
  const lastDayText = formatDate(lastPlainDateString, i18n.locale);
  return (
    <>
      <Plural
        comment="Header of the overview, before the range of days: how many sessions the project has"
        value={sessionCount}
        one="# Einsatz"
        other="# Einsätze"
      />
      {" · "}
      {firstPlainDateString === lastPlainDateString ? (
        <time dateTime={firstPlainDateString}>{firstDayText}</time>
      ) : (
        <Trans comment="Range of the project's sessions, first to last day: 07.09.2026 bis 19.09.2026">
          <time dateTime={firstPlainDateString}>{firstDayText}</time> bis{" "}
          <time dateTime={lastPlainDateString}>{lastDayText}</time>
        </Trans>
      )}
    </>
  );
}
